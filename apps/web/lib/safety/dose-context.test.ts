import { expect, test } from "bun:test";
import { emptyProfile, type PatientProfileValues } from "@/lib/profile/schema";
import { resolveDoseContext } from "./dose-context";
import { runSafetyChecks } from "./engine";
import type { DoseContext, SafetyCatalog } from "./types";

const unanswered: DoseContext = { isAdult: null, needsIndividualLimit: null };
const adultProfile: PatientProfileValues = {
  ...emptyProfile,
  age_years: 45,
  kidney_disease: "no",
  liver_disease: "no",
  clinician_set_limits: "no",
};

const catalog: SafetyCatalog = {
  products: [
    {
      id: 1,
      name: "Dolo 650 Tablet",
      dosage_form: "tablet",
      route: "oral",
      ingredients: [
        {
          id: 1,
          name: "Paracetamol",
          raw_composition: "Paracetamol (650mg)",
          strength_value: 650,
          strength_unit: "mg",
          basis_value: 1,
          basis_unit: "tablet",
          parse_status: "parsed",
        },
      ],
    },
    {
      id: 2,
      name: "Crocin Advance Tablet",
      dosage_form: "tablet",
      route: "oral",
      ingredients: [
        {
          id: 1,
          name: "Paracetamol",
          raw_composition: "Paracetamol (500mg)",
          strength_value: 500,
          strength_unit: "mg",
          basis_value: 1,
          basis_unit: "tablet",
          parse_status: "parsed",
        },
      ],
    },
  ],
  interactions: [],
  rules: [
    {
      id: 1,
      ingredient_id: 1,
      rule_key: "crocin-advance-adult-oral-paracetamol-24h",
      scope_medicine_id: 2,
      route: "oral",
      unit: "mg",
      max_amount: 4000,
      period_hours: 24,
      population: "adults",
      conditions: "Adult label test fixture.",
      source: "https://example.com/product-label",
      source_section: "Dosage",
    },
  ],
};

function doseCheck(
  profile: PatientProfileValues | null,
  answers = unanswered,
  profileUnavailable = false,
) {
  const context = resolveDoseContext(answers, profile, profileUnavailable);
  const results = runSafetyChecks(
    [
      {
        catalogId: 1,
        name: "Dolo 650 Tablet",
        strength: "650 mg",
        quantity: "1 tablet",
        frequency: "3 times daily",
      },
      {
        catalogId: 2,
        name: "Crocin Advance Tablet",
        strength: "500 mg",
        quantity: "1 tablet",
        frequency: "5 times daily",
      },
    ],
    catalog,
    context.patient,
    { notSureCount: 0, pendingPhotoCount: 0 },
  );
  return {
    review: context.review,
    dose: results.doses[0],
    duplicates: results.duplicates,
  };
}

test("saved adult-profile answers enable the verified label comparison", () => {
  const result = doseCheck(adultProfile);
  expect(result.dose).toMatchObject({
    outcome: "above_label_reference",
    amountMg: 4450,
    referenceMg: 4000,
  });
  expect(result.review).toEqual({
    usedSavedProfile: true,
    questions: [],
    conflicts: [],
  });
  expect(result.duplicates).toHaveLength(1);
});

test("known individual limits and minors are outside the adult label scope", () => {
  for (const change of [
    { kidney_disease: "yes" },
    { liver_disease: "yes" },
    { clinician_set_limits: "yes" },
    { age_years: 17 },
  ] as const) {
    expect(doseCheck({ ...adultProfile, ...change }).dose).toMatchObject({
      outcome: "could_not_assess",
      issue: "outside_scope",
      amountMg: null,
    });
  }
});

test("asks only about unresolved saved information and accepts an answer", () => {
  const profile = { ...adultProfile, kidney_disease: "not_sure" } as const;
  const result = doseCheck(profile);
  expect(result.review.questions).toEqual(["needsIndividualLimit"]);
  expect(result.dose?.issue).toBe("applicability_unknown");
  expect(
    doseCheck(profile, { ...unanswered, needsIndividualLimit: false }).dose
      ?.amountMg,
  ).toBe(4450);
  expect(
    doseCheck(null, { isAdult: true, needsIndividualLimit: false }).dose
      ?.amountMg,
  ).toBe(4450);
});

test("withholds numeric results on conflicting answers or a profile read failure", () => {
  const answers = { isAdult: true, needsIndividualLimit: false };
  const latest = {
    ...adultProfile,
    age_years: 17,
    kidney_disease: "yes",
  } as const;
  const result = doseCheck(latest, answers);
  expect(result.review.conflicts).toEqual([
    { question: "isAdult", savedAnswer: false },
    { question: "needsIndividualLimit", savedAnswer: true },
  ]);
  expect(result.dose).toMatchObject({
    issue: "applicability_conflict",
    amountMg: null,
  });
  expect(doseCheck(null, answers, true).dose).toMatchObject({
    issue: "profile_unavailable",
    amountMg: null,
  });
  expect(result.duplicates).toHaveLength(1);
});
