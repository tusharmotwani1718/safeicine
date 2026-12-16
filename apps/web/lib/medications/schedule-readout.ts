import { dayParts, type DayPart } from "./frequency";
import type { IntervalPreviewTime } from "./interval-times";
import { hindiQuantityUnits, parseMedicationQuantity } from "./quantity";
import type { DailySchedule, ScheduleMedicine } from "./schedule";

export const dayPartHindi: Record<DayPart, string> = {
  morning: "सुबह",
  afternoon: "दोपहर",
  night: "रात",
  bedtime: "सोने से पहले",
};

type IntervalPreviews = ReadonlyMap<string, readonly IntervalPreviewTime[]>;

function hindiDigits(value: string | number) {
  return String(value).replace(/\d/g, (digit) => "०१२३४५६७८९"[Number(digit)]!);
}

function spokenQuantity(written: string) {
  const quantity = parseMedicationQuantity(written);
  if (!quantity) return null;
  const amount = hindiDigits(quantity.writtenAmount.normalize("NFKC"))
    .replace(/\s*[/⁄]\s*/g, " बटा ")
    .replace(".", " दशमलव ");
  return `${amount} ${hindiQuantityUnits[quantity.unit]}`;
}

function spokenTime(time: string) {
  const [hours = 0, minutes = 0] = time.split(":").map(Number);
  const hour = hours === 0 ? "शून्य" : hindiDigits(hours);
  return minutes === 0
    ? `${hour} बजे`
    : `${hour} बजकर ${hindiDigits(minutes)} मिनट`;
}

function medicineLines(medicine: ScheduleMedicine, timing?: string) {
  const strength = medicine.strength ? spokenQuantity(medicine.strength) : null;
  const quantity = spokenQuantity(medicine.quantity);
  return [
    timing,
    `दवा। ${medicine.name}।`,
    strength
      ? `दवा की ताकत, ${strength}।`
      : medicine.strength
        ? "दवा की ताकत स्क्रीन पर देखें।"
        : null,
    quantity ? `हर खुराक, ${quantity}।` : "हर खुराक की मात्रा स्क्रीन पर देखें।",
  ].filter((line): line is string => Boolean(line));
}

export function getHindiScheduleReadout(
  schedule: DailySchedule,
  intervalPreviews: IntervalPreviews,
  hasCoverageGaps: boolean,
): string[] {
  const lines: string[] = [];
  for (const part of dayParts) {
    const medicines = schedule.byDayPart[part];
    if (medicines.length) {
      lines.push(`${dayPartHindi[part]}।`);
      for (const medicine of medicines) lines.push(...medicineLines(medicine));
    }
  }

  if (schedule.clockTimes.length) {
    lines.push("लिखे हुए समय, चौबीस घंटे की घड़ी के अनुसार।");
    for (const medicine of schedule.clockTimes) {
      lines.push(...medicineLines(medicine, `${spokenTime(medicine.time)}।`));
    }
  }

  if (schedule.dailyCounts.length) {
    lines.push("रोज़ की खुराकें। इनके लिए घड़ी का समय लिखा नहीं है।");
    for (const medicine of schedule.dailyCounts) {
      lines.push(
        ...medicineLines(medicine),
        `दिन में ${hindiDigits(medicine.count)} बार।`,
      );
    }
  }

  if (schedule.intervals.length) {
    lines.push("तय अंतराल वाली दवाएँ।");
    for (const medicine of schedule.intervals) {
      lines.push(
        ...medicineLines(medicine),
        medicine.hours === 1
          ? "हर घंटे।"
          : `हर ${hindiDigits(medicine.hours)} घंटे में।`,
      );
      const times = intervalPreviews.get(medicine.id) ?? [];
      if (times.length) {
        lines.push("शुरू करने के समय से अगले चौबीस घंटे। समय चौबीस घंटे की घड़ी में हैं।");
        for (const { time, nextDay } of times) {
          lines.push(`${nextDay ? "अगले दिन, " : ""}${spokenTime(time)}।`);
        }
      } else {
        lines.push("घड़ी के समय देखने के लिए, शुरू करने का पुष्टि किया हुआ समय भरें।");
      }
    }
  }

  if (schedule.asNeeded.length) {
    lines.push("ये दवाएँ सिर्फ़ ज़रूरत पड़ने पर।");
    for (const medicine of schedule.asNeeded)
      lines.push(...medicineLines(medicine));
  }

  if (!lines.length) return [];
  const intro = ["दवा लेने की रोज़ की समय-सारणी।"];
  if (hasCoverageGaps || schedule.needsReview.length) {
    intro.push("कुछ दवाओं की जाँच बाकी है। उनकी जानकारी स्क्रीन पर देखें।");
  }
  return [...intro, ...lines];
}

export function selectLocalHindiVoice(voices: readonly SpeechSynthesisVoice[]) {
  const hindi = voices.filter(
    (voice) => voice.localService && /^hi(?:-|$)/i.test(voice.lang),
  );
  return (
    hindi.find((voice) => voice.lang.toLowerCase() === "hi-in") ??
    hindi[0] ??
    null
  );
}
