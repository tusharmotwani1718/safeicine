"use client";

import { useRef, useState, type FormEvent } from "react";
import {
  contextLabels,
  medicineLabels,
  type ExtractedField,
  type PrescriptionReview,
} from "@/lib/prescriptions/extraction-schema";
import type { ExtractionRow } from "@/lib/prescriptions/extractions";
import {
  catalogSearchName,
  currentVerification,
  initialReview,
  isVerificationField,
  type CatalogDecision,
  type FieldDecision,
  type MedicineVerification,
  type ReviewMedicine,
  type VerificationField,
} from "@/lib/prescriptions/verification";
import { MedicineCandidates } from "./medicine-candidates";

function endpoint(batchId: string, position: number) {
  return `/api/prescriptions/${batchId}/photos/${position}/extraction`;
}

function cleanValues<K extends string>(values: Record<K, string | null>) {
  return Object.fromEntries(
    (Object.keys(values) as K[]).map((key) => [
      key,
      values[key]?.trim() || null,
    ]),
  ) as Record<K, string | null>;
}

type ReviewChoice = FieldDecision["status"] | "needs_review";

function ReviewFields<const K extends string>({
  fields,
  labels,
  values,
  onEdit,
  decisions,
  onDecision,
}: {
  fields: Record<K, ExtractedField>;
  labels: Record<K, string>;
  values: Record<K, string | null>;
  onEdit: (key: K, value: string) => void;
  decisions?: MedicineVerification["fields"];
  onDecision?: (key: VerificationField, choice: ReviewChoice) => void;
}) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {(Object.keys(labels) as K[]).map((key) => {
        const field = fields[key];
        const value = values[key] ?? "";
        const needsReview = field.status === "needs_review";

        return (
          <div key={key} className="grid content-start gap-1.5 text-sm">
            <label className="grid gap-1.5 font-medium">
              {labels[key]}
              <input
                value={value}
                onChange={(event) => onEdit(key, event.currentTarget.value)}
                placeholder={needsReview ? "Not sure" : "Not written"}
                maxLength={500}
                className="w-full rounded-md border border-input px-3 py-2 font-normal focus-visible:outline-2 focus-visible:outline-teal-700"
              />
            </label>
            {needsReview && (
              <p className="text-amber-800">
                {value ? "Originally uncertain" : "Needs review"}
                {field.raw ? ` · Visible text: ${field.raw}` : ""}
              </p>
            )}
            {field.status === "read" && values[key] !== field.value && (
              <p className="text-muted-foreground">Transcribed: {field.raw}</p>
            )}
            {onDecision && isVerificationField(key) && (
              <select
                aria-label={`${labels[key]} verification`}
                value={decisions?.[key]?.status ?? "needs_review"}
                onChange={(event) =>
                  onDecision(key, event.currentTarget.value as ReviewChoice)
                }
                className="w-fit rounded-md border border-input bg-background px-2 py-1.5 text-sm"
              >
                <option value="needs_review">Needs review</option>
                <option value="confirmed" disabled={!value.trim()}>
                  Confirmed
                </option>
                <option value="not_sure">Not sure / पता नहीं</option>
              </select>
            )}
          </div>
        );
      })}
    </div>
  );
}

