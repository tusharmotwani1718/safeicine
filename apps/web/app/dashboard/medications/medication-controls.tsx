"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, useTransition, type FormEvent } from "react";
import {
  statusLabels,
  type ManualValues,
  type UseStatus,
} from "@/lib/medications/schema";
import type {
  ManualMedication,
  MedicationList,
  PrescriptionMedication,
} from "@/lib/medications/types";
import {
  sameCatalogInput,
  verificationInput,
  type CatalogDecision,
} from "@/lib/prescriptions/verification";
import { MedicineCandidates } from "../prescriptions/[id]/medicine-candidates";

function useMedicationSave() {
  const router = useRouter();
  const [sending, setSending] = useState(false);
  const [refreshing, refresh] = useTransition();
  const [error, setError] = useState("");

  async function save(command: object) {
    if (sending || refreshing) return false;
    setSending(true);
    setError("");

    try {
      const response = await fetch("/api/medications", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(command),
      });
      if (!response.ok) {
        const result = await response.json().catch(() => null);
        setError(result?.error ?? "Could not save. Try again.");
        if (response.status === 409) refresh(() => router.refresh());
        return false;
      }
      refresh(() => router.refresh());
      return true;
    } catch {
      setError("Could not save. Try again.");
      return false;
    } finally {
      setSending(false);
    }
  }

  return { save, pending: sending || refreshing, error };
}

const statusStyles: Record<UseStatus, string> = {
  taking: "border-primary/65 bg-primary/25 text-foreground",
  not_taking: "border-border bg-muted text-foreground/75",
  not_sure:
    "border-amber-200 bg-amber-50 text-amber-950 dark:border-amber-700 dark:bg-amber-950/40 dark:text-amber-200",
};

