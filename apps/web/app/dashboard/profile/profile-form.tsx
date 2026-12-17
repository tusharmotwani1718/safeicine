"use client";

import { useRef, useState, type FormEvent, type ReactNode } from "react";
import {
  saveProfileRequest,
  type HealthAnswer,
  type SpecialAnswer,
  type PatientProfile,
  type PatientProfileValues,
} from "@/lib/profile/schema";

type InitialProfile = PatientProfileValues & {
  version: string | null;
  updated_at: string | null;
};

const inputClass =
  "rounded-lg border border-border bg-background px-3 py-2.5 text-sm focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring disabled:opacity-50";

const conditionQuestions = [
  ["diabetes", "Diabetes"],
  ["hypertension", "High blood pressure"],
  ["kidney_disease", "Kidney disease"],
  ["liver_disease", "Liver disease"],
  ["heart_disease", "Heart disease"],
] as const;

const historyQuestions = [
  ["drug_allergies", "Known drug or ingredient allergies"],
  ["adverse_reactions", "Previous adverse reactions to medicines"],
  ["bleeding_history", "History of serious bleeding or a bleeding disorder"],
] as const;

const healthOptions: Record<HealthAnswer, string> = {
  yes: "Yes",
  no: "No",
  not_sure: "Not sure",
};

function Section({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: ReactNode;
}) {
  return (
    <section className="grid min-w-0 content-start gap-4 rounded-xl border border-border bg-card p-5 sm:p-6">
      <header>
        <h2 className="text-lg font-semibold tracking-tight">{title}</h2>
        {description && (
          <p className="mt-1 text-sm text-foreground/65">{description}</p>
        )}
      </header>
      {children}
    </section>
  );
}

function AnswerSelect({
  label,
  value,
  onChange,
  special = false,
}: {
  label: string;
  value: SpecialAnswer | null;
  onChange: (value: SpecialAnswer | null) => void;
  special?: boolean;
}) {
  return (
    <label className="flex min-w-0 flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-border/70 py-2.5 text-sm last:border-b-0">
      <span className="min-w-0 flex-1 font-medium">{label}</span>
      <select
        value={value ?? ""}
        onChange={(event) =>
          onChange((event.target.value || null) as SpecialAnswer | null)
        }
        className={`${inputClass} w-32 shrink-0 sm:w-36 ${value === "not_sure" ? "border-amber-200 dark:border-amber-800" : ""}`}
      >
        <option value="">Unanswered</option>
        {(Object.keys(healthOptions) as HealthAnswer[]).map((answer) => (
          <option key={answer} value={answer}>
            {healthOptions[answer]}
          </option>
        ))}
        {special && <option value="not_applicable">Not applicable</option>}
      </select>
    </label>
  );
}

function NumberField({
  label,
  value,
  onChange,
  min = 0,
  max = 1000,
  step = "0.01",
}: {
  label: string;
  value: number | null;
  onChange: (value: number | null) => void;
  min?: number;
  max?: number;
  step?: string;
}) {
  return (
    <label className="grid min-w-0 gap-1.5 text-sm font-medium">
      {label}
      <input
        type="number"
        inputMode={step === "1" ? "numeric" : "decimal"}
        min={min}
        max={max}
        step={step}
        value={value ?? ""}
        placeholder="Optional"
        onChange={(event) =>
          onChange(
            Number.isFinite(event.target.valueAsNumber)
              ? event.target.valueAsNumber
              : null,
          )
        }
        className={`${inputClass} w-full`}
      />
    </label>
  );
}

function DateField({
  label,
  value,
  disabled,
  onChange,
}: {
  label: string;
  value: string | null;
  disabled: boolean;
  onChange: (value: string | null) => void;
}) {
  return (
    <label className="grid min-w-0 gap-1.5 text-sm font-medium">
      {label}
      <input
        type="date"
        value={value ?? ""}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value || null)}
        className={`${inputClass} w-full`}
      />
    </label>
  );
}

