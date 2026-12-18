"use client";

import { useState, type FormEvent } from "react";
import { Menu } from "@base-ui/react/menu";
import { LogOut } from "lucide-react";

import { isAccountDestination } from "@/features/auth/account-destination";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useTranslations } from "next-intl";
import { ForgotPasswordForm } from "./forgot-password-form";
import { FormErrorAlert } from "./form-feedback";
import { LoginForm } from "./login-form";
import { RegistrationFlow } from "./registration-flow";
import { ResetPasswordForm } from "./reset-password-form";
import { VerifyEmailForm } from "./verify-email-form";
import type { AuthUiCallbacks, FormError, LoginValues, SignedIn, SubmissionResult } from "../types/auth";

export async function submit<Values, Success>(intent: string, values: Values): Promise<SubmissionResult<Values, Success>> {
  try {
    const response = await fetch("/auth/callback", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...values, intent }),
      cache: "no-store",
      redirect: "error",
    });
    return await response.json();
  } catch {
    return { status: "error", formError: { code: "service_unavailable" } };
  }
}

type Portal = "artisan" | "buyer" | "operator";

async function signIn(values: LoginValues, portal?: Portal) {
  const result = await submit<LoginValues & { portal?: Portal }, SignedIn>("login", { ...values, portal });
  if (result.status === "success") {
    if (!isAccountDestination(result.result?.destination)) {
      return { status: "error", formError: { code: "service_unavailable" } } as const;
    }
    window.location.replace(result.result.destination);
  }
  return result;
}

const callbacks: AuthUiCallbacks = {
  onLogin: signIn,
  onRegister: (values) => submit("register", values),
  onVerifyEmail: (values) => submit("verify_email", values),
  onResendVerification: (values) => submit("resend", values),
  onForgotPassword: (values) => submit("forgot_password", values),
  onResetPassword: (values) => submit("reset_password", values),
};

export function LiveAuth({ screen, portal, showMailpit, passwordSignup }: {
  screen: "login" | "register" | "verify" | "forgot" | "reset";
  portal?: Portal;
  showMailpit?: boolean;
  passwordSignup?: boolean;
}) {
  switch (screen) {
    case "login": return <LoginForm portal={portal} passwordSignup={passwordSignup} onSubmit={(values) => signIn(values, portal)} />;
    case "register": return <RegistrationFlow {...callbacks} passwordSignup={passwordSignup} showMailpit={showMailpit} loginHref={portal ? `/login/${portal}` : "/login"} onRegister={portal === "artisan" || portal === "buyer"
      ? (values) => submit("register", { ...values, portal }) : callbacks.onRegister} />;
    case "verify": return <VerifyEmailForm showMailpit={showMailpit} onSubmit={callbacks.onVerifyEmail} onResend={callbacks.onResendVerification} />;
    case "forgot": return <ForgotPasswordForm showMailpit={showMailpit} onSubmit={callbacks.onForgotPassword} onReset={callbacks.onResetPassword} />;
    case "reset": return <ResetPasswordForm showMailpit={showMailpit} onSubmit={callbacks.onResetPassword} />;
  }
}

export function AccountForm({ needsProfile }: { needsProfile: boolean }) {
  const t = useTranslations("Account");
  const auth = useTranslations("Auth");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<FormError>();
  async function send(intent: "profile" | "logout", values: object) {
    setBusy(true);
    setError(undefined);
    const result = await submit<object, { destination: unknown }>(intent, values);
    if (result.status === "success") {
      if (intent === "logout") {
        window.location.replace("/login");
        return;
      }
      if (isAccountDestination(result.result?.destination)) {
        window.location.replace(result.result.destination);
        return;
      }
    }
    setError((result.status === "error" && result.formError) || { code: "service_unavailable" });
    setBusy(false);
  }

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!busy) void send("profile", { fullName: new FormData(event.currentTarget).get("fullName") });
  }

  return <div className="grid gap-5">
    {error && <FormErrorAlert error={error} />}
    {needsProfile && <form onSubmit={save} className="grid gap-3" aria-busy={busy}>
      <Label htmlFor="account-full-name">{auth("fullName")}</Label>
      <Input id="account-full-name" name="fullName" autoComplete="name" required disabled={busy} />
      <Button type="submit" loading={busy}>{t("save")}</Button>
    </form>}
    <Button variant="outline" disabled={busy} onClick={() => void send("logout", {})}>{t("logout")}</Button>
  </div>;
}

export function AccountLogoutItem() {
  const t = useTranslations("Account");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<FormError>();

  async function signOut() {
    if (busy) return;
    setBusy(true);
    setError(undefined);
    const result = await submit("logout", {});
    if (result.status === "success") {
      window.location.replace("/login");
      return;
    }
    setError(result.formError ?? { code: "service_unavailable" });
    setBusy(false);
  }

  return (
    <>
      <Menu.Item
        closeOnClick={false}
        aria-busy={busy}
        onClick={() => void signOut()}
        className="flex min-h-11 cursor-pointer items-center gap-2 rounded-md px-3 py-1.5 text-sm outline-none data-highlighted:bg-muted data-highlighted:outline-2 data-highlighted:-outline-offset-2 data-highlighted:outline-ring"
      >
        <LogOut aria-hidden="true" className="size-4 shrink-0" />
        {t("logout")}
      </Menu.Item>
      {error && <FormErrorAlert error={error} />}
    </>
  );
}
