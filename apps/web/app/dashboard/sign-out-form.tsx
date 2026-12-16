"use client";

import { useActionState } from "react";
import { signOut } from "@/app/auth-actions";

export function SignOutForm() {
  const [state, action, pending] = useActionState(signOut, {});

  return (
    <form action={action} className="mt-6 grid justify-items-start gap-3">
      <button
        type="submit"
        disabled={pending}
        className="rounded-lg border border-input bg-background px-4 py-2 font-medium hover:bg-muted disabled:opacity-60"
      >
        {pending ? "Signing out…" : "Sign out"}
      </button>
      {state.error && (
        <p role="alert" className="text-sm">
          {state.error}
        </p>
      )}
    </form>
  );
}
