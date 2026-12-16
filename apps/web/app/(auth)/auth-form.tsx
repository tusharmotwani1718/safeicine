"use client";

import { useActionState } from "react";
import { authenticate, type AuthMode } from "@/app/auth-actions";

const inputClassName =
  "w-full rounded-lg border border-input bg-background px-3 py-2.5 text-base focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700";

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
        className="rounded-lg bg-teal-800 px-4 py-2.5 font-medium text-white hover:bg-teal-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-800 disabled:opacity-60"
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
