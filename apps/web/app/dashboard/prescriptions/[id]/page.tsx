import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import {
  formatUploadDate,
  getBatch,
  getPrescriptionSession,
} from "@/lib/prescriptions/batches";
import { isUuid } from "@/lib/prescriptions/photos";
import { listExtractions } from "@/lib/prescriptions/extractions";
import { ExtractionPanel } from "./extraction-panel";

export const metadata: Metadata = {
  title: "Saved prescription photos | Safeicine",
};

export default async function SavedPrescriptionPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const session = await getPrescriptionSession();
  if (!session) redirect("/sign-in");
  if (!isUuid(id)) notFound();

  const { data: batch, error } = await getBatch(
    session.supabase,
    session.userId,
    id,
  );
  if (!error && !batch) notFound();

  const extractions = batch
    ? await listExtractions(session.supabase, session.userId, id)
    : null;

  return (
    <main className="mx-auto max-w-7xl px-6 py-10 sm:py-14">
      <nav
        aria-label="Prescription navigation"
        className="flex flex-wrap gap-4 text-sm font-medium text-teal-800"
      >
        <Link href="/dashboard" className="underline underline-offset-4">
          Back to prescriptions
        </Link>
        <Link
          href="/dashboard/medications"
          className="underline underline-offset-4"
        >
          Current medicines
        </Link>
      </nav>
      <h1 className="mt-5 text-3xl font-semibold tracking-tight">
        Saved photos
      </h1>
      {error || !batch ? (
        <p role="alert" className="mt-4 text-sm text-destructive">
          Could not load this upload. Refresh the page to try again.
        </p>
      ) : (
        <>
          <time
            dateTime={batch.created_at}
            className="mt-2 block text-sm text-muted-foreground"
          >
            {formatUploadDate(batch.created_at)}
          </time>
          <div className="mt-6 grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,3fr)]">
            <ol className="grid gap-4 sm:grid-cols-2 lg:sticky lg:top-6 lg:max-h-[calc(100dvh-3rem)] lg:grid-cols-1 lg:overflow-y-auto">
              {batch.photo_extensions.map((_, index) => {
                const position = index + 1;
                const imageUrl = `/api/prescriptions/${id}/photos/${position}`;

                return (
                  <li key={position}>
                    <a
                      href={imageUrl}
                      className="block overflow-hidden rounded-xl border border-input focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
                    >
                      <div className="relative aspect-[4/3] bg-muted">
                        <Image
                          src={imageUrl}
                          alt={`Prescription photo ${position}`}
                          fill
                          unoptimized
                          className="object-contain"
                        />
                      </div>
                      <span className="block px-4 py-3 text-sm font-medium text-teal-800">
                        Open photo {position}
                      </span>
                    </a>
                  </li>
                );
              })}
            </ol>
            <div className="min-w-0">
              {extractions?.data ? (
                <ExtractionPanel
                  batchId={id}
                  photoCount={batch.photo_extensions.length}
                  initial={extractions.data}
                />
              ) : (
                <p role="alert" className="mt-6 text-sm text-destructive">
                  Could not load prescription details. Refresh the page to try
                  again.
                </p>
              )}
            </div>
          </div>
        </>
      )}
    </main>
  );
}
