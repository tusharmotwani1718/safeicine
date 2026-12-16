import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getMedicationList } from "@/lib/medications/store";
import { getDailySchedule } from "@/lib/medications/schedule";
import {
  formatUploadDate,
  getPrescriptionSession,
} from "@/lib/prescriptions/batches";
import {
  ConfirmMedicationList,
  ManualMedicationForm,
  MedicationStatus,
} from "./medication-controls";
import { SafetyCheck } from "./safety-check";
import { DailySchedule } from "./daily-schedule";

export const metadata: Metadata = { title: "Current medicines | Safeicine" };

function details(values: {
  strength: string | null;
  dosageForm: string | null;
  quantity: string | null;
  frequency: string | null;
}) {
  return [values.strength, values.dosageForm, values.quantity, values.frequency]
    .filter(Boolean)
    .join(" · ");
}

export default async function MedicationsPage() {
  const session = await getPrescriptionSession();
  if (!session) redirect("/sign-in");

  const list = await getMedicationList(session.supabase, session.userId).catch(
    () => null,
  );

  return (
    <main className="mx-auto grid max-w-3xl gap-6 px-6 py-10 sm:py-14">
      <header>
        <Link
          href="/dashboard"
          className="text-sm font-medium text-teal-800 underline underline-offset-4"
        >
          Back to prescriptions
        </Link>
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
          <a
            href="#medicine-schedule"
            className="mt-3 inline-block text-sm font-medium text-teal-800 underline underline-offset-4"
          >
            View daily schedule <span lang="hi">/ समय-सारणी देखें</span>
          </a>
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
            {!list.prescriptions.length && (
              <p className="text-sm text-muted-foreground">
                Extract medicines from your saved prescriptions to review them
                here.
              </p>
            )}
            {list.prescriptions.map((group) => (
              <section
                key={`${group.batchId}-${group.position}`}
                className="overflow-hidden rounded-xl border border-input"
              >
                <header className="flex flex-wrap items-center justify-between gap-2 bg-muted/60 px-4 py-3">
                  <div>
                    <h3 className="font-semibold">
                      {group.hospital ?? "Saved prescription"}
                    </h3>
                    <p className="text-sm text-muted-foreground">
                      {group.prescriptionDate ??
                        `Uploaded ${formatUploadDate(group.uploadedAt)}`}{" "}
                      · Photo {group.position}
                    </p>
                  </div>
                  <Link
                    href={`/dashboard/prescriptions/${group.batchId}`}
                    className="text-sm font-medium text-teal-800 underline underline-offset-4"
                  >
                    Review prescription
                  </Link>
                </header>
                <ul className="divide-y">
                  {group.medicines.map((medicine) => {
                    const catalog = medicine.verification.catalog;
                    const name =
                      (catalog?.status === "confirmed"
                        ? catalog.productName
                        : null) ??
                      medicine.values.name ??
                      medicine.rawName ??
                      `Medicine ${medicine.source.index + 1}`;
                    const written = details(medicine.values);
                    return (
                      <li key={medicine.source.index} className="p-4">
                        <p className="font-semibold">{name}</p>
                        {written && (
                          <p className="mt-1 text-sm text-muted-foreground">
                            Written details · {written}
                          </p>
                        )}
                        {catalog?.status !== "confirmed" && (
                          <p className="mt-1 text-sm text-muted-foreground">
                            Catalog match needs review
                          </p>
                        )}
                        <MedicationStatus medicine={medicine} name={name} />
                      </li>
                    );
                  })}
                </ul>
              </section>
            ))}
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
              <ul className="divide-y overflow-hidden rounded-xl border border-input">
                {list.manual.map((medicine) => {
                  const written = details(medicine.values);
                  return (
                    <li
                      key={medicine.id}
                      id={`medicine-${medicine.id}`}
                      className="scroll-mt-6 p-4"
                    >
                      <p className="font-semibold">
                        {medicine.catalogName ?? medicine.values.name}
                      </p>
                      {written && (
                        <p className="mt-1 text-sm text-muted-foreground">
                          {written}
                        </p>
                      )}
                      {!medicine.catalogId && (
                        <p className="mt-1 text-sm text-muted-foreground">
                          Catalog match needs review
                        </p>
                      )}
                      <MedicationStatus
                        medicine={medicine}
                        name={medicine.values.name}
                      />
                      <details className="mt-3">
                        <summary className="cursor-pointer text-sm font-medium text-teal-800">
                          Edit medicine
                        </summary>
                        <ManualMedicationForm
                          key={medicine.version}
                          medicine={medicine}
                        />
                      </details>
                    </li>
                  );
                })}
              </ul>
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
          <DailySchedule
            key={list.snapshot}
            schedule={getDailySchedule(list)}
            hasTakingMedicines={list.takingCount > 0}
            hasCoverageGaps={
              list.notSureCount > 0 || list.pendingPhotoCount > 0
            }
          />
        </>
      )}
    </main>
  );
}
