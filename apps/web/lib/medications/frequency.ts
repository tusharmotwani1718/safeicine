// OD and QD are left for review because they can be misread.
const dailyFrequencies: [RegExp, number][] = [
  [/^(?:daily|once (?:daily|a day|per day))$/, 1],
  [/^(?:bd|bid|twice (?:daily|a day|per day))$/, 2],
  [/^(?:tds|tid|thrice (?:daily|a day|per day))$/, 3],
  [/^(?:qid|four times (?:daily|a day|per day))$/, 4],
];

const hourWords = [
  "zero",
  "one",
  "two",
  "three",
  "four",
  "five",
  "six",
  "seven",
  "eight",
  "nine",
  "ten",
  "eleven",
  "twelve",
];

export const dayParts = ["morning", "afternoon", "night", "bedtime"] as const;
export type DayPart = (typeof dayParts)[number];

export type MedicationFrequency =
  | { kind: "slots"; morning: number; afternoon: number; night: number }
  | { kind: "dayPart"; part: DayPart }
  | { kind: "daily"; count: number }
  | { kind: "interval"; hours: number }
  | { kind: "clock"; time: string }
  | { kind: "asNeeded" };

export function parseMedicationFrequency(
  written: string,
): MedicationFrequency | null {
  const text = written
    .normalize("NFKC")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");

  const slots = /^(\d{1,2})\s*-\s*(\d{1,2})\s*-\s*(\d{1,2})$/.exec(text);
  if (slots) {
    const [morning = 0, afternoon = 0, night = 0] = slots.slice(1).map(Number);
    return morning || afternoon || night
      ? { kind: "slots", morning, afternoon, night }
      : null;
  }

  const fixed = dailyFrequencies.find(([pattern]) => pattern.test(text));
  if (fixed) return { kind: "daily", count: fixed[1] };

  const explicitCount = /^(\d+) (?:time|times) (?:daily|a day|per day)$/.exec(
    text,
  );
  if (explicitCount) {
    const count = Number(explicitCount[1]);
    return Number.isSafeInteger(count) && count > 0
      ? { kind: "daily", count }
      : null;
  }

  if (text === "every hour") return { kind: "interval", hours: 1 };
  const interval = /^every (\d{1,2}|[a-z]+) (?:hours?|hrs?)$/.exec(text);
  if (interval?.[1]) {
    const value = interval[1];
    const hours = /^\d/.test(value) ? Number(value) : hourWords.indexOf(value);
    return hours > 0 ? { kind: "interval", hours } : null;
  }

  const part =
    /^(?:every |in the |at )?(morning|afternoon|night|bedtime)$/.exec(
      text,
    )?.[1];
  if (
    part === "morning" ||
    part === "afternoon" ||
    part === "night" ||
    part === "bedtime"
  ) {
    return { kind: "dayPart", part };
  }

  const exact = /^at ((?:[01]\d|2[0-3]):[0-5]\d)$/.exec(text);
  if (exact?.[1]) return { kind: "clock", time: exact[1] };

  const meridian = /^at (0?[1-9]|1[0-2])(?::([0-5]\d))?\s*(am|pm)$/.exec(text);
  if (meridian) {
    const hour = (Number(meridian[1]) % 12) + (meridian[3] === "pm" ? 12 : 0);
    return {
      kind: "clock",
      time: `${String(hour).padStart(2, "0")}:${meridian[2] ?? "00"}`,
    };
  }

  if (/^(?:sos|prn|as needed|when needed)$/.test(text))
    return { kind: "asNeeded" };
  return null;
}
