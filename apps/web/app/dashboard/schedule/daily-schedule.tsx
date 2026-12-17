"use client";

import Link from "next/link";
import { useMemo, useState, type ReactNode } from "react";
import type { DayPart } from "@/lib/medications/frequency";
import { previewIntervalTimes } from "@/lib/medications/interval-times";
import {
  getDayPartRows,
  type DailySchedule as Schedule,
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
    <tbody>
      <tr className="border-b border-border bg-muted/35">
        <th
          scope="rowgroup"
          colSpan={4}
          className="px-3 py-2.5 text-sm font-semibold sm:px-4"
        >
          <Bilingual text={label} />
        </th>
      </tr>
      {children}
    </tbody>
  );
}

type DisplayMedicine = {
  name: string;
  strength: string | null;
  quantity: string | null;
  quantityHindi: string | null;
};

function DoseText({ medicine }: { medicine: DisplayMedicine }) {
  return medicine.quantity ? (
    <>
      {medicine.quantity}
      {medicine.quantityHindi && (
        <span lang="hi"> / {medicine.quantityHindi}</span>
      )}
      {!medicine.quantityHindi && (
        <span className="block text-xs text-foreground/60">
          <Bilingual text={["As recorded", "जैसा लिखा है"]} />
        </span>
      )}
    </>
  ) : (
    "—"
  );
}

function MedicineRow({
  medicine,
  children,
}: {
  medicine: DisplayMedicine;
  children: ReactNode;
}) {
  return (
    <tr className="border-b border-border/70">
      <th
        scope="row"
        className="break-words px-3 py-3 text-left align-top font-normal md:px-4"
      >
        <p className="font-semibold leading-snug">{medicine.name}</p>
        <div className="mt-1 grid gap-1 text-xs text-foreground/70 md:hidden">
          {medicine.strength && <p>{medicine.strength}</p>}
          {medicine.quantity && (
            <p>
              <Bilingual text={["Per dose", "हर खुराक"]} /> ·{" "}
              <DoseText medicine={medicine} />
            </p>
          )}
        </div>
      </th>
      <td className="hidden break-words px-3 py-3 align-top md:table-cell">
        {medicine.strength ?? "—"}
      </td>
      <td className="hidden break-words px-3 py-3 align-top md:table-cell">
        <DoseText medicine={medicine} />
      </td>
      <td className="break-words px-3 py-3 align-top md:px-4">{children}</td>
    </tr>
  );
}

