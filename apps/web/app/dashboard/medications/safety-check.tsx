"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import type {
  DoseContext,
  DoseFinding,
  DoseQuestion,
  DoseReview,
  SafetyCheckResponse,
} from "@/lib/safety/types";
import { ExplainFinding, type ExplanationOptions } from "./safety-explanation";

const unknownPatient: DoseContext = {
  isAdult: null,
  needsIndividualLimit: null,
};

const doseIssues: Record<NonNullable<DoseFinding["issue"]>, string> = {
  applicability_unknown: "Confirm whether this adult label reference applies.",
  applicability_conflict:
    "Review the answer that differs from your saved profile, then run the check again.",
  profile_unavailable:
    "Could not read your saved profile. Run the check again to assess this dose.",
  outside_scope:
    "This adult label reference requires an individual review. Ask your doctor or pharmacist which limit applies.",
  incomplete_list:
    "The current list is incomplete, so the total may be missing medicines.",
  uncertain_dose:
    "A medicine lacks a verified oral tablet strength, quantity, or daily frequency the checker can use.",
  repeated_product:
    "Review repeated entries for the same product before adding their doses.",
};

const doseQuestionLabels: Record<DoseQuestion, string> = {
  isAdult: "Is the patient aged 18 or older?",
  needsIndividualLimit:
    "Does the patient have liver or kidney problems, or has a clinician set a medication or dose limit?",
};

const severityLabels = {
  major: "Major",
  moderate: "Moderate",
  minor: "Minor",
  unknown: "Severity unknown",
};

function optionalAnswer(value: string): boolean | null {
  return value === "" ? null : value === "yes";
}

function answerValue(value: boolean | null) {
  return value === null ? "" : value ? "yes" : "no";
}

function DoseAnswers({
  patient,
  setPatient,
  disabled,
  questions,
  conflicts,
}: {
  patient: DoseContext;
  setPatient: (patient: DoseContext) => void;
  disabled: boolean;
  questions: DoseQuestion[];
  conflicts: DoseReview["conflicts"];
}) {
  return (
    <fieldset
      disabled={disabled}
      className="grid w-full gap-3 rounded-lg border p-3"
    >
      <legend className="px-1 text-sm font-semibold">
        Adult dose reference
      </legend>
      {conflicts.length > 0 && (
        <p className="rounded-md bg-amber-50 p-2 text-sm text-amber-950">
          An answer differs from your saved profile. Review it below or{" "}
          <Link
            href="/dashboard/profile"
            className="font-medium underline underline-offset-4"
          >
            update your profile
          </Link>
          .
        </p>
      )}
      {questions.map((key) => {
        const conflict = conflicts.find(({ question }) => question === key);
        return (
          <label key={key} className="grid gap-1 text-sm">
            {doseQuestionLabels[key]}
            <select
              value={answerValue(patient[key])}
              onChange={(event) =>
                setPatient({
                  ...patient,
                  [key]: optionalAnswer(event.target.value),
                })
              }
              className="w-fit rounded-md border border-input bg-background p-2"
            >
              <option value="">
                {conflict
                  ? `Use saved answer (${conflict.savedAnswer ? "Yes" : "No"})`
                  : "Not sure"}
              </option>
              <option value="yes">Yes</option>
              <option value="no">No</option>
            </select>
          </label>
        );
      })}
    </fieldset>
  );
}

function DoseResult({
  dose,
  options,
}: {
  dose: DoseFinding;
  options: ExplanationOptions;
}) {
  const aboveReference = dose.outcome === "above_label_reference";
  return (
    <li className="grid gap-1 rounded-lg border p-3">
      <p
        className={
          aboveReference ? "font-semibold text-red-800" : "font-semibold"
        }
      >
        {dose.ingredient} ·{" "}
        {dose.amountMg === null
          ? "Couldn’t assess"
          : aboveReference
            ? "Above the label reference"
            : "At or below the label reference"}
      </p>
      <p>{dose.medicines.join(", ")}</p>
      {dose.amountMg !== null && (
        <p>
          {dose.amountMg.toLocaleString("en-IN", { maximumFractionDigits: 6 })}{" "}
          mg in 24 hours based on your directions · Adult label reference{" "}
          {dose.referenceMg.toLocaleString("en-IN")} mg in 24 hours
        </p>
      )}
      {dose.issue && <p>{doseIssues[dose.issue]}</p>}
      <p>
        <a
          href={dose.source}
          className="text-teal-800 underline underline-offset-4"
        >
          Product label{dose.sourceSection ? ` (${dose.sourceSection})` : ""}
        </a>
      </p>
      <ExplainFinding
        options={options}
        target={{ kind: "dose", ingredient: dose.ingredient }}
      />
    </li>
  );
}

