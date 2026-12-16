import type { Metadata } from "next";
import { AuthScreen } from "../auth-screen";

export const metadata: Metadata = { title: "Sign in | Safeicine" };

export default function SignInPage() {
  return <AuthScreen mode="sign-in" />;
}
