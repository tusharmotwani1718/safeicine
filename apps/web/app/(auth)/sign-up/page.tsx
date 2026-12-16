import type { Metadata } from "next";
import { AuthScreen } from "../auth-screen";

export const metadata: Metadata = { title: "Create an account | Safeicine" };

export default function SignUpPage() {
  return <AuthScreen mode="sign-up" />;
}