function NoteField({
  label,
  value,
  onChange,
  placeholder,
}: {
  label: string;
  value: string | null;
  onChange: (value: string | null) => void;
  placeholder: string;
}) {
  return (
    <label className="grid gap-1.5 text-sm font-medium">
      <span>
        {label}{" "}
        <span className="text-xs font-normal text-foreground/55">
          (optional)
        </span>
      </span>
      <textarea
        rows={2}
        maxLength={1000}
        value={value ?? ""}
        placeholder={placeholder}
        onChange={(event) => onChange(event.target.value || null)}
        className={`${inputClass} w-full resize-y font-normal`}
      />
    </label>
  );
}

export function ProfileForm({ initial }: { initial: InitialProfile }) {
  const {
    version: initialVersion,
    updated_at: initialUpdatedAt,
    ...initialValues
  } = initial;
  const [values, setValues] = useState<PatientProfileValues>(initialValues);
  const [version, setVersion] = useState(initialVersion);
  const [updatedAt, setUpdatedAt] = useState(initialUpdatedAt);
  const [dirty, setDirty] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const saving = useRef(false);

  function update<K extends keyof PatientProfileValues>(
    key: K,
    value: PatientProfileValues[K],
  ) {
    setValues((previous) => ({ ...previous, [key]: value }));
    setDirty(true);
    setError("");
  }

  function updateLab(
    field: "egfr_value" | "creatinine_clearance_value",
    value: number | null,
  ) {
    const date =
      field === "egfr_value" ? "egfr_date" : "creatinine_clearance_date";
    setValues((previous) => ({
      ...previous,
      [field]: value,
      [date]: value === null ? null : previous[date],
    }));
    setDirty(true);
    setError("");
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving.current) return;

    const parsed = saveProfileRequest.safeParse({ version, values });
    if (!parsed.success) {
      setError("Check the entered numbers and report dates, then try again.");
      return;
    }

    saving.current = true;
    setPending(true);
    setError("");
    try {
      const response = await fetch("/api/profile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(parsed.data),
      });
      const body = await response.json().catch(() => null);
      if (!response.ok || !body?.profile) {
        setError(body?.error ?? "Could not save your profile. Try again.");
        return;
      }

      const saved: PatientProfile = body.profile;
      const {
        version: nextVersion,
        updated_at: nextUpdatedAt,
        ...nextValues
      } = saved;
      setValues(nextValues);
      setVersion(nextVersion);
      setUpdatedAt(nextUpdatedAt);
      setDirty(false);
    } catch {
      setError("Could not save your profile. Try again.");
    } finally {
      saving.current = false;
      setPending(false);
    }
  }

  return (
    <form onSubmit={save} aria-busy={pending} className="grid gap-5">
      <fieldset disabled={pending} className="grid min-w-0 gap-5">
        <legend className="sr-only">Patient health questionnaire</legend>
        <Section title="Basic details">
          <div className="grid gap-4 sm:grid-cols-3">
            <NumberField
              label="Age (completed years)"
              value={values.age_years}
              min={0}
              max={130}
              step="1"
              onChange={(age) => update("age_years", age)}
            />
            <NumberField
              label="Weight (kg)"
              value={values.weight_kg}
              min={0.01}
              onChange={(weight) => update("weight_kg", weight)}
            />
            <label className="grid min-w-0 gap-1.5 text-sm font-medium">
              Sex recorded at birth
              <select
                value={values.sex_at_birth ?? ""}
                onChange={(event) =>
                  update(
                    "sex_at_birth",
                    (event.target.value ||
                      null) as PatientProfileValues["sex_at_birth"],
                  )
                }
                className={`${inputClass} w-full`}
              >
                <option value="">Unanswered</option>
                <option value="female">Female</option>
                <option value="male">Male</option>
                <option value="intersex">Intersex</option>
                <option value="not_sure">Not sure</option>
                <option value="prefer_not_to_say">Prefer not to say</option>
              </select>
            </label>
          </div>
        </Section>

        <div className="grid min-w-0 gap-5 lg:grid-cols-2">
          <Section
            title="Medical conditions"
            description="Have you been diagnosed with any of these conditions?"
          >
            <div>
              {conditionQuestions.map(([key, label]) => (
                <AnswerSelect
                  key={key}
                  label={label}
                  value={values[key]}
                  onChange={(answer) =>
                    update(key, answer as HealthAnswer | null)
                  }
                />
              ))}
            </div>
            <NoteField
              label="Other known health conditions"
              value={values.other_conditions}
              onChange={(value) => update("other_conditions", value)}
              placeholder="List other diagnosed conditions, if known"
            />
          </Section>

          <Section title="Medical history">
            <div>
              {historyQuestions.map(([key, label]) => (
                <AnswerSelect
                  key={key}
                  label={label}
                  value={values[key]}
                  onChange={(answer) =>
                    update(key, answer as HealthAnswer | null)
                  }
                />
              ))}
            </div>
            <NoteField
              label="Allergy details"
              value={values.allergy_details}
              onChange={(value) => update("allergy_details", value)}
              placeholder="Medicine or ingredient and known reaction"
            />
            <NoteField
              label="Previous adverse reactions"
              value={values.reaction_details}
              onChange={(value) => update("reaction_details", value)}
              placeholder="Medicine and the reaction experienced"
            />
          </Section>

          <Section title="Special circumstances and lifestyle">
            <div>
              <AnswerSelect
                label="Currently pregnant"
                value={values.pregnancy}
                special
                onChange={(answer) => update("pregnancy", answer)}
              />
              <AnswerSelect
                label="Currently breastfeeding"
                value={values.breastfeeding}
                special
                onChange={(answer) => update("breastfeeding", answer)}
              />
              <AnswerSelect
                label="Do you drink alcohol?"
                value={values.alcohol_use}
                onChange={(answer) =>
                  update("alcohol_use", answer as HealthAnswer | null)
                }
              />
            </div>
            <NoteField
              label="Alcohol consumption details"
              value={values.alcohol_details}
              onChange={(value) => update("alcohol_details", value)}
              placeholder="Frequency and usual amount, if known"
            />
          </Section>

          <Section title="Clinician-set medication limits">
            <AnswerSelect
              label="Has a clinician set a specific medication or dose limit for you?"
              value={values.clinician_set_limits}
              onChange={(answer) =>
                update("clinician_set_limits", answer as HealthAnswer | null)
              }
            />
            <NoteField
              label="Clinician's instructions"
              value={values.clinician_limit_details}
              onChange={(value) => update("clinician_limit_details", value)}
              placeholder="Record the medicine, limit, units, and time period as provided by your clinician"
            />
          </Section>
        </div>

        <Section
          title="Recent laboratory results"
          description="Optional. Use the units shown in the fields. Record ranges or results in other units in the notes below."
        >
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <NumberField
              label="eGFR (mL/min/1.73 m²)"
              value={values.egfr_value}
              onChange={(value) => updateLab("egfr_value", value)}
            />
            <DateField
              label="eGFR report date"
              value={values.egfr_date}
              disabled={values.egfr_value === null}
              onChange={(value) => update("egfr_date", value)}
            />
            <NumberField
              label="Creatinine clearance (mL/min)"
              value={values.creatinine_clearance_value}
              onChange={(value) =>
                updateLab("creatinine_clearance_value", value)
              }
            />
            <DateField
              label="Creatinine clearance report date"
              value={values.creatinine_clearance_date}
              disabled={values.creatinine_clearance_value === null}
              onChange={(value) => update("creatinine_clearance_date", value)}
            />
          </div>
          <NoteField
            label="Other relevant laboratory results"
            value={values.other_lab_results}
            onChange={(value) => update("other_lab_results", value)}
            placeholder="Test name, result, units and report date, if known"
          />
        </Section>

        <div className="sticky bottom-3 z-10 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card p-4 shadow-sm sm:px-6">
          <div className="grid gap-1">
            <p role="status" className="text-sm text-foreground/70">
              {dirty
                ? "Unsaved changes"
                : updatedAt
                  ? "Profile saved"
                  : "Your profile has not been saved yet."}
            </p>
            {updatedAt && (
              <p className="text-xs text-foreground/60">
                Last saved{" "}
                {new Intl.DateTimeFormat("en-IN", {
                  dateStyle: "medium",
                  timeStyle: "short",
                  timeZone: "Asia/Kolkata",
                }).format(new Date(updatedAt))}
              </p>
            )}
            {error && (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            )}
          </div>
          <button
            type="submit"
            disabled={pending || (!dirty && version !== null)}
            className="rounded-lg bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground transition-opacity enabled:hover:opacity-85 disabled:opacity-50"
          >
            {pending ? "Saving…" : "Save profile"}
          </button>
        </div>
      </fieldset>
    </form>
  );
}