function PhotoReview({
  batchId,
  row,
  onSaved,
}: {
  batchId: string;
  row: ExtractionRow;
  onSaved: (row: ExtractionRow) => void;
}) {
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [error, setError] = useState("");
  const result = row.result;
  const [draft, setDraft] = useState<PrescriptionReview | null>(
    () => row.review ?? (result ? initialReview(result) : null),
  );
  const [verification, setVerification] = useState<MedicineVerification[]>(
    () =>
      draft?.medicines.map((values, index) =>
        currentVerification(values, row.verification?.[index]),
      ) ?? [],
  );

  if (!result || !draft) return null;

  function markChanged() {
    setDirty(true);
    setError("");
  }

  function editMedicine(
    index: number,
    key: keyof ReviewMedicine,
    value: string,
  ) {
    if (!draft) return;
    const values = draft.medicines[index];
    if (!values) return;
    const updated = { ...values, [key]: value };
    setDraft({
      ...draft,
      medicines: draft.medicines.map((entry, position) =>
        position === index ? updated : entry,
      ),
    });
    setVerification((previous) =>
      previous.map((entry, position) =>
        position === index
          ? currentVerification(cleanValues(updated), entry)
          : entry,
      ),
    );
    markChanged();
  }

  function verifyField(
    index: number,
    key: VerificationField,
    choice: ReviewChoice,
  ) {
    const value = draft?.medicines[index]?.[key]?.trim() || null;
    if (choice === "confirmed" && !value) return;

    setVerification((previous) =>
      previous.map((entry, position) => {
        if (position !== index) return entry;
        const fields = { ...entry.fields };
        if (choice === "needs_review") delete fields[key];
        else fields[key] = { status: choice, value };
        return { ...entry, fields };
      }),
    );
    markChanged();
  }

  function verifyCatalog(index: number, choice: CatalogDecision) {
    setVerification((previous) =>
      previous.map((entry, position) =>
        position === index ? { ...entry, catalog: choice } : entry,
      ),
    );
    markChanged();
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!draft || saving) return;
    const review = {
      context: cleanValues(draft.context),
      medicines: draft.medicines.map(cleanValues),
    };
    setSaving(true);
    setError("");

    try {
      const response = await fetch(endpoint(batchId, row.position), {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          reviewedAt: row.reviewed_at,
          review,
          verification: review.medicines.map((values, index) =>
            currentVerification(values, verification[index]),
          ),
        }),
      });
      const payload = await response.json();
      if (!response.ok || !payload.extraction) {
        setError(payload.error ?? "Could not save your review.");
        return;
      }
      const saved: ExtractionRow = payload.extraction;
      setDraft(saved.review ?? review);
      setVerification(saved.verification ?? []);
      setDirty(false);
      onSaved(saved);
    } catch {
      setError("Could not save your review. Try again.");
    } finally {
      setSaving(false);
    }
  }

  if (
    result.documentStatus === "unreadable" ||
    result.documentStatus === "not_a_prescription"
  ) {
    return (
      <p className="text-sm text-muted-foreground">
        {result.documentStatus === "unreadable"
          ? "This photo was unreadable. Upload a clearer photo to extract its details."
          : "This photo could not be identified as a prescription."}
      </p>
    );
  }

  return (
    <form onSubmit={save} className="grid gap-5">
      <fieldset disabled={saving} className="grid gap-5">
        <legend className="sr-only">
          Review extracted prescription details
        </legend>
        <p className="text-sm text-muted-foreground">
          Compare the written details with the photo. Confirm the fields you can
          verify, choose Not sure for the others, then save your review.
        </p>
        <ReviewFields
          fields={result.context}
          labels={contextLabels}
          values={draft.context}
          onEdit={(key, value) => {
            setDraft({ ...draft, context: { ...draft.context, [key]: value } });
            markChanged();
          }}
        />
        {result.medicines.map(({ fields, rawLine, sourceLine }, index) => {
          const values = draft.medicines[index];
          if (!values) return null;
          const normalized = cleanValues(values);
          const decisions = currentVerification(
            normalized,
            verification[index],
          );
          return (
            <section
              key={index}
              className="grid gap-3 border-t border-input pt-4"
            >
              <h4 className="font-semibold">Medicine {index + 1}</h4>
              {rawLine && (
                <p className="whitespace-pre-wrap text-sm text-muted-foreground">
                  {sourceLine ? `Line ${sourceLine} · ` : ""}
                  {rawLine}
                </p>
              )}
              <ReviewFields
                fields={fields}
                labels={medicineLabels}
                values={values}
                decisions={decisions.fields}
                onEdit={(key, value) => editMedicine(index, key, value)}
                onDecision={(key, choice) => verifyField(index, key, choice)}
              />
              <MedicineCandidates
                values={normalized}
                searchName={catalogSearchName(normalized, fields.name)}
                choice={decisions.catalog}
                onChoice={(choice) => verifyCatalog(index, choice)}
              />
            </section>
          );
        })}
        {result.medicines.length === 0 && (
          <p className="text-sm text-muted-foreground">
            No medicine lines were readable.
          </p>
        )}
        {result.rawText && (
          <details className="rounded-md bg-muted px-3 py-2 text-sm">
            <summary className="cursor-pointer font-medium">
              Original transcription
            </summary>
            <pre className="mt-2 whitespace-pre-wrap font-sans text-muted-foreground">
              {result.rawText}
            </pre>
          </details>
        )}
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="submit"
            className="rounded-lg border border-input px-4 py-2 text-sm font-semibold hover:bg-muted disabled:opacity-60"
          >
            {saving ? "Saving review…" : "Save review"}
          </button>
          {(dirty || row.reviewed_at) && (
            <span role="status" className="text-sm text-muted-foreground">
              {dirty ? "Unsaved changes" : "Review saved"}
            </span>
          )}
        </div>
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
      </fieldset>
    </form>
  );
}

