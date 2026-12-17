"use client";

import { useActionState } from "react";
import { authenticate, type AuthMode } from "@/app/auth-actions";

const inputClassName =
  "w-full rounded-xl border border-border bg-background px-4 py-3.5 text-base placeholder:text-foreground/40 transition-colors focus-visible:border-ring focus-visible:outline-2 focus-visible:outline-ring/60";

export function AuthForm({ mode }: { mode: AuthMode }) {
  const [state, action, pending] = useActionState(
    authenticate.bind(null, mode),
    {},
  );
  const creatingAccount = mode === "sign-up";

  return (
    <form action={action} className="grid gap-5" aria-busy={pending}>
      <div className="grid gap-2">
        <label htmlFor="email" className="text-sm font-medium">
          Email address
        </label>
        <input
          id="email"
          name="email"
          type="email"
          autoComplete="email"
          autoCapitalize="none"
          placeholder="you@example.com"
          required
          className={inputClassName}
        />
      </div>
      <div className="grid gap-2">
        <label htmlFor="password" className="text-sm font-medium">
          Password
        </label>
        <input
          id="password"
          name="password"
          type="password"
          autoComplete={creatingAccount ? "new-password" : "current-password"}
          placeholder={
            creatingAccount ? "Create a password" : "Enter your password"
          }
          minLength={creatingAccount ? 6 : undefined}
          aria-describedby={creatingAccount ? "password-hint" : undefined}
          required
          className={inputClassName}
        />
        {creatingAccount && (
          <p id="password-hint" className="text-sm text-muted-foreground">
            At least 6 characters.
          </p>
        )}
      </div>
      {state.error && (
        <p role="alert" className="rounded-lg bg-muted p-3 text-sm">
          {state.error}
        </p>
      )}
      <button
        type="submit"
        disabled={pending}
        className="mt-2 rounded-xl bg-primary px-4 py-3.5 font-semibold text-primary-foreground transition-opacity enabled:hover:opacity-85 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-60"
      >
        {pending
          ? creatingAccount
            ? "Creating account…"
            : "Signing in…"
          : creatingAccount
            ? "Create account"
            : "Sign in"}
      </button>
    </form>
  );
}