export function DailySchedule({
  schedule,
  takingCount,
  hasCoverageGaps,
}: {
  schedule: Schedule | null;
  takingCount: number;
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
  const dayPartRows = useMemo(
    () => (schedule ? getDayPartRows(schedule) : []),
    [schedule],
  );

  if (!schedule) {
    return (
      <section className="grid justify-items-start gap-3 rounded-xl border border-border bg-card p-5">
        <p className="text-sm text-foreground/70">
          <Bilingual
            text={[
              "Confirm your current list to see the schedule.",
              "समय-सारणी देखने के लिए अपनी मौजूदा दवाओं की सूची की पुष्टि करें।",
            ]}
          />
        </p>
        <Link
          href="/dashboard/medications"
          className="rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground"
        >
          <Bilingual
            text={["Review current medicines", "मौजूदा दवाओं की जाँच करें"]}
          />
        </Link>
      </section>
    );
  }

  if (!takingCount) {
    return (
      <p className="rounded-xl border border-border bg-card p-5 text-sm text-foreground/70">
        <Bilingual
          text={[
            "No medicines are marked as Taking.",
            "किसी भी दवा को ‘ले रहे हैं’ के रूप में नहीं चुना गया है।",
          ]}
        />
      </p>
    );
  }

  return (
    <section id="medicine-schedule" className="grid min-w-0 gap-5">
      <div className="flex flex-wrap items-start justify-between gap-4 rounded-xl border border-border bg-card p-5">
        <div className="grid gap-2">
          <p className="font-semibold">
            <Bilingual
              text={[
                `${takingCount} medicine${takingCount === 1 ? "" : "s"} in your current list`,
                `मौजूदा सूची में ${takingCount} दवाएँ`,
              ]}
            />
          </p>
          {schedule.needsReview.length > 0 && (
            <p className="text-sm text-foreground/65">
              <Bilingual
                text={[
                  `${schedule.needsReview.length} ${schedule.needsReview.length === 1 ? "entry needs" : "entries need"} review`,
                  `${schedule.needsReview.length} दवाओं की जाँच बाकी है`,
                ]}
              />
            </p>
          )}
        </div>
        <ScheduleReadout lines={narration} />
      </div>

      {hasCoverageGaps && (
        <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-950 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-100">
          <Bilingual
            text={[
              "Unreviewed photos and medicines marked Not sure may contain missing doses.",
              "बिना जाँची गई तस्वीरों और ‘पता नहीं’ वाली दवाओं की खुराकें इस सूची से छूट सकती हैं।",
            ]}
          />
        </p>
      )}

      {schedule.dailyCounts.length > 0 && (
        <p className="text-sm text-foreground/70">
          <Bilingual
            text={[
              "Under daily frequency, the number of doses is known. The written instructions must specify a time to place them in the morning, afternoon, or night.",
              "रोज़ की खुराकों की संख्या पता है। उन्हें सुबह, दोपहर या रात में रखने के लिए लिखे हुए निर्देशों में समय होना चाहिए।",
            ]}
          />
        </p>
      )}

      <div className="overflow-hidden rounded-xl border border-border bg-card">
        <table className="w-full table-fixed text-left text-sm">
          <caption className="sr-only">
            Daily medicine schedule / दवा लेने की रोज़ की समय-सारणी
          </caption>
          <thead className="border-b border-border bg-muted/55 text-xs text-foreground/70">
            <tr>
              <th
                scope="col"
                className="w-[46%] px-3 py-3 font-medium md:w-[27%] md:px-4"
              >
                <Bilingual text={["Medicine", "दवा"]} />
              </th>
              <th
                scope="col"
                className="hidden w-[14%] px-3 py-3 font-medium md:table-cell"
              >
                <Bilingual text={["Strength", "ताकत"]} />
              </th>
              <th
                scope="col"
                className="hidden w-[18%] px-3 py-3 font-medium md:table-cell"
              >
                <Bilingual text={["Per dose", "हर खुराक"]} />
              </th>
              <th
                scope="col"
                className="w-[54%] px-3 py-3 font-medium md:w-[41%] md:px-4"
              >
                <Bilingual text={["Timing / Frequency", "समय / कितनी बार"]} />
              </th>
            </tr>
          </thead>
          {(dayPartRows.length > 0 || schedule.clockTimes.length > 0) && (
            <ScheduleGroup label={["Written timings", "लिखे हुए समय"]}>
              {dayPartRows.map((medicine) => (
                <MedicineRow key={medicine.id} medicine={medicine}>
                  <ul className="grid gap-1 font-medium">
                    {medicine.parts.map((part) => (
                      <li key={part}>
                        <Bilingual text={partLabels[part]} />
                      </li>
                    ))}
                  </ul>
                </MedicineRow>
              ))}
              {schedule.clockTimes.map((medicine) => (
                <MedicineRow key={medicine.id} medicine={medicine}>
                  <time className="font-medium" dateTime={medicine.time}>
                    {medicine.time}
                  </time>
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
                  <p className="font-medium">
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
                  <p className="font-medium">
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
                <MedicineRow key={medicine.id} medicine={medicine}>
                  <Bilingual text={["As needed", "ज़रूरत पड़ने पर"]} />
                </MedicineRow>
              ))}
            </ScheduleGroup>
          )}
          {schedule.needsReview.length > 0 && (
            <ScheduleGroup label={["Needs review", "जाँच ज़रूरी है"]}>
              {schedule.needsReview.map((medicine) => (
                <MedicineRow key={medicine.id} medicine={medicine}>
                  <ul className="grid list-disc gap-1 ps-4 text-xs text-foreground/70 sm:text-sm">
                    {medicine.reasons.map((reason) => (
                      <li key={reason}>
                        <Bilingual text={reviewLabels[reason]} />
                      </li>
                    ))}
                  </ul>
                  <Link
                    href={medicine.reviewHref}
                    className="mt-2 inline-block text-sm font-medium text-teal-800 underline underline-offset-4"
                  >
                    <Bilingual text={["Review entry", "प्रविष्टि देखें"]} />
                  </Link>
                </MedicineRow>
              ))}
            </ScheduleGroup>
          )}
        </table>
      </div>
    </section>
  );
}
