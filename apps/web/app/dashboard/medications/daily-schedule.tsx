"use client";

import Link from "next/link";
import { useMemo, useState, type ReactNode } from "react";
import { dayParts, type DayPart } from "@/lib/medications/frequency";
import { previewIntervalTimes } from "@/lib/medications/interval-times";
import type {
  DailySchedule as Schedule,
  ScheduleMedicine,
} from "@/lib/medications/schedule";
import {
  dayPartHindi,
  getHindiScheduleReadout,
} from "@/lib/medications/schedule-readout";
import { IntervalTimes } from "./interval-times";
import { ScheduleReadout } from "./schedule-readout";

type ReviewReason = Schedule["needsReview"][number]["reasons"][number];
type Translation = readonly [english: string, hindi: string];

const partLabels: Record<DayPart, Translation> = {
  morning: ["Morning", dayPartHindi.morning],
  afternoon: ["Afternoon", dayPartHindi.afternoon],
  night: ["Night", dayPartHindi.night],
  bedtime: ["At bedtime", dayPartHindi.bedtime],
};

const reviewLabels: Record<ReviewReason, Translation> = {
  identity: ["Confirm the medicine name", "दवा का नाम पक्का करें"],
  strength: ["Confirm the strength", "दवा की ताकत पक्की करें"],
  quantity: ["Confirm the amount per dose", "हर खुराक की मात्रा पक्की करें"],
  frequency: [
    "Clarify the dosing frequency",
    "दवा कितनी बार लेनी है, यह स्पष्ट करें",
  ],
  slotQuantity: [
    "Check the amount against the timing notation",
    "लिखे हुए समय के अनुसार खुराक की मात्रा जाँचें",
  ],
  repeated: [
    "Review repeated entries for this medicine",
    "इस दवा की दोहराई गई प्रविष्टियाँ जाँचें",
  ],
};

function Bilingual({ text }: { text: Translation }) {
  return (
    <>
      {text[0]} <span lang="hi">/ {text[1]}</span>
    </>
  );
}

function ScheduleGroup({
  label,
  children,
}: {
  label: Translation;
  children: ReactNode;
}) {
  return (
    <section className="grid gap-2">
      <h3 className="font-semibold">
        <Bilingual text={label} />
      </h3>
      <ul className="divide-y rounded-lg border border-input text-sm">
        {children}
      </ul>
    </section>
  );
}

function MedicineRow({
  medicine,
  children,
}: {
  medicine: ScheduleMedicine;
  children?: ReactNode;
}) {
  return (
    <li className="grid gap-1 px-3 py-2.5">
      <p className="font-medium">
        {medicine.name}
        {medicine.strength ? ` · ${medicine.strength}` : ""}
      </p>
      <p>
        <Bilingual text={["Per dose", "हर खुराक"]} /> · {medicine.quantity}
        {medicine.quantityHindi && (
          <span lang="hi"> / {medicine.quantityHindi}</span>
        )}
      </p>
      {children}
    </li>
  );
}

