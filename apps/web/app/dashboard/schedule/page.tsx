import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getDailySchedule } from "@/lib/medications/schedule";
import { getMedicationList } from "@/lib/medications/store";
import { getPrescriptionSession } from "@/lib/prescriptions/batches";
import { DailySchedule } from "./daily-schedule";

export const metadata: Metadata = {
  title: "Daily medicine schedule | Safeicine",
};

export default async function SchedulePage() {
  const session = await getPrescriptionSession();
  if (!session) redirect("/sign-in");

  const list = await getMedicationList(session.supabase, session.userId).catch(
    () => null,
  );

  return (
    <main className="mx-auto grid max-w-7xl gap-6 px-6 py-10 sm:py-14">
      <header>
        <Link
          href="/dashboard/medications"
          className="text-sm font-medium text-teal-800 underline underline-offset-4"
        >
          Back to current medicines{" "}
          <span lang="hi">/ दवाओं की सूची पर वापस जाएँ</span>
        </Link>
        <h1 className="mt-4 text-3xl font-semibold tracking-tight sm:text-4xl">
          Daily medicine schedule
        </h1>
        <p lang="hi" className="mt-1 text-lg text-foreground/75">
          दवा लेने की रोज़ की समय-सारणी
        </p>
      </header>
      {list ? (
        <DailySchedule
          key={list.snapshot}
          schedule={getDailySchedule(list)}
          takingCount={list.takingCount}
          hasCoverageGaps={list.notSureCount > 0 || list.pendingPhotoCount > 0}
        />
      ) : (
        <p
          role="alert"
          className="rounded-xl border border-border p-5 text-sm text-destructive"
        >
          Could not load your medicine schedule. Refresh to try again.
          <span lang="hi"> / समय-सारणी लोड नहीं हो सकी। फिर कोशिश करें।</span>
        </p>
      )}
    </main>
  );
}
