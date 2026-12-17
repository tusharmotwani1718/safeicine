import type { Metadata } from "next";
import Link from "next/link";
import { getPrescriptionSession } from "@/lib/prescriptions/batches";
import styles from "./home.module.css";

export const metadata: Metadata = {
  title: "Safeicine | Your medicines, made clearer",
  description:
    "Bring your prescriptions together, review medication risks, and follow a daily schedule in English and Hindi.",
};

const features = [
  {
    title: "Bring your prescriptions together",
    description:
      "Upload printed or handwritten prescriptions, review the extracted details, and find matching Indian medicines.",
    className: styles.prescriptions,
  },
  {
    title: "Spot medicine risks",
    description:
      "Find duplicate ingredients, known drug interactions, and supported daily-dose warnings across your current medicines.",
    className: styles.safety,
  },
  {
    title: "Know your daily routine",
    description:
      "Follow a clear daily medicine schedule in English and Hindi, with a Hindi voice read-out.",
    className: styles.schedule,
  },
];

export default async function Home() {
  const session = await getPrescriptionSession();
  const cta = session
    ? { label: "View Dashboard", href: "/dashboard" }
    : { label: "Get Started", href: "/sign-up" };

  return (
    <main
      className={`${styles.hero} relative isolate flex min-h-dvh flex-col overflow-hidden`}
    >
      <header className="relative z-10 mx-auto flex w-full max-w-7xl items-center justify-between gap-8 px-6 py-7 sm:px-10 lg:px-14">
        <Link
          href="/"
          className="font-serif text-3xl font-semibold tracking-[-0.055em]"
        >
          Safeicine<span className="text-emerald-600">.</span>
        </Link>
        <nav
          aria-label="Main navigation"
          className="flex items-center gap-5 text-sm font-medium sm:gap-8"
        >
          <a
            href="#features"
            className="hidden text-foreground/70 transition-colors hover:text-foreground sm:inline"
          >
            Features
          </a>
          <Link
            href={session ? "/dashboard" : "/sign-in"}
            className="rounded-full border border-foreground/15 bg-background/60 px-5 py-2.5 transition-colors hover:bg-background"
          >
            {session ? "Dashboard" : "Sign in"}
          </Link>
        </nav>
      </header>

      <section
        aria-labelledby="hero-heading"
        className="relative z-10 mx-auto flex w-full max-w-7xl flex-1 flex-col items-center justify-center px-6 pb-16 pt-12 text-center sm:px-12 sm:pt-20 lg:pt-12"
      >
        <h1
          id="hero-heading"
          className="max-w-5xl font-serif text-[clamp(3rem,6.2vw,6rem)] font-medium leading-[1.02] tracking-[-0.055em] text-balance"
        >
          Your medicines,
          <br className="hidden sm:block" /> all in one place.
        </h1>
        <p className="mt-6 max-w-[36rem] text-base leading-relaxed text-foreground/70 sm:text-lg">
          Make sense of prescriptions from different doctors, check your
          medicines for potential risks, and keep track of when to take them.
        </p>

        <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
          <Link
            href={cta.href}
            className="rounded-full bg-foreground px-7 py-3.5 text-sm font-semibold text-background shadow-sm transition-opacity hover:opacity-85 sm:px-8"
          >
            {cta.label}
          </Link>
          <a
            href="#features"
            className="rounded-full border border-foreground/10 bg-background/70 px-7 py-3.5 text-sm font-medium text-foreground backdrop-blur-sm transition-colors hover:bg-background"
          >
            Explore features
          </a>
        </div>

        <div
          id="features"
          aria-label="Safeicine features"
          className="mt-14 grid w-full max-w-5xl scroll-mt-8 gap-4 md:mt-16 md:grid-cols-3 md:items-end md:gap-3 md:px-6"
        >
          {features.map((feature) => (
            <article
              key={feature.title}
              className={`${styles.feature} ${feature.className} relative flex min-h-52 flex-col items-start justify-center rounded-[1.5rem] border p-7 text-left sm:min-h-56 lg:p-9`}
            >
              <h2 className="font-serif text-[1.65rem] font-medium leading-tight tracking-[-0.035em] text-balance lg:text-[1.85rem]">
                {feature.title}
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-foreground/70 sm:text-[0.925rem]">
                {feature.description}
              </p>
            </article>
          ))}
        </div>
      </section>
    </main>
  );
}
