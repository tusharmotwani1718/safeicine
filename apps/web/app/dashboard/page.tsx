import type { Metadata } from "next";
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
    <main className="mx-auto max-w-3xl px-6 py-10 sm:py-14">
      <header className="mb-8 flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <div>
          <Link href="/" className="font-semibold tracking-tight text-teal-800">
            Safeicine
          </Link>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight">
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
            href="/dashboard/medications"
            className="rounded-lg bg-teal-800 px-4 py-2 font-medium text-white hover:bg-teal-900"
          >
            Current medicines
          </Link>
          <SignOutForm />
        </div>
      </header>

      <section
        aria-labelledby="upload-title"
        className="rounded-xl border border-input bg-card p-5 sm:p-6"
      >
        <h2 id="upload-title" className="text-lg font-semibold">
          Upload prescriptions
        </h2>
        <p className="mb-5 mt-1 text-sm text-muted-foreground">
          Add one or more photos. JPEG, PNG, or WebP, up to 6 MB each.
        </p>
        <UploadForm />
      </section>

      <section aria-labelledby="history-title" className="mt-8">
        <h2 id="history-title" className="mb-3 text-lg font-semibold">
          Saved uploads
        </h2>
        {error ? (
          <p role="alert" className="text-sm text-destructive">
            Could not load your saved uploads. Refresh the page to try again.
          </p>
        ) : (
          <>
            {data.length ? (
              <ul className="divide-y overflow-hidden rounded-xl border border-input">
                {data.slice(0, PAGE_SIZE).map((batch) => (
                  <li key={batch.id}>
                    <Link
                      href={`/dashboard/prescriptions/${batch.id}`}
                      className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 hover:bg-muted focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-teal-700"
                    >
                      <time dateTime={batch.created_at} className="font-medium">
                        {formatUploadDate(batch.created_at)}
                      </time>
                      <span className="text-sm text-muted-foreground">
                        {batch.photo_extensions.length}{" "}
                        {batch.photo_extensions.length === 1
                          ? "photo"
                          : "photos"}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted-foreground">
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
