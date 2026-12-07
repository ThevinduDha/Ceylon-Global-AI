import { AuthShell } from "@/features/auth/components/auth-shell";
import { LiveAuth } from "@/features/auth/components/live-auth";
import { authMessages as copy } from "@/features/auth/messages";

export default function Page() {
  return <AuthShell {...copy.register}><LiveAuth screen="register" /></AuthShell>;
}
