"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { EvidenceResult } from "@/lib/safety/label-evidence";
import type {
  DoseContext,
  EvidenceTarget,
  SafetyExplanation,
} from "@/lib/safety/types";

export type ExplanationOptions = {
  snapshot: string;
  patient: DoseContext;
  useProfile: boolean;
};

export function ExplainFinding({
  options,
  target,
}: {
  options: ExplanationOptions;
  target: EvidenceTarget;
}) {
  const router = useRouter();
  const activeRequest = useRef<AbortController | null>(null);
  const [pending, setPending] = useState(false);
  const [result, setResult] = useState<{
    explanation: SafetyExplanation;
    evidence: EvidenceResult;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => () => activeRequest.current?.abort(), []);

  const explanation = result?.explanation;
  const sources = explanation?.sources ?? [];
  const doseReferences =
    target.kind === "dose"
      ? (result?.evidence.labels.filter(
          ({ url }) => !sources.some((source) => source.url === url),
        ) ?? [])
      : [];

  async function explain() {
    if (activeRequest.current) return;
    const controller = new AbortController();
    activeRequest.current = controller;
    setPending(true);
    setError(null);
    setResult(null);
    try {
      const response = await fetch("/api/medications/safety", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          snapshot: options.snapshot,
          patient: options.patient,
          evidence: target,
          explain: { useProfile: options.useProfile },
        }),
        signal: controller.signal,
      });
      const body = await response.json();
      if (!response.ok) {
        if (response.status === 409) router.refresh();
        setError(body.error ?? "Could not load the explanation. Try again.");
        return;
      }
      setResult(body);
    } catch {
      if (!controller.signal.aborted)
        setError("Could not load the explanation. Try again.");
    } finally {
      activeRequest.current = null;
      if (!controller.signal.aborted) setPending(false);
    }
  }

  return (
    <div
      className="mt-1 grid justify-items-start gap-2"
      aria-live="polite"
      aria-busy={pending}
    >
      {(!explanation || explanation.status === "unavailable") && (
        <button
          type="button"
          disabled={pending}
          onClick={explain}
          className="rounded-md border border-border bg-background px-3 py-1.5 text-sm font-medium enabled:hover:bg-muted disabled:opacity-50"
        >
          {pending
            ? "Reviewing label evidence…"
            : result || error
              ? "Try again"
              : "Explain finding"}
        </button>
      )}
      {error && (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      )}
      {explanation && (
        <div className="grid w-full gap-2 rounded-md bg-muted/50 p-3">
          <p className="font-medium">{explanation.text}</p>
          {explanation.profileContext && <p>{explanation.profileContext}</p>}
          {options.useProfile &&
            !explanation.profileIncluded &&
            explanation.status !== "unavailable" && (
              <p className="text-muted-foreground">
                No saved health factors were included in this explanation.
              </p>
            )}
          {sources.length > 0 && (
            <ul className="grid gap-1">
              {sources.map(({ url, section, title }, index) => (
                <li key={`${url}/${section}/${index}`}>
                  <a
                    href={url}
                    className="text-teal-800 underline underline-offset-4"
                  >
                    {title}
                    {section ? ` · ${section}` : ""}
                  </a>
                </li>
              ))}
            </ul>
          )}
          {doseReferences.length > 0 && (
            <ul className="grid gap-1">
              {doseReferences.map(({ product, setId, routes, url }) => (
                <li key={setId}>
                  <a
                    href={url}
                    className="text-teal-800 underline underline-offset-4"
                  >
                    {product} · U.S. product label (
                    {routes.join(", ").toLowerCase()})
                  </a>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