export function ExtractionPanel({
  batchId,
  photoCount,
  initial,
}: {
  batchId: string;
  photoCount: number;
  initial: ExtractionRow[];
}) {
  const [extractions, setExtractions] = useState<Record<number, ExtractionRow>>(
    () => Object.fromEntries(initial.map((row) => [row.position, row])),
  );
  const [errors, setErrors] = useState<Record<number, string>>({});
  const [active, setActive] = useState<number | null>(null);
  const running = useRef(false);
  const pending = Array.from(
    { length: photoCount },
    (_, index) => index + 1,
  ).filter((position) => extractions[position]?.status !== "complete");

  function update(row: ExtractionRow) {
    setExtractions((previous) => ({ ...previous, [row.position]: row }));
  }

  async function extract() {
    if (running.current) return;
    running.current = true;
    setErrors({});

    try {
      for (const position of pending) {
        setActive(position);
        try {
          const response = await fetch(endpoint(batchId, position), {
            method: "POST",
          });
          const payload = await response.json().catch(() => null);
          if (!response.ok || !payload?.extraction) {
            setErrors((previous) => ({
              ...previous,
              [position]:
                payload?.error ?? "Could not extract this photo. Try again.",
            }));
            if ([401, 403, 429, 503].includes(response.status)) break;
            continue;
          }
          update(payload.extraction);
        } catch {
          setErrors((previous) => ({
            ...previous,
            [position]: "Could not connect. Try again to resume extraction.",
          }));
          break;
        }
      }
    } finally {
      setActive(null);
      running.current = false;
    }
  }

  return (
    <section
      aria-labelledby="extraction-title"
      className="mt-8 border-t border-input pt-6"
    >
      <h2 id="extraction-title" className="text-xl font-semibold">
        Prescription details
      </h2>
      {pending.length > 0 && (
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={extract}
            disabled={active !== null}
            className="rounded-lg bg-teal-800 px-4 py-2.5 text-sm font-semibold text-white enabled:hover:bg-teal-900 disabled:opacity-60"
          >
            {active === null
              ? Object.keys(errors).length
                ? "Retry extraction"
                : "Extract details"
              : `Extracting photo ${active} of ${photoCount}…`}
          </button>
          <p role="status" className="text-sm text-muted-foreground">
            {active === null
              ? "Photos are sent to OpenAI for transcription."
              : `${photoCount - pending.length} of ${photoCount} photos processed`}
          </p>
        </div>
      )}
      <div className="mt-4 grid gap-4">
        {Array.from({ length: photoCount }, (_, index) => index + 1).map(
          (position) => {
            const row = extractions[position];
            const error = errors[position];
            if (!row && !error && active !== position) return null;

            return (
              <section
                key={position}
                className="rounded-xl border border-input p-4 sm:p-5"
              >
                <h3 className="mb-3 font-semibold">Photo {position}</h3>
                {error && (
                  <p role="alert" className="text-sm text-destructive">
                    {error}
                  </p>
                )}
                {row?.result && (
                  <PhotoReview batchId={batchId} row={row} onSaved={update} />
                )}
                {!row?.result && !error && (
                  <p className="text-sm text-muted-foreground">
                    {active === position
                      ? "Reading this photo…"
                      : row?.status === "failed"
                        ? "Extraction failed. You can retry."
                        : "This photo hasn’t finished processing."}
                  </p>
                )}
              </section>
            );
          },
        )}
      </div>
    </section>
  );
}
