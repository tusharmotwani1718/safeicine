import Link from "next/link";
import { redirect } from "next/navigation";
import type { AuthMode } from "@/app/auth-actions";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { AuthForm } from "./auth-form";

export async function AuthScreen({ mode }: { mode: AuthMode }) {
  const supabase = await createSupabaseServerClient();
  if (supabase) {
    const { data } = await supabase.auth.getClaims();
    if (data?.claims.sub) redirect("/dashboard");
  }

  const creatingAccount = mode === "sign-up";

  return (
    <main className="grid min-h-dvh place-items-center bg-teal-50/60 px-5 py-12">
      <div className="w-full max-w-sm">
        <Link
          href="/"
          className="mb-4 inline-block text-lg font-bold tracking-tight text-teal-900"
        >
          Safeicine
        </Link>
        <section className="rounded-2xl border border-teal-900/10 bg-card p-6 sm:p-8">
          <h1 className="mb-6 text-2xl font-semibold tracking-tight">
            {creatingAccount ? "Create your account" : "Sign in"}
          </h1>
          {supabase ? (
            <AuthForm mode={mode} />
          ) : (
            <p role="status" className="text-sm text-muted-foreground">
              Sign-in is unavailable until Supabase is configured.
            </p>
          )}
          <p className="mt-6 text-sm text-muted-foreground">
            {creatingAccount ? "Already have an account?" : "New to Safeicine?"}{" "}
            <Link
              href={creatingAccount ? "/sign-in" : "/sign-up"}
              className="font-semibold text-teal-800 underline underline-offset-4"
            >
              {creatingAccount ? "Sign in" : "Create an account"}
            </Link>
          </p>
        </section>
      </div>
    </main>
  );
}
