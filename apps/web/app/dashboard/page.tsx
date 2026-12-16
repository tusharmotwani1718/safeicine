import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { SignOutForm } from "./sign-out-form";

export const metadata: Metadata = { title: "Dashboard | Safeicine" };

export default async function DashboardPage() {
  const supabase = await createSupabaseServerClient();
  if (!supabase) redirect("/sign-in");

  const { data } = await supabase.auth.getClaims();
  if (!data?.claims.sub) redirect("/sign-in");

  return (
    <main className="mx-auto max-w-3xl px-6 py-16">
      <h1 className="text-3xl font-semibold tracking-tight">Safeicine</h1>
      {data.claims.email && (
        <p className="mt-3 text-muted-foreground">
          Signed in as {data.claims.email}
        </p>
      )}
      <SignOutForm />
    </main>
  );
}