function DoseEvidencePicker({
  ingredients,
  options,
}: {
  ingredients: string[];
  options: ExplanationOptions;
}) {
  const [selected, setSelected] = useState(ingredients[0] ?? "");
  return (
    <div className="grid justify-items-start gap-2 rounded-lg border p-3">
      <p>
        Couldn’t assess · No applicable dose rule for {ingredients.join(", ")}.
        Ask a pharmacist to confirm the limit for your exact product.
      </p>
      {ingredients.length > 1 && (
        <label className="flex flex-wrap items-center gap-2">
          Ingredient to review
          <select
            value={selected}
            onChange={(event) => setSelected(event.target.value)}
            className="max-w-full rounded-md border border-input bg-background p-2"
          >
            {ingredients.map((ingredient) => (
              <option key={ingredient}>{ingredient}</option>
            ))}
          </select>
        </label>
      )}
      <ExplainFinding
        key={selected}
        options={options}
        target={{ kind: "dose", ingredient: selected }}
      />
    </div>
  );
}

function Results({
  results,
  snapshot,
  patient,
}: {
  results: SafetyCheckResponse;
  snapshot: string;
  patient: DoseContext;
}) {
  const [useProfile, setUseProfile] = useState(false);
  const options = { snapshot, patient, useProfile };
  const hasFindings =
    results.interactions.length > 0 ||
    results.doses.length > 0 ||
    results.ingredientsWithoutDoseRule.length > 0;
  const hasGaps =
    results.incompleteMedicines.length > 0 ||
    results.notSureCount > 0 ||
    results.pendingPhotoCount > 0;
  return (
    <div className="grid w-full gap-5 border-t pt-4 text-sm" aria-live="polite">
      <p>
        Checked the list of <strong>{results.takingCount}</strong>{" "}
        {results.takingCount === 1 ? "entry" : "entries"} marked as Taking.
      </p>
      {hasGaps && (
        <div className="grid gap-1 rounded-lg bg-amber-50 p-3 text-amber-950">
          <p className="font-semibold">
            Couldn’t fully assess the current list
          </p>
          {results.incompleteMedicines.length > 0 && (
            <p>
              Missing catalog match or ingredient details for{" "}
              {results.incompleteMedicines.join(", ")}.
            </p>
          )}
          {results.notSureCount > 0 && (
            <p>
              Entries with taking status marked Not sure ·{" "}
              {results.notSureCount}
            </p>
          )}
          {results.pendingPhotoCount > 0 && (
            <p>
              Photos without extracted medicine details ·{" "}
              {results.pendingPhotoCount}
            </p>
          )}
        </div>
      )}
      {hasFindings && (
        <div className="grid gap-1 rounded-lg border p-3">
          <label className="flex items-start gap-2 font-medium">
            <input
              type="checkbox"
              checked={useProfile}
              onChange={(event) => setUseProfile(event.target.checked)}
              aria-describedby="safety-explanation-privacy"
              className="mt-0.5 size-4 accent-teal-700"
            />
            Use my saved health profile for explanations
          </label>
          <p id="safety-explanation-privacy" className="text-muted-foreground">
            Explanations use OpenAI. Selecting this includes structured health
            factors from your saved profile when you request an explanation.
          </p>
        </div>
      )}

      <section className="grid gap-2" aria-labelledby="safety-duplicates">
        <h3 id="safety-duplicates" className="text-base font-semibold">
          Duplicate ingredients
        </h3>
        {results.repeatedProducts.length > 0 && (
          <p className="rounded-lg bg-amber-50 p-3 text-amber-950">
            Check whether the repeated entries for{" "}
            {results.repeatedProducts.join(", ")} record the same doses.
          </p>
        )}
        {results.duplicates.length > 0 ? (
          <ul className="grid gap-2">
            {results.duplicates.map(({ ingredient, medicines }) => (
              <li key={ingredient} className="rounded-lg border p-3">
                <p className="font-semibold">{ingredient}</p>
                <p>
                  {medicines.join(", ")} contain the same active ingredient.
                </p>
              </li>
            ))}
          </ul>
        ) : (
          <p>No shared ingredients found across identified products.</p>
        )}
      </section>

      <section className="grid gap-2" aria-labelledby="safety-interactions">
        <h3 id="safety-interactions" className="text-base font-semibold">
          Drug interactions
        </h3>
        {results.interactions.length > 0 ? (
          <ul className="grid gap-2">
            {results.interactions.map(
              ({ ingredients, medicines, severity, reason, source }) => (
                <li
                  key={ingredients.join("/")}
                  className="grid gap-1 rounded-lg border p-3"
                >
                  <p
                    className={
                      severity === "major"
                        ? "font-semibold text-red-800"
                        : "font-semibold"
                    }
                  >
                    {severityLabels[severity]} · {ingredients.join(" + ")}
                  </p>
                  <p>{medicines.join(", ")}</p>
                  <p>
                    {reason ??
                      "The catalog flags this combination for review. Ask your doctor or pharmacist before taking these medicines together."}
                  </p>
                  {source && (
                    <p>
                      <a
                        href={source}
                        className="text-teal-800 underline underline-offset-4"
                      >
                        Source for this interaction
                      </a>
                    </p>
                  )}
                  <ExplainFinding
                    key={String(useProfile)}
                    options={options}
                    target={{ kind: "interaction", ingredients }}
                  />
                </li>
              ),
            )}
          </ul>
        ) : (
          <p>
            No interactions found in the catalog for the identified products.
          </p>
        )}
      </section>

      <section className="grid gap-2" aria-labelledby="safety-doses">
        <h3 id="safety-doses" className="text-base font-semibold">
          24-hour dose
        </h3>
        {results.doseReview?.usedSavedProfile && (
          <p className="text-muted-foreground">
            This dose check used answers from your{" "}
            <Link
              href="/dashboard/profile"
              className="text-teal-800 underline underline-offset-4"
            >
              saved health profile
            </Link>
            .
          </p>
        )}
        {results.doses.length > 0 && (
          <ul className="grid gap-2">
            {results.doses.map((dose) => (
              <DoseResult
                key={`${dose.ingredient}/${useProfile}`}
                dose={dose}
                options={options}
              />
            ))}
          </ul>
        )}
        {results.ingredientsWithoutDoseRule.length > 0 && (
          <DoseEvidencePicker
            key={String(useProfile)}
            ingredients={results.ingredientsWithoutDoseRule}
            options={options}
          />
        )}
        {results.doses.length === 0 &&
          results.ingredientsWithoutDoseRule.length === 0 && (
            <p>Couldn’t assess a dose without identified ingredients.</p>
          )}
      </section>

      <p className="text-muted-foreground">
        These checks cover catalogued ingredients, interactions, and selected
        label references. Review flagged findings and unresolved medicines with
        a pharmacist or clinician.
      </p>
    </div>
  );
}

