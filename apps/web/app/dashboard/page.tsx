import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import {
  formatUploadDate,
  getPrescriptionSession,
  listBatches,
} from "@/lib/prescriptions/batches";
import { SignOutForm } from "./sign-out-form";
import { UploadForm } from "./upload-form";

export const metadata: Metadata = { title: "Prescriptions | Safeicine" };

const PAGE_SIZE = 15;

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string | string[] }>;
}) {
  const session = await getPrescriptionSession();
  if (!session) redirect("/sign-in");

  const { page: pageParam } = await searchParams;
  const page =
    typeof pageParam === "string" && /^[1-9][0-9]{0,5}$/.test(pageParam)
      ? Number(pageParam)
      : 1;
  const { data, error } = await listBatches(
    session.supabase,
    session.userId,
    (page - 1) * PAGE_SIZE,
    PAGE_SIZE,
  );

  return (
    <main className="mx-auto max-w-7xl px-5 py-8 sm:px-8 sm:py-12 lg:px-12">
      <header className="mb-8 flex flex-wrap items-start justify-between gap-x-4 gap-y-5">
        <div>
          <Link
            href="/"
            className="font-serif text-2xl font-semibold tracking-[-0.055em]"
          >
            Safeicine<span className="text-emerald-600">.</span>
          </Link>
          <h1 className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">
            Prescriptions
          </h1>
          {session.email && (
            <p className="mt-1 text-sm text-muted-foreground">
              {session.email}
            </p>
          )}
        </div>
        <div className="flex flex-wrap items-start gap-3">
          <Link
            href="/dashboard/profile"
            className="rounded-lg border border-border bg-card px-4 py-2 font-medium hover:bg-muted"
          >
            Patient profile
          </Link>
          <Link
            href="/dashboard/medications"
            className="rounded-lg bg-primary px-4 py-2 font-semibold text-primary-foreground transition-opacity hover:opacity-85"
          >
            Current medicines
          </Link>
          <SignOutForm />
        </div>
      </header>

      <section
        aria-labelledby="upload-title"
        className="grid gap-5 rounded-2xl border border-border bg-primary/7 p-5 sm:p-6 lg:grid-cols-[minmax(0,1fr)_24rem] lg:items-center"
      >
        <div>
          <h2 id="upload-title" className="text-xl font-semibold">
            Upload prescriptions
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-foreground/65">
            Add one or more photos. JPEG, PNG, or WebP, up to 6 MB each.
          </p>
        </div>
        <UploadForm />
      </section>

      <section aria-labelledby="history-title" className="mt-10">
        <h2
          id="history-title"
          className="mb-5 text-xl font-semibold tracking-tight"
        >
          Saved uploads
        </h2>
        {error ? (
          <p role="alert" className="text-sm text-destructive">
            Could not load your saved uploads. Refresh the page to try again.
          </p>
        ) : (
          <>
            {data.length ? (
              <ul className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
                {data.slice(0, PAGE_SIZE).map((batch) => (
                  <li key={batch.id}>
                    <Link
                      href={`/dashboard/prescriptions/${batch.id}`}
                      className="group block h-full rounded-2xl border border-border bg-card p-2.5 shadow-xs transition-shadow hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                    >
                      <div className="relative aspect-[16/10] overflow-hidden rounded-xl border border-border/60 bg-muted">
                        <Image
                          src={`/api/prescriptions/${batch.id}/photos/1`}
                          alt="First prescription photo"
                          fill
                          unoptimized
                          className="object-cover object-top"
                        />
                        <span className="absolute bottom-3 right-3 rounded-full bg-card/95 px-3 py-1.5 text-xs font-medium text-card-foreground shadow-xs">
                          {batch.photo_extensions.length}{" "}
                          {batch.photo_extensions.length === 1
                            ? "photo"
                            : "photos"}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-3 px-3 py-4">
                        <div className="min-w-0">
                          <p className="text-sm text-foreground/60">Uploaded</p>
                          <time
                            dateTime={batch.created_at}
                            className="mt-1 block text-base font-semibold leading-snug tracking-tight"
                          >
                            {formatUploadDate(batch.created_at)}
                          </time>
                        </div>
                        <span className="shrink-0 rounded-full bg-primary/18 px-3 py-2 text-xs font-medium text-foreground transition-colors group-hover:bg-primary/40">
                          View <span aria-hidden="true">↗</span>
                        </span>
                      </div>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="rounded-2xl border border-dashed border-border bg-card px-6 py-12 text-center text-sm text-muted-foreground">
                {page === 1
                  ? "Your saved uploads will appear here."
                  : "No uploads on this page."}
              </p>
            )}

            {(page > 1 || data.length > PAGE_SIZE) && (
              <nav
                aria-label="Saved uploads pages"
                className="mt-4 flex justify-between text-sm font-medium text-teal-800"
              >
                {page > 1 && (
                  <Link
                    href={`/dashboard?page=${page - 1}`}
                    className="underline underline-offset-4"
                  >
                    Newer uploads
                  </Link>
                )}
                {data.length > PAGE_SIZE && (
                  <Link
                    href={`/dashboard?page=${page + 1}`}
                    className="ml-auto underline underline-offset-4"
                  >
                    Older uploads
                  </Link>
                )}
              </nav>
            )}
          </>
        )}
      </section>
    </main>
  );
}
