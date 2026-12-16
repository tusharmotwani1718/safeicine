"use client";

import { useState, type MouseEvent } from "react";
import type {
  CatalogIngredient,
  MatchEvidence,
  MedicineSearchInput,
  RankedMedicine,
} from "@/lib/medicines/catalog-types";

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
  prefix,
  uncertainName,
}: {
  prefix: string;
  uncertainName?: string | null;
}) {
  const [searched, setSearched] = useState<MedicineSearchInput | null>(null);
  const [candidates, setCandidates] = useState<RankedMedicine[]>([]);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  async function search(event: MouseEvent<HTMLButtonElement>) {
    const form = event.currentTarget.form;
    if (!form || pending) return;

    const data = new FormData(form);
    const field = (name: string) =>
      String(data.get(`${prefix}-${name}`) ?? "").trim();
    const input = {
      name: field("name") || uncertainName?.trim() || "",
      strength: field("strength") || null,
      dosageForm: field("dosageForm") || null,
    };

    setSearched(null);
    setCandidates([]);
    if (!input.name) {
      setError("Enter the medicine name or check it on the packaging.");
      return;
    }

    setPending(true);
    setError("");
    try {
      const response = await fetch("/api/medicines/search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
      });
      const result = await response.json();
      if (!response.ok || !Array.isArray(result.candidates)) {
        setError(result.error ?? "Could not search the catalog. Try again.");
        return;
      }
      setSearched(input);
      setCandidates(result.candidates);
    } catch {
      setError("Could not search the catalog. Try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="grid gap-3">
      <div>
        <button
          type="button"
          onClick={search}
          disabled={pending}
          className="rounded-md border border-input px-3 py-2 text-sm font-semibold text-teal-800 hover:bg-muted disabled:opacity-60"
        >
          {pending ? "Searching catalog…" : "Find catalog matches"}
        </button>
      </div>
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
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