export function SafetyCheck({
  snapshot,
  confirmed,
  takingCount,
}: {
  snapshot: string;
  confirmed: boolean;
  takingCount: number;
}) {
  const router = useRouter();
  const [patient, setPatient] = useState<DoseContext>(unknownPatient);
  const [results, setResults] = useState<SafetyCheckResponse | null>(null);
  const [questions, setQuestions] = useState<DoseQuestion[]>([]);
  const [conflicts, setConflicts] = useState<DoseReview["conflicts"]>([]);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const canCheck = confirmed && takingCount > 0;

  async function check(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || !canCheck) return;

    setPending(true);
    setError(null);
    setResults(null);
    try {
      const response = await fetch("/api/medications/safety", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ snapshot, patient }),
      });
      if (!response.ok) {
        const body = await response.json().catch(() => null);
        if (response.status === 409) router.refresh();
        setError(body?.error ?? "Could not check your medicines. Try again.");
        return;
      }

      const next: SafetyCheckResponse = await response.json();
      setResults(next);
      const review = next.doseReview;
      const needsAnswers = next.doses.some(
        ({ issue }) => issue === "applicability_unknown",
      );
      setConflicts(review?.conflicts ?? []);
      setQuestions(
        review
          ? [
              ...review.questions.filter(
                (key) => needsAnswers || patient[key] !== null,
              ),
              ...review.conflicts.map(({ question }) => question),
            ]
          : [],
      );
    } catch {
      setError("Could not check your medicines. Try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <section
      className="grid gap-4 rounded-xl border border-input bg-card p-5"
      aria-labelledby="safety-title"
    >
      <h2 id="safety-title" className="text-lg font-semibold">
        Medication safety
      </h2>
      {!canCheck && (
        <p className="text-sm text-muted-foreground">
          {takingCount === 0
            ? "Mark at least one current medicine as Taking and confirm your list."
            : "Confirm your current list to run the safety check."}
        </p>
      )}
      <form
        onSubmit={check}
        className="grid justify-items-start gap-3"
        aria-busy={pending}
      >
        {canCheck && questions.length > 0 && (
          <DoseAnswers
            disabled={pending}
            patient={patient}
            questions={questions}
            conflicts={conflicts}
            setPatient={(next) => {
              setPatient(next);
              setResults(null);
            }}
          />
        )}
        <button
          type="submit"
          disabled={pending || !canCheck}
          className="rounded-lg bg-teal-800 px-4 py-2.5 text-sm font-semibold text-white enabled:hover:bg-teal-900 disabled:opacity-50"
        >
          {pending ? "Checking…" : "Check medication safety"}
        </button>
      </form>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      {canCheck && results && (
        <Results results={results} snapshot={snapshot} patient={patient} />
      )}
    </section>
  );
}
