import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import type { AuthMode } from "@/app/auth-actions";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { AuthForm } from "./auth-form";
import styles from "./auth.module.css";

export async function AuthScreen({ mode }: { mode: AuthMode }) {
  const supabase = await createSupabaseServerClient();
  if (supabase) {
    const { data } = await supabase.auth.getClaims();
    if (data?.claims.sub) redirect("/dashboard");
  }

  const creatingAccount = mode === "sign-up";

  return (
    <main
      className={`${styles.shell} grid min-h-dvh place-items-center px-4 py-6 sm:px-8 sm:py-10 lg:px-12`}
    >
      <div className="grid w-full max-w-[76rem] overflow-hidden rounded-[1.75rem] border border-background/75 bg-card shadow-xl lg:min-h-[min(46rem,calc(100dvh-5rem))] lg:grid-cols-2">
        <aside
          className={`${styles.illustrationPanel} relative flex flex-col px-7 py-7 sm:px-10 lg:px-12 lg:py-11`}
        >
          <Link
            href="/"
            className="relative z-10 inline-block w-fit font-serif text-3xl font-semibold tracking-[-0.055em]"
          >
            Safeicine<span className="text-emerald-600">.</span>
          </Link>
          <div className="relative z-10 mt-10 hidden lg:block">
            <p className="max-w-md text-[2.65rem] font-semibold leading-[1.12] tracking-[-0.045em] text-balance xl:text-5xl">
              A clearer picture of your medicines.
            </p>
            <p className="mt-4 max-w-sm text-base leading-relaxed text-foreground/70">
              Keep your prescriptions, medicine checks, and daily routine
              together.
            </p>
          </div>
          <div className="relative z-10 mt-auto hidden justify-center pt-5 lg:flex">
            <Image
              src="/assets/vectors/auth-page.svg"
              alt=""
              width={500}
              height={500}
              unoptimized
              className="h-auto w-full max-w-[26rem]"
            />
          </div>
        </aside>

        <section
          className="flex flex-col items-center justify-center px-7 py-10 sm:px-12 lg:px-16 lg:py-14"
          aria-labelledby="auth-heading"
        >
          <div className="w-full max-w-[25rem]">
            <h1
              id="auth-heading"
              className="text-3xl font-semibold leading-tight tracking-[-0.035em] sm:text-[2.25rem]"
            >
              {creatingAccount ? "Create your account" : "Welcome back"}
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-foreground/65">
              {creatingAccount
                ? "Get started with your personal medicine record."
                : "Sign in to view your prescriptions and medicine schedule."}
            </p>
            <div className="mt-8">
              {supabase ? (
                <AuthForm mode={mode} />
              ) : (
                <p
                  role="status"
                  className="rounded-lg bg-muted p-4 text-sm text-muted-foreground"
                >
                  Sign-in is unavailable until Supabase is configured.
                </p>
              )}
            </div>
            <p className="mt-7 text-center text-sm text-foreground/65">
              {creatingAccount
                ? "Already have an account?"
                : "New to Safeicine?"}{" "}
              <Link
                href={creatingAccount ? "/sign-in" : "/sign-up"}
                className="font-semibold text-foreground underline-offset-4 hover:underline"
              >
                {creatingAccount ? "Sign in" : "Create an account"}
              </Link>
            </p>
          </div>
        </section>
      </div>
    </main>
  );
}
