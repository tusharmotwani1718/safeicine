"use server";

import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export type AuthMode = "sign-in" | "sign-up";
export type AuthState = { error?: string };

export async function authenticate(
  mode: AuthMode,
  _previousState: AuthState,
  formData: FormData,
): Promise<AuthState> {
  const email = formData.get("email");
  const password = formData.get("password");

  if (
    typeof email !== "string" ||
    !/^[^\s@]+@[^\s@]+$/.test(email.trim()) ||
    typeof password !== "string" ||
    password.length === 0
  ) {
    return { error: "Enter a valid email address and password." };
  }

  if (mode === "sign-up" && password.length < 6) {
    return { error: "Use at least 6 characters for your password." };
  }

  const supabase = await createSupabaseServerClient({ writeCookies: true });
  if (!supabase)
    return {
      error: "Sign-in is unavailable. Supabase needs to be configured.",
    };

  const credentials = { email: email.trim(), password };
  const { data, error } =
    mode === "sign-up"
      ? await supabase.auth.signUp(credentials)
      : await supabase.auth.signInWithPassword(credentials);

  if (error?.status === 429) {
    return { error: "Too many attempts. Wait a moment and try again." };
  }

  if (error?.code === "weak_password") {
    return { error: error.message };
  }

  if (error || !data.session) {
    if (error?.code === "invalid_credentials") {
      return { error: "Check your email and password and try again." };
    }

    if (mode === "sign-up" && !error) {
      return {
        error:
          "Check your inbox for a confirmation email, then return to sign in.",
      };
    }

    return {
      error:
        mode === "sign-up"
          ? "Could not create an account. Try again, or sign in if you already have one."
          : "Could not sign in. Please try again.",
    };
  }

  redirect("/dashboard");
}

export async function signOut(): Promise<AuthState> {
  const supabase = await createSupabaseServerClient({ writeCookies: true });
  if (supabase) {
    const { error } = await supabase.auth.signOut({ scope: "local" });
    if (error) return { error: "Could not sign out. Please try again." };
  }

  redirect("/sign-in");
}
