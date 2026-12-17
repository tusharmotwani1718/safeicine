import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { emptyProfile } from "@/lib/profile/schema";
import { getPatientProfile } from "@/lib/profile/store";
import { getPrescriptionSession } from "@/lib/prescriptions/batches";
import { ProfileForm } from "./profile-form";

export const metadata: Metadata = { title: "Patient profile | Safeicine" };

export default async function ProfilePage() {
  const session = await getPrescriptionSession();
  if (!session) redirect("/sign-in");

  const profile = await getPatientProfile(
    session.supabase,
    session.userId,
  ).catch(() => null);

  return (
    <main className="mx-auto grid max-w-7xl gap-6 px-6 py-10 sm:py-14">
      <header>
        <nav
          aria-label="Profile navigation"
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
        <h1 className="mt-4 text-3xl font-semibold tracking-tight sm:text-4xl">
          Patient profile
        </h1>
        <p className="mt-2 max-w-2xl text-foreground/70">
          Record your health information to support personalised medication
          checks. All fields are optional. Choose Not sure if you are uncertain
          about an answer.
        </p>
      </header>
      {!profile || profile.error ? (
        <p
          role="alert"
          className="rounded-xl border border-border bg-card p-5 text-sm text-destructive"
        >
          Could not load your profile. Refresh to try again.
        </p>
      ) : (
        <ProfileForm
          initial={
            profile.data ?? { ...emptyProfile, version: null, updated_at: null }
          }
        />
      )}
    </main>
  );
}
