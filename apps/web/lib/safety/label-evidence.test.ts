import { expect, test } from "bun:test";
import {
  retrieveDoseEvidence,
  retrieveInteractionEvidence,
} from "./label-evidence";

function label(ingredient: string, route = "ORAL") {
  return {
    id: crypto.randomUUID(),
    set_id: crypto.randomUUID(),
    version: "2",
    effective_time: "20260102",
    openfda: {
      substance_name: [ingredient],
      application_number: ["NDA123456"],
      route: [route],
      brand_name: ["Example product"],
    },
    dosage_and_administration: ["Synthetic administration section."],
  };
}

async function withProvider(
  reply: (query: URLSearchParams) => Response | Promise<Response>,
  check: () => Promise<void>,
) {
  const original = globalThis.fetch;
  globalThis.fetch = (async (
    input: RequestInfo | URL,
    options?: RequestInit,
  ) => {
    expect(options?.signal).toBeDefined();
    const url = new URL(String(input));
    expect(url.origin + url.pathname).toBe(
      "https://api.fda.gov/drug/label.json",
    );
    return reply(url.searchParams);
  }) as typeof fetch;
  try {
    await check();
  } finally {
    globalThis.fetch = original;
  }
}

test("finds a label naming the other ingredient via a verified synonym", async () => {
  const first = label("APIXABAN");
  const unrelated = label("RIFAMPIN");
  const searchTerms: string[] = [];
  await withProvider(
    (query) => {
      const search = query.get("search") ?? "";
      searchTerms.push(search);
      return Response.json({
        results: search.includes('"APIXABAN"')
          ? [
              {
                ...first,
                drug_interactions: [
                  "Example interaction text naming rifampin.",
                ],
              },
            ]
          : [
              {
                ...unrelated,
                drug_interactions: ["This section names apixabane only."],
              },
            ],
      });
    },
    async () => {
      const evidence = await retrieveInteractionEvidence([
        "Apixaban",
        "Rifampicin",
      ]);
      expect(evidence.status).toBe("found");
      expect(evidence.labels).toHaveLength(1);
      expect(evidence.labels[0]).toMatchObject({
        url: `https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=${first.set_id}`,
        effectiveDate: "2026-01-02",
        passages: [
          {
            section: "Drug interactions",
            text: "Example interaction text naming rifampin.",
          },
        ],
      });
      expect(searchTerms).toHaveLength(2);
      expect(searchTerms.some((search) => search.includes('"RIFAMPIN"'))).toBe(
        true,
      );
      expect(
        searchTerms.some(
          (search) =>
            search.includes("APIXABAN") && search.includes("RIFAMPIN"),
        ),
      ).toBe(false);
    },
  );
});

test("filters dose references by identity, application and known route", async () => {
  const oral = label("ACETAMINOPHEN");
  const combination = label("ACETAMINOPHEN");
  combination.openfda.substance_name.push("CAFFEINE");
  const otherApplication = label("ACETAMINOPHEN");
  otherApplication.openfda.application_number = ["UNAPPROVED"];
  await withProvider(
    () =>
      Response.json({
        results: [
          label("IBUPROFEN"),
          combination,
          otherApplication,
          label("ACETAMINOPHEN", "INTRAVENOUS"),
          oral,
        ],
      }),
    async () => {
      const result = await retrieveDoseEvidence("Paracetamol", "oral");
      expect(result).toMatchObject({
        applicability: "requires_review",
        jurisdiction: "US",
        status: "found",
      });
      expect(result.labels).toHaveLength(1);
      expect(result.labels[0]).toMatchObject({
        documentId: oral.id,
        routes: ["ORAL"],
        passages: [{ section: "Dosage and administration", excerpt: false }],
      });
    },
  );
});

test("distinguishes no evidence from an unavailable source", async () => {
  await withProvider(
    () => Response.json({ error: { code: "NOT_FOUND" } }, { status: 404 }),
    async () => {
      expect((await retrieveDoseEvidence("Paracetamol", null)).status).toBe(
        "not_found",
      );
    },
  );
  await withProvider(
    () => new Response(null, { status: 429 }),
    async () => {
      expect((await retrieveDoseEvidence("Paracetamol", null)).status).toBe(
        "unavailable",
      );
    },
  );
});

test("keeps a matching passage near a named ingredient and reports a partial lookup", async () => {
  await withProvider(
    (query) =>
      query.get("search")?.includes('"APIXABAN"')
        ? Response.json({
            results: [
              {
                ...label("APIXABAN"),
                drug_interactions: [
                  `${"Other text. ".repeat(1000)} Example mentioning rifampin.`,
                ],
              },
            ],
          })
        : new Response(null, { status: 503 }),
    async () => {
      const result = await retrieveInteractionEvidence([
        "Apixaban",
        "Rifampicin",
      ]);
      expect(result.status).toBe("partial");
      expect(result.labels[0]?.passages[0]?.excerpt).toBe(true);
      expect(result.labels[0]?.passages[0]?.text).toContain(
        "mentioning rifampin",
      );
      expect(result.labels[0]?.passages[0]?.text.length).toBeLessThanOrEqual(
        5000,
      );
    },
  );
});