export function DailySchedule({
  schedule,
  hasTakingMedicines,
  hasCoverageGaps,
}: {
  schedule: Schedule | null;
  hasTakingMedicines: boolean;
  hasCoverageGaps: boolean;
}) {
  const [starts, setStarts] = useState<Record<string, string>>({});
  const intervalPreviews = useMemo(
    () =>
      new Map(
        schedule?.intervals.map(({ id, hours }) => [
          id,
          previewIntervalTimes(starts[id] ?? "", hours),
        ]),
      ),
    [schedule, starts],
  );
  const narration = useMemo(
    () =>
      schedule
        ? getHindiScheduleReadout(schedule, intervalPreviews, hasCoverageGaps)
        : [],
    [schedule, intervalPreviews, hasCoverageGaps],
  );

  return (
    <section
      id="medicine-schedule"
      className="grid scroll-mt-6 gap-4 rounded-xl border border-input bg-card p-5"
      aria-labelledby="medicine-schedule-title"
    >
      <h2 id="medicine-schedule-title" className="text-lg font-semibold">
        <Bilingual
          text={["Daily medicine schedule", "दवा लेने की रोज़ की समय-सारणी"]}
        />
      </h2>
      {!schedule ? (
        <p className="text-sm text-muted-foreground">
          <Bilingual
            text={[
              "Confirm your current list to see the schedule.",
              "समय-सारणी देखने के लिए अपनी मौजूदा दवाओं की सूची की पुष्टि करें।",
            ]}
          />
        </p>
      ) : !hasTakingMedicines ? (
        <p className="text-sm text-muted-foreground">
          <Bilingual
            text={[
              "No medicines are marked as Taking.",
              "किसी भी दवा को ‘ले रहे हैं’ के रूप में नहीं चुना गया है।",
            ]}
          />
        </p>
      ) : (
        <>
          <ScheduleReadout lines={narration} />
          {dayParts.map(
            (part) =>
              schedule.byDayPart[part].length > 0 && (
                <ScheduleGroup key={part} label={partLabels[part]}>
                  {schedule.byDayPart[part].map((medicine) => (
                    <MedicineRow key={medicine.id} medicine={medicine} />
                  ))}
                </ScheduleGroup>
              ),
          )}
          {schedule.clockTimes.length > 0 && (
            <ScheduleGroup label={["Written clock times", "लिखे हुए समय"]}>
              {schedule.clockTimes.map((medicine) => (
                <MedicineRow key={medicine.id} medicine={medicine}>
                  <p>
                    <time dateTime={medicine.time}>{medicine.time}</time>
                  </p>
                </MedicineRow>
              ))}
            </ScheduleGroup>
          )}
          {schedule.dailyCounts.length > 0 && (
            <ScheduleGroup
              label={[
                "Daily frequency · time unspecified",
                "रोज़ कितनी बार · समय तय नहीं है",
              ]}
            >
              {schedule.dailyCounts.map((medicine) => (
                <MedicineRow key={medicine.id} medicine={medicine}>
                  <p>
                    <Bilingual
                      text={[
                        medicine.count === 1
                          ? "Once daily"
                          : `${medicine.count} times daily`,
                        `दिन में ${medicine.count} बार`,
                      ]}
                    />
                  </p>
                </MedicineRow>
              ))}
            </ScheduleGroup>
          )}
          {schedule.intervals.length > 0 && (
            <ScheduleGroup label={["Fixed intervals", "तय अंतराल"]}>
              {schedule.intervals.map((medicine) => (
                <MedicineRow key={medicine.id} medicine={medicine}>
                  <p>
                    <Bilingual
                      text={[
                        medicine.hours === 1
                          ? "Every hour"
                          : `Every ${medicine.hours} hours`,
                        medicine.hours === 1
                          ? "हर घंटे"
                          : `हर ${medicine.hours} घंटे में`,
                      ]}
                    />
                  </p>
                  <IntervalTimes
                    medicine={medicine.name}
                    times={intervalPreviews.get(medicine.id) ?? []}
                    onConfirm={(time) =>
                      setStarts((previous) =>
                        previous[medicine.id] === time
                          ? previous
                          : { ...previous, [medicine.id]: time },
                      )
                    }
                  />
                </MedicineRow>
              ))}
            </ScheduleGroup>
          )}
          {schedule.asNeeded.length > 0 && (
            <ScheduleGroup label={["As needed", "ज़रूरत पड़ने पर"]}>
              {schedule.asNeeded.map((medicine) => (
                <MedicineRow key={medicine.id} medicine={medicine} />
              ))}
            </ScheduleGroup>
          )}
          {schedule.needsReview.length > 0 && (
            <ScheduleGroup label={["Needs review", "जाँच ज़रूरी है"]}>
              {schedule.needsReview.map(({ id, name, reviewHref, reasons }) => (
                <li key={id} className="grid gap-1 px-3 py-2.5">
                  <p className="font-medium">{name}</p>
                  <ul className="list-disc ps-4 text-muted-foreground">
                    {reasons.map((reason) => (
                      <li key={reason}>
                        <Bilingual text={reviewLabels[reason]} />
                      </li>
                    ))}
                  </ul>
                  <Link
                    href={reviewHref}
                    className="w-fit text-teal-800 underline underline-offset-4"
                  >
                    <Bilingual text={["Review entry", "प्रविष्टि देखें"]} />
                  </Link>
                </li>
              ))}
            </ScheduleGroup>
          )}
          {hasCoverageGaps && (
            <p className="text-sm text-muted-foreground">
              <Bilingual
                text={[
                  "Unreviewed photos and medicines marked Not sure may contain missing doses.",
                  "बिना जाँची गई तस्वीरों और ‘पता नहीं’ वाली दवाओं की खुराकें इस सूची से छूट सकती हैं।",
                ]}
              />
            </p>
          )}
        </>
      )}
    </section>
  );
}
