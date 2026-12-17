import { expect, test } from "bun:test";
import { emptyProfile } from "@/lib/profile/schema";
import { explainSafetyFinding } from "./explanation";
import type { EvidenceResult } from "./label-evidence";
import type { EvidenceTarget, SafetyResults } from "./types";

const results: SafetyResults = {
  takingCount: 2,
  incompleteMedicines: [],
  notSureCount: 0,
  pendingPhotoCount: 0,
  repeatedProducts: [],
  duplicates: [],
  interactions: [],
  doses: [],
  ingredientsWithoutDoseRule: [],
};
const quote =
  "Testamine B can increase bleeding risk when taken with Testamine A.";
const url = "https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=example";
const evidence: EvidenceResult = {
  provider: "openFDA",
  jurisdiction: "US",
  applicability: "requires_review",
  status: "found",
  labels: [
    {
      documentId: "document",
      setId: "example",
      version: "1",
      effectiveDate: "2026-01-02",
      url,
      product: "Example label",
      activeIngredient: "Testamine A",
      routes: ["ORAL"],
      passages: [
        {
          section: "Drug interactions",
          text: `${quote} Patients with a history of bleeding may have greater risk. Testamine C may also increase bleeding risk.`,
          excerpt: false,
        },
      ],
    },
  ],
};

const interaction: EvidenceTarget = {
  kind: "interaction",
  ingredients: ["Testamine A", "Testamine B"],
};

async function check(
  output: object | null,
  {
    target = interaction,
    profile = null,
    references = evidence,
  }: {
    target?: EvidenceTarget;
    profile?: Parameters<typeof explainSafetyFinding>[0]["profile"];
    references?: EvidenceResult;
  } = {},
) {
  const oldKey = process.env.OPENAI_API_KEY;
  process.env.OPENAI_API_KEY = "unit-test-key";
  const original = globalThis.fetch;
  const requests: string[] = [];
  globalThis.fetch = (async (
    input: RequestInfo | URL,
    options?: RequestInit,
  ) => {
    expect(String(input)).toBe("https://api.openai.com/v1/responses");
    const request = JSON.parse(String(options?.body));
    expect(request.store).toBe(false);
    requests.push(request.input);
    return Response.json({
      status: "completed",
      output: [
        {
          type: "message",
          role: "assistant",
          content: output
            ? [
                {
                  type: "output_text",
                  text: JSON.stringify(output),
                  annotations: [],
                },
              ]
            : [{ type: "refusal", refusal: "Unable to explain." }],
        },
      ],
    });
  }) as typeof fetch;
  try {
    const result = await explainSafetyFinding({
      target,
      results,
      catalog: { products: [], interactions: [], rules: [] },
      evidence: references,
      profile,
      signal: AbortSignal.timeout(5000),
    });
    return { result, requests };
  } finally {
    if (oldKey === undefined) delete process.env.OPENAI_API_KEY;
    else process.env.OPENAI_API_KEY = oldKey;
    globalThis.fetch = original;
  }
}

test("renders cited harm and only confirmed structured profile factors", async () => {
  const { result, requests } = await check(
    {
      finding: { source: 0, quote, effect: "bleeding" },
      profile: {
        source: 0,
        quote: "Patients with a history of bleeding may have greater risk.",
        factor: "bleeding_history",
      },
    },
    {
      profile: {
        ...emptyProfile,
        age_years: 76,
        bleeding_history: "yes",
        kidney_disease: "not_sure",
        other_conditions: "sensitive free text",
        egfr_value: 37,
      },
    },
  );
  expect(result.status).toBe("explained");
  expect(result.text).toContain("increased chance of bleeding");
  expect(result.profileContext).toContain("your history of bleeding");
  expect(result.sources).toHaveLength(1);
  expect(result.sources[0]?.url).toBe(url);
  const input = JSON.parse(requests[0]!);
  expect(input.profileFactors).toEqual(["bleeding_history", "older_adult"]);
  expect(requests[0]).not.toContain("sensitive free text");
  expect(requests[0]).not.toContain("egfr");
  expect(requests[0]).not.toContain("76");
});

test("rejects invented citations, other pairs, and unsupported effects", async () => {
  for (const finding of [
    { source: 99, quote, effect: "bleeding" },
    {
      source: 0,
      quote: "Testamine B always causes bleeding.",
      effect: "bleeding",
    },
    {
      source: 0,
      quote: "Testamine C may also increase bleeding risk.",
      effect: "bleeding",
    },
    { source: 0, quote, effect: "kidney_injury" },
  ]) {
    const { result } = await check({ finding, profile: null });
    expect(result.status).toBe("insufficient_evidence");
    expect(result.text).toContain("still flagged");
    expect(result.sources).toEqual([]);
  }
});

test("keeps a flagged interaction on refusal or a missing source", async () => {
  expect((await check(null)).result.status).toBe("unavailable");
  const { result, requests } = await check(null, {
    references: { ...evidence, status: "not_found", labels: [] },
  });
  expect(requests).toEqual([]);
  expect(result.text).toContain("before taking these medicines together");
});

test("product dosing references never become a personal amount", async () => {
  const doseQuote =
    "The synthetic label says 123 mg for a particular indication.";
  const { result } = await check(
    {
      finding: { source: 0, quote: doseQuote, effect: "dose_directions" },
      profile: null,
    },
    {
      target: { kind: "dose", ingredient: "Testamine A" },
      references: {
        ...evidence,
        labels: [
          {
            ...evidence.labels[0]!,
            passages: [
              {
                text: doseQuote,
                section: "Dosage and administration",
                excerpt: false,
              },
            ],
          },
        ],
      },
    },
  );
  expect(result.status).toBe("explained");
  expect(result.text).toContain("specific product");
  expect(result.text).not.toContain("123");
});
