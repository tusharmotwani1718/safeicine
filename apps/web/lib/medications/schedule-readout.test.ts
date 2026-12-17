import { describe, expect, test } from "bun:test";
import { previewIntervalTimes } from "./interval-times";
import {
  getHindiScheduleReadout,
  selectLocalHindiVoice,
} from "./schedule-readout";
import type { DailySchedule, ScheduleMedicine } from "./schedule";

const empty: DailySchedule = {
  byDayPart: { morning: [], afternoon: [], night: [], bedtime: [] },
  clockTimes: [],
  dailyCounts: [],
  intervals: [],
  asNeeded: [],
  needsReview: [],
};

function medicine(name: string, quantity = "1 tablet"): ScheduleMedicine {
  return { id: name, name, strength: "500 mg", quantity, quantityHindi: null };
}

describe("Hindi schedule read-out", () => {
  test("speaks verified schedule entries, quantities, and review status", () => {
    const schedule: DailySchedule = {
      ...empty,
      byDayPart: {
        ...empty.byDayPart,
        morning: [medicine("Morning Tablet", "½ tablet")],
      },
      dailyCounts: [{ ...medicine("Daily Liquid", "2.5 ml"), count: 2 }],
      asNeeded: [medicine("As Needed Tablet")],
      needsReview: [
        {
          id: "needs-review",
          name: "Unresolved Tablet",
          strength: null,
          quantity: null,
          quantityHindi: null,
          reasons: ["frequency"],
          reviewHref: "",
        },
      ],
    };
    const narration = getHindiScheduleReadout(schedule, new Map(), false).join(
      " ",
    );
    expect(narration).toContain("कुछ दवाओं की जाँच बाकी है");
    expect(narration).toContain("सुबह। दवा। Morning Tablet।");
    expect(narration).toContain("५०० मिलीग्राम");
    expect(narration).toContain("१ बटा २ गोली");
    expect(narration).toContain("२ दशमलव ५ मिलीलीटर");
    expect(narration).toContain("दिन में २ बार");
    expect(narration).toContain("सिर्फ़ ज़रूरत पड़ने पर। दवा। As Needed Tablet");
    expect(narration).not.toContain("Unresolved Tablet");
    expect(narration).not.toContain("बजे");
    expect(
      getHindiScheduleReadout(
        { ...empty, needsReview: schedule.needsReview },
        new Map(),
        true,
      ),
    ).toEqual([]);
  });

  test("uses only shared interval previews and preserves next-day times", () => {
    const interval = { ...medicine("Interval Tablet"), hours: 8 };
    const schedule = { ...empty, intervals: [interval] };
    const unconfirmed = getHindiScheduleReadout(
      schedule,
      new Map(),
      false,
    ).join(" ");
    expect(unconfirmed).toContain("हर ८ घंटे");
    expect(unconfirmed).not.toContain("बजे");

    const previews = new Map([[interval.id, previewIntervalTimes("22:15", 8)]]);
    const confirmed = getHindiScheduleReadout(schedule, previews, false).join(
      " ",
    );
    expect(confirmed).toContain("२२ बजकर १५ मिनट");
    expect(confirmed).toContain("अगले दिन, ६ बजकर १५ मिनट");
    expect(confirmed).toContain("अगले दिन, १४ बजकर १५ मिनट");
  });

  test("retains explicit clock times and refers to the screen for free-form quantities", () => {
    const schedule = {
      ...empty,
      clockTimes: [
        { ...medicine("Written Tablet", "1½ tablets"), time: "00:30" },
      ],
    };
    const narration = getHindiScheduleReadout(schedule, new Map(), false).join(
      " ",
    );
    expect(narration).toContain("शून्य बजकर ३० मिनट");
    expect(narration).toContain("हर खुराक की मात्रा स्क्रीन पर देखें");
    expect(narration).not.toContain("बटा");
  });

  test("prefers an on-device hi-IN voice and never falls back to remote or English voices", () => {
    const voice = (
      lang: string,
      localService: boolean,
    ): SpeechSynthesisVoice => ({
      lang,
      localService,
      default: false,
      name: lang,
      voiceURI: lang,
    });
    const english = voice("en-IN", true);
    const remoteHindi = voice("hi-IN", false);
    const localHindi = voice("hi", true);
    const localHindiIndia = voice("hi-IN", true);

    expect(selectLocalHindiVoice([english, remoteHindi])).toBeNull();
    expect(selectLocalHindiVoice([english, remoteHindi, localHindi])).toBe(
      localHindi,
    );
    expect(selectLocalHindiVoice([localHindi, localHindiIndia])).toBe(
      localHindiIndia,
    );
  });
});
