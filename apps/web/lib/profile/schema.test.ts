import { describe, expect, test } from "bun:test";
import { emptyProfile, saveProfileRequest } from "./schema";

const parse = (values: object) =>
  saveProfileRequest.safeParse({ version: null, values });

describe("patient profile questionnaire", () => {
  test("allows an unanswered questionnaire and preserves explicit uncertainty", () => {
    expect(parse(emptyProfile).success).toBe(true);
    const result = parse({
      ...emptyProfile,
      age_years: 72,
      weight_kg: 65.34,
      diabetes: "no",
      kidney_disease: "not_sure",
      pregnancy: "not_applicable",
      alcohol_details: "   ",
    });
    expect(result.success).toBe(true);
    if (!result.success) throw result.error;
    expect(result.data.values.diabetes).toBe("no");
    expect(result.data.values.kidney_disease).toBe("not_sure");
    expect(result.data.values.liver_disease).toBeNull();
    expect(result.data.values.alcohol_details).toBeNull();
  });

  test("rejects invalid and unintended clinical values", () => {
    for (const invalid of [
      { age_years: -1 },
      { age_years: 2.5 },
      { weight_kg: 0 },
      { weight_kg: 60.345 },
      { kidney_disease: "not_applicable" },
      { user_id: "another-user" },
      { allergy_details: "x".repeat(1001) },
    ]) {
      expect(parse({ ...emptyProfile, ...invalid }).success).toBe(false);
    }
  });

  test("keeps the two renal measurements distinct and validates their dates", () => {
    const result = parse({
      ...emptyProfile,
      egfr_value: 42.25,
      egfr_date: "2026-12-15",
      creatinine_clearance_value: 35,
      creatinine_clearance_date: "2026-12-01",
    });
    expect(result.success).toBe(true);
    if (!result.success) throw result.error;
    expect(result.data.values.egfr_value).toBe(42.25);
    expect(result.data.values.creatinine_clearance_value).toBe(35);
    expect(parse({ ...emptyProfile, egfr_date: "2026-12-15" }).success).toBe(
      false,
    );
    expect(
      parse({ ...emptyProfile, egfr_value: 30, egfr_date: "2026-02-30" })
        .success,
    ).toBe(false);
    expect(
      parse({ ...emptyProfile, creatinine_clearance_value: -1 }).success,
    ).toBe(false);
  });
});
