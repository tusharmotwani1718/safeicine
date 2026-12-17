import { dayParts, parseMedicationFrequency, type DayPart } from "./frequency";
import { hindiQuantityUnits, parseMedicationQuantity } from "./quantity";
import type { MedicationList, PrescriptionMedication } from "./types";

type ScheduleInput = {
  id: string;
  name: string;
  nameConfirmed: boolean;
  catalogId: number | null;
  strength: string | null;
  strengthNeedsReview: boolean;
  quantity: string | null;
  frequency: string | null;
  reviewHref: string;
};

export type ScheduleMedicine = Pick<
  ScheduleInput,
  "id" | "name" | "strength"
> & {
  quantity: string;
  quantityHindi: string | null;
};

type ReviewReason =
  | "identity"
  | "strength"
  | "quantity"
  | "frequency"
  | "slotQuantity"
  | "repeated";

export type DailySchedule = {
  byDayPart: Record<DayPart, ScheduleMedicine[]>;
  clockTimes: (ScheduleMedicine & { time: string })[];
  dailyCounts: (ScheduleMedicine & { count: number })[];
  intervals: (ScheduleMedicine & { hours: number })[];
  asNeeded: ScheduleMedicine[];
  needsReview: (Pick<
    ScheduleInput,
    "id" | "name" | "strength" | "quantity" | "reviewHref"
  > & {
    quantityHindi: string | null;
    reasons: ReviewReason[];
  })[];
};

export function getDayPartRows(schedule: DailySchedule) {
  const medicines = new Map<string, ScheduleMedicine & { parts: DayPart[] }>();
  for (const part of dayParts) {
    for (const medicine of schedule.byDayPart[part]) {
      const existing = medicines.get(medicine.id);
      if (existing) existing.parts.push(part);
      else medicines.set(medicine.id, { ...medicine, parts: [part] });
    }
  }
  return [...medicines.values()];
}

function prescriptionInput(medicine: PrescriptionMedication): ScheduleInput {
  const { source, values, verification, rawName } = medicine;
  const catalog =
    verification.catalog?.status === "confirmed" ? verification.catalog : null;
  const verified = (field: "name" | "strength" | "quantity" | "frequency") =>
    verification.fields[field]?.status === "confirmed" &&
    verification.fields[field]?.value === values[field]
      ? values[field]
      : null;

  const strength = verified("strength");
  return {
    id: `${source.batchId}/${source.position}/${source.index}`,
    name:
      catalog?.productName ??
      values.name ??
      rawName ??
      `Medicine ${source.index + 1}`,
    nameConfirmed: Boolean(catalog || verified("name")),
    catalogId: catalog?.medicineId ?? null,
    strength,
    strengthNeedsReview: values.strength !== null && strength === null,
    quantity: verified("quantity"),
    frequency: verified("frequency"),
    reviewHref: `/dashboard/prescriptions/${source.batchId}`,
  };
}

function identityKeys(medicine: ScheduleInput) {
  const keys = [];
  if (medicine.nameConfirmed) {
    const name = medicine.name
      .normalize("NFKC")
      .toLowerCase()
      .trim()
      .replace(/\s+/g, " ");
    keys.push(`name:${name}`);
  }
  if (medicine.catalogId !== null) keys.push(`catalog:${medicine.catalogId}`);
  return keys;
}

export function getDailySchedule(list: MedicationList): DailySchedule | null {
  if (!list.confirmedAt || list.pendingCount) return null;

  const medicines: ScheduleInput[] = [
    ...list.prescriptions
      .flatMap(({ medicines }) => medicines)
      .filter(({ status }) => status === "taking")
      .map(prescriptionInput),
    ...list.manual
      .filter(({ status }) => status === "taking")
      .map(({ id, values, catalogName, catalogId }) => ({
        ...values,
        id,
        catalogId,
        name: catalogName ?? values.name,
        nameConfirmed: true,
        strengthNeedsReview: false,
        reviewHref: `/dashboard/medications#medicine-${id}`,
      })),
  ];

  const keyCounts = new Map<string, number>();
  for (const medicine of medicines) {
    for (const key of identityKeys(medicine)) {
      keyCounts.set(key, (keyCounts.get(key) ?? 0) + 1);
    }
  }

  const result: DailySchedule = {
    byDayPart: { morning: [], afternoon: [], night: [], bedtime: [] },
    clockTimes: [],
    dailyCounts: [],
    intervals: [],
    asNeeded: [],
    needsReview: [],
  };

  for (const medicine of medicines) {
    const { id, name, strength, quantity, frequency, reviewHref } = medicine;
    const pattern = frequency ? parseMedicationFrequency(frequency) : null;
    const dose = quantity ? parseMedicationQuantity(quantity) : null;
    const quantityHindi = dose
      ? `${dose.writtenAmount} ${hindiQuantityUnits[dose.unit]}`
      : null;
    const reasons: ReviewReason[] = [];

    if (!medicine.nameConfirmed) reasons.push("identity");
    if (medicine.strengthNeedsReview) reasons.push("strength");
    if (!quantity) reasons.push("quantity");
    if (!pattern) reasons.push("frequency");
    if (identityKeys(medicine).some((key) => (keyCounts.get(key) ?? 0) > 1)) {
      reasons.push("repeated");
    }
    if (
      pattern?.kind === "slots" &&
      quantity &&
      (!dose ||
        (dose.unit !== "tablet" && dose.unit !== "capsule") ||
        [pattern.morning, pattern.afternoon, pattern.night].some(
          (count) => count > 0 && count !== dose.amount,
        ))
    ) {
      reasons.push("slotQuantity");
    }
    if (reasons.length || !pattern || !quantity) {
      result.needsReview.push({
        id,
        name,
        strength,
        quantity,
        quantityHindi,
        reviewHref,
        reasons,
      });
      continue;
    }

    const entry = {
      id,
      name,
      strength,
      quantity,
      quantityHindi,
    };
    switch (pattern.kind) {
      case "slots":
        for (const part of dayParts) {
          if (part !== "bedtime" && pattern[part] > 0)
            result.byDayPart[part].push(entry);
        }
        break;
      case "dayPart":
        result.byDayPart[pattern.part].push(entry);
        break;
      case "clock":
        result.clockTimes.push({ ...entry, time: pattern.time });
        break;
      case "daily":
        result.dailyCounts.push({ ...entry, count: pattern.count });
        break;
      case "interval":
        result.intervals.push({ ...entry, hours: pattern.hours });
        break;
      case "asNeeded":
        result.asNeeded.push(entry);
        break;
    }
  }

  result.clockTimes.sort((a, b) => a.time.localeCompare(b.time));
  return result;
}
