import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { getMedicationList } from "@/lib/medications/store";
import {
  formatUploadDate,
  getPrescriptionSession,
} from "@/lib/prescriptions/batches";
import {
  ConfirmMedicationList,
  ManualMedicationForm,
  MedicationRow,
} from "./medication-controls";
import { SafetyCheck } from "./safety-check";

export const metadata: Metadata = { title: "Current medicines | Safeicine" };

function MedicineTable({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <div className="overflow-hidden rounded-xl border border-border bg-card">
      <table className="w-full table-fixed text-left text-sm">
        <caption className="sr-only">{label}</caption>
        <thead className="border-b border-border bg-muted/55 text-xs text-foreground/70">
          <tr>
            <th
              scope="col"
              className="w-[56%] px-3 py-3 font-medium sm:w-[37%] sm:px-4"
            >
              Medicine
            </th>
            <th
              scope="col"
              className="hidden w-[17%] px-3 py-3 font-medium sm:table-cell"
            >
              Per dose
            </th>
            <th
              scope="col"
              className="hidden w-[20%] px-3 py-3 font-medium sm:table-cell"
            >
              Frequency
            </th>
            <th
              scope="col"
              className="w-[44%] px-3 py-3 font-medium sm:w-[26%] sm:px-4"
            >
              Current status
            </th>
          </tr>
        </thead>
        {children}
      </table>
    </div>
  );
}

export default async function MedicationsPage() {
  const session = await getPrescriptionSession();
  if (!session) redirect("/sign-in");

  const list = await getMedicationList(session.supabase, session.userId).catch(
    () => null,
  );

  return (
    <main className="mx-auto grid max-w-7xl gap-6 px-6 py-10 sm:py-14">
      <header>
        <nav
          aria-label="Medicine navigation"
          className="flex flex-wrap gap-4 text-sm font-medium text-teal-800"
        >
          <Link href="/dashboard" className="underline underline-offset-4">
            Back to prescriptions
          </Link>
          <Link
            href="/dashboard/profile"
            className="underline underline-offset-4"
          >
            Patient profile
          </Link>
        </nav>
        <h1 className="mt-4 text-3xl font-semibold tracking-tight">
          Current medicines
        </h1>
        <p className="mt-2 text-muted-foreground">
          Which medicines are you currently taking?
        </p>
        <p lang="hi" className="mt-1 text-sm text-muted-foreground">
          आप अभी कौन-सी दवाएँ ले रहे हैं?
        </p>
        {list?.confirmedAt && list.takingCount > 0 && (
          <Link
            href="/dashboard/schedule"
            prefetch={false}
            className="mt-3 inline-block text-sm font-medium text-teal-800 underline underline-offset-4"
          >
            View daily schedule <span lang="hi">/ समय-सारणी देखें</span>
          </Link>
        )}
      </header>

      {!list ? (
        <p role="alert" className="text-sm text-destructive">
          Could not load your medication list. Refresh to try again.
        </p>
      ) : (
        <>
          {list.pendingPhotoCount > 0 && (
            <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-950">
              {list.pendingPhotoCount}{" "}
              {list.pendingPhotoCount === 1
                ? "saved photo has"
                : "saved photos have"}{" "}
              no extracted medicine details. Review your{" "}
              <Link href="/dashboard" className="font-semibold underline">
                saved prescriptions
              </Link>{" "}
              or add a medicine below.
            </p>
          )}

          <section aria-labelledby="prescribed-title" className="grid gap-3">
            <h2 id="prescribed-title" className="text-lg font-semibold">
              From prescriptions
            </h2>
            {list.prescriptions.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                Extract medicines from your saved prescriptions to review them
                here.
              </p>
            ) : (
              <MedicineTable label="Medicines from prescriptions">
                {list.prescriptions.map((group) => (
                  <tbody key={`${group.batchId}-${group.position}`}>
                    <tr className="border-b border-border bg-muted/30">
                      <th
                        scope="rowgroup"
                        colSpan={4}
                        className="px-3 py-2.5 text-left sm:px-4"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
                          <div className="min-w-0">
                            <p className="font-semibold break-words">
                              {group.hospital ?? "Saved prescription"}
                            </p>
                            <p className="mt-0.5 text-xs font-normal text-foreground/65">
                              {group.prescriptionDate ??
                                `Uploaded ${formatUploadDate(group.uploadedAt)}`}{" "}
                              · Photo {group.position}
                            </p>
                          </div>
                          <Link
                            href={`/dashboard/prescriptions/${group.batchId}`}
                            className="shrink-0 text-xs font-medium text-teal-800 underline underline-offset-4"
                          >
                            Review prescription
                          </Link>
                        </div>
                      </th>
                    </tr>
                    {group.medicines.map((medicine) => (
                      <MedicationRow
                        key={medicine.source.index}
                        medicine={medicine}
                      />
                    ))}
                  </tbody>
                ))}
              </MedicineTable>
            )}
          </section>

          <section aria-labelledby="manual-title" className="grid gap-3">
            <h2 id="manual-title" className="text-lg font-semibold">
              Other medicines
            </h2>
            <details className="rounded-xl border border-input p-4">
              <summary className="cursor-pointer font-semibold text-teal-800">
                Add a medicine
              </summary>
              <p className="mt-2 text-sm text-muted-foreground">
                Include over-the-counter medicines and anything missing from
                your uploads.
              </p>
              <ManualMedicationForm />
            </details>
            {list.manual.length > 0 && (
              <MedicineTable label="Other medicines">
                <tbody>
                  {list.manual.map((medicine) => (
                    <MedicationRow key={medicine.id} medicine={medicine} />
                  ))}
                </tbody>
              </MedicineTable>
            )}
          </section>
          <ConfirmMedicationList
            snapshot={list.snapshot}
            confirmedAt={list.confirmedAt}
            takingCount={list.takingCount}
            notSureCount={list.notSureCount}
            pendingCount={list.pendingCount}
          />
          <SafetyCheck
            key={list.snapshot}
            snapshot={list.snapshot}
            confirmed={Boolean(list.confirmedAt)}
            takingCount={list.takingCount}
          />
          {list.confirmedAt && list.takingCount > 0 && (
            <div className="flex justify-end">
              <Link
                href="/dashboard/schedule"
                prefetch={false}
                className="rounded-lg bg-primary px-5 py-3 text-sm font-semibold text-primary-foreground hover:opacity-85"
              >
                View daily schedule <span lang="hi">/ समय-सारणी देखें</span>
              </Link>
            </div>
          )}
        </>
      )}
    </main>
  );
}