function MedicationStatus({
  medicine,
  name,
}: {
  medicine: PrescriptionMedication | ManualMedication;
  name: string;
}) {
  const { save, pending, error } = useMedicationSave();

  return (
    <div className="grid gap-1">
      <select
        aria-label={`Current status for ${name}`}
        value={medicine.status ?? ""}
        disabled={pending}
        onChange={(event) => {
          const status = event.currentTarget.value as UseStatus | "";
          if (!status || medicine.status === status) return;
          void save(
            "source" in medicine
              ? {
                  action: "prescription_status",
                  source: medicine.source,
                  version: medicine.version,
                  status,
                }
              : {
                  action: "manual_status",
                  id: medicine.id,
                  version: medicine.version,
                  status,
                },
          );
        }}
        className={`w-full rounded-md border px-2.5 py-2 text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-60 ${medicine.status ? statusStyles[medicine.status] : "border-dashed border-border bg-background text-foreground/75"}`}
      >
        <option value="" disabled>
          Choose status
        </option>
        {(Object.keys(statusLabels) as UseStatus[]).map((status) => (
          <option
            key={status}
            value={status}
            className="bg-background text-foreground"
          >
            {statusLabels[status]}
          </option>
        ))}
      </select>
      {pending && (
        <p role="status" className="text-xs text-foreground/65">
          Saving…
        </p>
      )}
      {error && (
        <p role="alert" className="break-words text-xs text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}

export function MedicationRow({
  medicine,
}: {
  medicine: PrescriptionMedication | ManualMedication;
}) {
  const [editing, setEditing] = useState(false);
  const manual = "id" in medicine ? medicine : null;
  const catalog =
    "verification" in medicine ? medicine.verification.catalog : null;
  const name =
    manual?.catalogName ??
    (catalog?.status === "confirmed" ? catalog.productName : null) ??
    medicine.values.name ??
    ("source" in medicine
      ? (medicine.rawName ?? `Medicine ${medicine.source.index + 1}`)
      : "Medicine");
  const catalogConfirmed = manual
    ? Boolean(manual.catalogId)
    : catalog?.status === "confirmed";
  const { strength, dosageForm, quantity, frequency } = medicine.values;
  const productDetails = [strength, dosageForm].filter(Boolean).join(" · ");

  return (
    <>
      <tr
        id={manual ? `medicine-${manual.id}` : undefined}
        className="scroll-mt-6 border-b border-border/70 last:border-b-0 hover:bg-muted/35"
      >
        <th
          scope="row"
          className="px-3 py-3 text-left align-middle font-normal break-words sm:px-4"
        >
          <p className="font-semibold leading-snug">{name}</p>
          {productDetails && (
            <p className="mt-1 text-xs leading-relaxed text-foreground/65">
              {productDetails}
            </p>
          )}
          <div className="mt-1 grid gap-0.5 text-xs text-foreground/65 sm:hidden">
            {quantity && <p>Dose · {quantity}</p>}
            {frequency && <p>Frequency · {frequency}</p>}
          </div>
          {!catalogConfirmed && (
            <p className="mt-1 text-xs text-amber-800 dark:text-amber-300">
              Catalog match needs review
            </p>
          )}
          {manual && (
            <button
              type="button"
              aria-expanded={editing}
              aria-controls={editing ? `edit-medicine-${manual.id}` : undefined}
              onClick={() => setEditing(!editing)}
              className="mt-1 cursor-pointer text-xs font-medium text-teal-800 underline underline-offset-2"
            >
              {editing ? "Close edit" : "Edit medicine"}
            </button>
          )}
        </th>
        <td className="hidden px-3 py-3 align-middle break-words text-foreground/75 sm:table-cell">
          {quantity ?? "—"}
        </td>
        <td className="hidden px-3 py-3 align-middle break-words text-foreground/75 sm:table-cell">
          {frequency ?? "—"}
        </td>
        <td className="px-3 py-3 align-middle sm:px-4">
          <MedicationStatus medicine={medicine} name={name} />
        </td>
      </tr>
      {manual && editing && (
        <tr
          id={`edit-medicine-${manual.id}`}
          className="border-b border-border bg-muted/30"
        >
          <td colSpan={4} className="px-4 pb-4 pt-1">
            <ManualMedicationForm key={manual.version} medicine={manual} />
          </td>
        </tr>
      )}
    </>
  );
}

const manualFields = {
  name: "Medicine name",
  strength: "Strength",
  dosageForm: "Dosage form",
  quantity: "Quantity per dose",
  frequency: "How often you take it",
} satisfies Record<keyof ManualValues, string>;

const emptyValues: ManualValues = {
  name: "",
  strength: null,
  dosageForm: null,
  quantity: null,
  frequency: null,
};

export function ManualMedicationForm({
  medicine,
}: {
  medicine?: ManualMedication;
}) {
  const { save, pending, error } = useMedicationSave();
  const [values, setValues] = useState(medicine?.values ?? emptyValues);
  const [status, setStatus] = useState<UseStatus | "">(medicine?.status ?? "");
  const [choice, setChoice] = useState<CatalogDecision | null>(() =>
    medicine?.catalogId && medicine.catalogName
      ? {
          status: "confirmed",
          medicineId: medicine.catalogId,
          productName: medicine.catalogName,
          input: verificationInput(medicine.values),
        }
      : null,
  );
  const newId = useRef<string | null>(null);
  const [message, setMessage] = useState("");

  function updateValue(field: keyof ManualValues, value: string) {
    setValues({ ...values, [field]: value });
    newId.current = null;
    setMessage("");
  }

  const normalized: ManualValues = {
    name: values.name.trim(),
    strength: values.strength?.trim() || null,
    dosageForm: values.dosageForm?.trim() || null,
    quantity: values.quantity?.trim() || null,
    frequency: values.frequency?.trim() || null,
  };
  const input = verificationInput(normalized);
  const catalog =
    choice && sameCatalogInput(choice.input, input) ? choice : null;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!normalized.name || !status || pending) return;

    newId.current ??= crypto.randomUUID();
    const saved = await save({
      action: "manual_save",
      id: medicine?.id ?? newId.current,
      version: medicine?.version ?? null,
      values: normalized,
      status,
      catalog,
    });
    if (!saved) return;

    setMessage(medicine ? "Medicine updated." : "Medicine added.");
    if (!medicine) {
      newId.current = null;
      setValues(emptyValues);
      setStatus("");
      setChoice(null);
    }
  }

  return (
    <form onSubmit={submit} className="mt-3 grid gap-4">
      <fieldset disabled={pending} className="grid gap-4">
        <legend className="sr-only">
          {medicine ? "Edit medicine" : "Add a medicine"}
        </legend>
        <div className="grid gap-3 sm:grid-cols-2">
          {(Object.keys(manualFields) as (keyof ManualValues)[]).map(
            (field) => (
              <label key={field} className="grid gap-1.5 text-sm font-medium">
                {manualFields[field]}
                <input
                  value={values[field] ?? ""}
                  required={field === "name"}
                  maxLength={500}
                  onChange={(event) =>
                    updateValue(field, event.currentTarget.value)
                  }
                  className="w-full rounded-md border border-input bg-background px-3 py-2 font-normal focus-visible:outline-2 focus-visible:outline-teal-700"
                />
              </label>
            ),
          )}
          <label className="grid gap-1.5 text-sm font-medium">
            Are you taking it?
            <select
              value={status}
              required
              onChange={(event) => {
                newId.current = null;
                setStatus(event.currentTarget.value as UseStatus | "");
              }}
              className="rounded-md border border-input bg-background px-3 py-2 font-normal"
            >
              <option value="" disabled>
                Choose a status
              </option>
              {(Object.keys(statusLabels) as UseStatus[]).map((value) => (
                <option key={value} value={value}>
                  {statusLabels[value]}
                </option>
              ))}
            </select>
          </label>
        </div>
        <MedicineCandidates
          values={normalized}
          searchName={normalized.name || null}
          choice={catalog}
          onChoice={(decision) => {
            newId.current = null;
            setChoice(decision);
          }}
        />
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="submit"
            className="rounded-lg bg-teal-800 px-4 py-2.5 text-sm font-semibold text-white enabled:hover:bg-teal-900 disabled:opacity-60"
          >
            {pending ? "Saving…" : medicine ? "Save medicine" : "Add medicine"}
          </button>
          {message && (
            <p role="status" className="text-sm text-muted-foreground">
              {message}
            </p>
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

export function ConfirmMedicationList({
  snapshot,
  confirmedAt,
  takingCount,
  notSureCount,
  pendingCount,
}: Pick<
  MedicationList,
  "snapshot" | "confirmedAt" | "takingCount" | "notSureCount" | "pendingCount"
>) {
  const { save, pending, error } = useMedicationSave();
  return (
    <div className="grid justify-items-start gap-3 rounded-xl border border-input bg-card p-5">
      <h2 className="text-lg font-semibold">Confirm your current list</h2>
      <p className="text-sm text-muted-foreground">
        {takingCount === 0
          ? "You have no medicines marked as Taking."
          : `${takingCount} ${takingCount === 1 ? "medicine" : "medicines"} marked as Taking.`}
        {notSureCount > 0 ? ` ${notSureCount} marked as Not sure.` : ""}
        {pendingCount > 0
          ? ` Review the status of ${pendingCount} more before confirming.`
          : ""}
      </p>
      {confirmedAt ? (
        <p role="status" className="font-medium text-teal-800">
          Current list confirmed
        </p>
      ) : (
        <button
          type="button"
          disabled={pending || pendingCount > 0}
          onClick={() => void save({ action: "confirm", snapshot })}
          className="rounded-lg bg-teal-800 px-4 py-2.5 text-sm font-semibold text-white enabled:hover:bg-teal-900 disabled:opacity-50"
        >
          {pending ? "Confirming…" : "Confirm current list"}
        </button>
      )}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
