"use client";

import { useState } from "react";
import type {
  CatalogIngredient,
  MatchEvidence,
  MedicineSearchInput,
  RankedMedicine,
} from "@/lib/medicines/catalog-types";
import {
  hasCatalogConflict,
  sameCatalogInput,
  verificationInput,
  type CatalogDecision,
} from "@/lib/prescriptions/verification";

function ingredientLabel(ingredient: CatalogIngredient) {
  const {
    name,
    raw_composition,
    strength_value,
    strength_unit,
    basis_value,
    basis_unit,
  } = ingredient;
  if (!name || strength_value === null || !strength_unit)
    return raw_composition;

  const basis =
    basis_value && basis_unit
      ? basis_value === 1 && basis_unit !== "ml"
        ? ` per ${basis_unit}`
        : ` per ${basis_value} ${basis_unit}`
      : "";
  return `${name} ${strength_value} ${strength_unit}${basis}`;
}

function evidenceLabel(field: string, evidence: MatchEvidence) {
  if (evidence === "match") return `${field} matches`;
  if (evidence === "partial") return `Partial ${field.toLowerCase()} match`;
  if (evidence === "mismatch") return `Different ${field.toLowerCase()}`;
  if (evidence === "unknown") return `${field} could not be compared`;
  return null;
}

const nameLabels = {
  exact: "Exact name",
  normalized: "Same brand name",
  fuzzy: "Similar name",
};

export function MedicineCandidates({
  values,
  searchName,
  choice,
  onChoice,
}: {
  values: Parameters<typeof verificationInput>[0];
  searchName: string | null;
  choice: CatalogDecision | null;
  onChoice: (choice: CatalogDecision) => void;
}) {
  const input = verificationInput(values);
  const [searchResult, setSearchResult] = useState<{
    query: MedicineSearchInput;
    input: ReturnType<typeof verificationInput>;
  } | null>(null);
  const [candidates, setCandidates] = useState<RankedMedicine[]>([]);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const searched =
    searchResult && sameCatalogInput(searchResult.input, input)
      ? searchResult.query
      : null;

  async function search() {
    if (pending) return;

    setSearchResult(null);
    setCandidates([]);
    if (!searchName) {
      setError("Enter the medicine name or check it on the packaging.");
      return;
    }
    const query = { ...input, name: searchName };

    setPending(true);
    setError("");
    try {
      const response = await fetch("/api/medicines/search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(query),
      });
      const result = await response.json();
      if (!response.ok || !Array.isArray(result.candidates)) {
        setError(result.error ?? "Could not search the catalog. Try again.");
        return;
      }
      setSearchResult({ query, input });
      setCandidates(result.candidates);
    } catch {
      setError("Could not search the catalog. Try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={search}
          disabled={pending}
          className="rounded-md border border-input px-3 py-2 text-sm font-semibold text-teal-800 hover:bg-muted disabled:opacity-60"
        >
          {pending ? "Searching catalog…" : "Find catalog matches"}
        </button>
        <button
          type="button"
          aria-pressed={choice?.status === "not_sure"}
          onClick={() => onChoice({ status: "not_sure", input })}
          className="rounded-md border border-input px-3 py-2 text-sm font-medium aria-pressed:bg-muted"
        >
          Match not sure / पता नहीं
        </button>
      </div>
      <p role="status" className="text-sm text-muted-foreground">
        {choice?.status === "confirmed"
          ? `Selected catalog match: ${choice.productName ?? choice.medicineId}`
          : choice?.status === "not_sure"
            ? "Catalog match marked Not sure"
            : "Catalog match needs review"}
      </p>
      {searchResult && !searched && (
        <p className="text-sm text-muted-foreground">
          The medicine details changed. Search again to see matches.
        </p>
      )}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      {searched && (
        <div className="grid gap-2">
          <p role="status" className="text-sm text-muted-foreground">
            {candidates.length
              ? `Catalog matches for “${searched.name}”${searched.strength ? ` · ${searched.strength}` : ""}${searched.dosageForm ? ` · ${searched.dosageForm}` : ""}`
              : `No catalog matches for “${searched.name}”. Check the spelling on the medicine packaging.`}
          </p>
          {candidates.length > 0 && (
            <ul className="divide-y rounded-lg border border-input">
              {candidates.map((candidate) => (
                <li key={candidate.id} className="grid gap-1 px-3 py-3 text-sm">
                  <p className="font-semibold">{candidate.name}</p>
                  <p className="text-muted-foreground">
                    {candidate.ingredients.length
                      ? candidate.ingredients.map(ingredientLabel).join(" + ")
                      : "Ingredient details unavailable in the catalog"}
                  </p>
                  {candidate.manufacturer && (
                    <p className="text-muted-foreground">
                      {candidate.manufacturer}
                    </p>
                  )}
                  <p className="text-xs text-muted-foreground">
                    {[
                      nameLabels[candidate.name_match],
                      evidenceLabel("Strength", candidate.strengthMatch),
                      evidenceLabel("Dosage form", candidate.formMatch),
                      evidenceLabel(
                        "Release formulation",
                        candidate.releaseMatch,
                      ),
                      candidate.is_discontinued
                        ? "Discontinued in catalog"
                        : null,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                  <button
                    type="button"
                    aria-pressed={
                      choice?.status === "confirmed" &&
                      choice.medicineId === candidate.id
                    }
                    disabled={hasCatalogConflict(candidate)}
                    onClick={() =>
                      onChoice({
                        status: "confirmed",
                        input,
                        medicineId: candidate.id,
                        productName: candidate.name,
                      })
                    }
                    className="mt-1 w-fit rounded-md border border-input px-3 py-2 font-medium text-teal-800 hover:bg-muted disabled:opacity-50 aria-pressed:bg-muted"
                  >
                    {hasCatalogConflict(candidate)
                      ? "Does not match the written details"
                      : "Confirm this match"}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
