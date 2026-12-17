import { describe, expect, test } from "bun:test";
import { previewIntervalTimes } from "./interval-times";
import { getDailySchedule, getDayPartRows } from "./schedule";
import type {
  ManualMedication,
  MedicationList,
  PrescriptionMedication,
} from "./types";

function manual(
  name: string,
  frequency: string,
  status: ManualMedication["status"] = "taking",
): ManualMedication {
  return {
    id: name,
    values: {
      name,
      quantity: "1 tablet",
      strength: null,
      dosageForm: "tablet",
      frequency,
    },
    catalogId: null,
    catalogName: null,
    version: "version",
    status,
  };
}

function medicationList(...medicines: ManualMedication[]): MedicationList {
  return {
    prescriptions: [],
    manual: medicines,
    pendingPhotoCount: 0,
    pendingCount: 0,
    snapshot: "snapshot",
    confirmedAt: "confirmed",
    takingCount: medicines.filter(({ status }) => status === "taking").length,
    notSureCount: medicines.filter(({ status }) => status === "not_sure")
      .length,
  };
}

describe("daily medicine schedule", () => {
  test("requires confirmation and excludes medicines with other statuses", () => {
    const list = medicationList(
      manual("Current", "1-0-1"),
      manual("Stopped", "1-1-1", "not_taking"),
      manual("Unsure", "1-1-1", "not_sure"),
    );
    expect(getDailySchedule({ ...list, confirmedAt: null })).toBeNull();
    const schedule = getDailySchedule(list)!;
    expect(schedule.byDayPart.morning.map(({ name }) => name)).toEqual([
      "Current",
    ]);
    expect(schedule.byDayPart.night.map(({ name }) => name)).toEqual([
      "Current",
    ]);
    expect(schedule.byDayPart.afternoon).toEqual([]);
    expect(
      getDayPartRows(schedule).map(({ name, parts }) => ({ name, parts })),
    ).toEqual([{ name: "Current", parts: ["morning", "night"] }]);
  });

  test("retains frequency, SOS and intervals without assigning clock times", () => {
    const schedule = getDailySchedule(
      medicationList(
        manual("Twice", "BD"),
        manual("Thrice", "TDS"),
        manual("As needed", "SOS"),
        manual("Interval", "every eight hours"),
        manual("Clock", "at 12:30 am"),
        manual("Bedtime", "at bedtime"),
        manual("Ambiguous", "OD"),
        manual("Complex", "BID PRN"),
      ),
    )!;
    expect(schedule.dailyCounts.map(({ count }) => count)).toEqual([2, 3]);
    expect(schedule.asNeeded.map(({ name }) => name)).toEqual(["As needed"]);
    expect(schedule.intervals.map(({ hours }) => hours)).toEqual([8]);
    expect(schedule.clockTimes.map(({ time }) => time)).toEqual(["00:30"]);
    expect(schedule.byDayPart.bedtime.map(({ name }) => name)).toEqual([
      "Bedtime",
    ]);
    expect(schedule.needsReview.map(({ name }) => name)).toEqual([
      "Ambiguous",
      "Complex",
    ]);
    expect(schedule.needsReview[0]?.reviewHref).toBe(
      "/dashboard/medications#medicine-Ambiguous",
    );
  });

  test("keeps conflicting slot quantities and repeated products out of the schedule", () => {
    const schedule = getDailySchedule(
      medicationList(
        manual("Different amounts", "1-0-2"),
        { ...manual("Product", "1-0-1"), catalogId: 10 },
        {
          ...manual("Same product from another source", "once daily"),
          catalogId: 10,
        },
      ),
    )!;
    expect(schedule.byDayPart.morning).toEqual([]);
    expect(schedule.dailyCounts).toEqual([]);
    expect(schedule.needsReview.map(({ reasons }) => reasons)).toEqual([
      ["slotQuantity"],
      ["repeated"],
      ["repeated"],
    ]);
  });

  test("only uses currently verified prescription fields", () => {
    const prescription: PrescriptionMedication = {
      source: {
        batchId: "batch",
        index: 0,
        position: 1,
        sourceToken: "source",
      },
      values: {
        name: "Extracted name",
        strength: "500 mg",
        dosageForm: "tablet",
        quantity: "1 tablet",
        frequency: "1-0-1",
        duration: null,
        foodInstructions: null,
      },
      rawName: "Raw name",
      verification: {
        fields: {
          name: { status: "confirmed", value: "Extracted name" },
          strength: { status: "confirmed", value: "500 mg" },
          quantity: { status: "confirmed", value: "1 tablet" },
          frequency: { status: "confirmed", value: "once daily" },
        },
        catalog: null,
      },
      status: "taking",
      version: "version",
    };
    const list = {
      ...medicationList(),
      prescriptions: [
        {
          batchId: "batch",
          position: 1,
          uploadedAt: "",
          hospital: null,
          prescriptionDate: null,
          medicines: [prescription],
        },
      ],
      takingCount: 1,
    };
    expect(getDailySchedule(list)?.needsReview[0]?.reasons).toEqual([
      "frequency",
    ]);
    prescription.verification.fields.frequency = {
      status: "confirmed",
      value: "1-0-1",
    };
    expect(getDailySchedule(list)?.byDayPart.morning[0]?.name).toBe(
      "Extracted name",
    );
  });

  test("keeps the confirmed interval across midnight without assuming a daily repeat", () => {
    expect(previewIntervalTimes("", 8)).toEqual([]);
    expect(previewIntervalTimes("24:00", 8)).toEqual([]);
    expect(previewIntervalTimes("22:15", 8)).toEqual([
      { time: "22:15", nextDay: false },
      { time: "06:15", nextDay: true },
      { time: "14:15", nextDay: true },
    ]);
    expect(previewIntervalTimes("10:30", 7)).toEqual([
      { time: "10:30", nextDay: false },
      { time: "17:30", nextDay: false },
      { time: "00:30", nextDay: true },
      { time: "07:30", nextDay: true },
    ]);
  });
});
