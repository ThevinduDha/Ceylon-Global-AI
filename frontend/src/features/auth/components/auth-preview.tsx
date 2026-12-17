"use client";

import { useTranslations } from "next-intl";
import { FlaskConical } from "lucide-react";
import { useMemo, useState } from "react";

import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import { AuthShell } from "./auth-shell";
import { ForgotPasswordForm } from "./forgot-password-form";
import { LoginForm } from "./login-form";
import { RegistrationFlow } from "./registration-flow";
import { ResetPasswordForm } from "./reset-password-form";
import { VerifyEmailForm } from "./verify-email-form";
import {
  createAuthPreviewCallbacks,
  previewScenarios,
  type AuthPreviewScenario,
} from "@/features/auth/mocks/auth-preview-callbacks";

type AuthPreviewScreen =
  | "login"
  | "register"
  | "verify"
  | "forgot"
  | "reset";

const screens = ["login", "register", "verify", "forgot", "reset"] as const;

export function AuthPreview() {
  const t = useTranslations("Preview");
  const auth = useTranslations("Auth");
  const nav = useTranslations("Navigation");
  const [screen, setScreen] = useState<AuthPreviewScreen>("login");
  const [scenario, setScenario] = useState<AuthPreviewScenario>("success");
  const callbacks = useMemo(
    () => createAuthPreviewCallbacks(scenario),
    [scenario],
  );
  const title = screen === "login" ? t("welcome") : screen === "register" ? t("create") : auth(`${screen}.title`);
  const description = auth(`${screen}.description`);
  const eyebrow = auth(`${screen}.eyebrow`);
  const formKey = `${screen}-${scenario}`;

  const previewControls = (
    <aside
      aria-label={t("controls")}
      className="mb-5 rounded-xl border border-warning/30 bg-warning-soft p-4"
    >
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <Badge variant="outline" className="border-warning/40 text-warning">
          <FlaskConical aria-hidden="true" />
          {t("badge")}
        </Badge>
        <p className="text-xs text-muted-foreground">
          {t("notice")}
        </p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="grid gap-1.5">
          <Label htmlFor="preview-screen">{t("screen")}</Label>
          <select
            id="preview-screen"
            value={screen}
            onChange={(event) => setScreen(event.target.value as AuthPreviewScreen)}
            className="h-11 w-full rounded-lg border border-input bg-card px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            {screens.map((value) => (
              <option key={value} value={value}>
                {value === "login" ? nav("login") : value === "register" ? auth("register.title") : t(value)}
              </option>
            ))}
          </select>
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="preview-scenario">{t("response")}</Label>
          <select
            id="preview-scenario"
            value={scenario}
            onChange={(event) =>
              setScenario(event.target.value as AuthPreviewScenario)
            }
            className="h-11 w-full rounded-lg border border-input bg-card px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            {previewScenarios.map((value) => (
              <option key={value} value={value}>
                {t(value)}
              </option>
            ))}
          </select>
        </div>
      </div>
    </aside>
  );

  return (
    <AuthShell title={title} description={description} eyebrow={eyebrow} previewControls={previewControls}>
      <div key={formKey}>
        {screen === "login" && <LoginForm onSubmit={callbacks.onLogin} />}
        {screen === "register" && (
          <RegistrationFlow
            onRegister={callbacks.onRegister}
            onVerifyEmail={callbacks.onVerifyEmail}
            onResendVerification={callbacks.onResendVerification}
          />
        )}
        {screen === "verify" && (
          <VerifyEmailForm
            onSubmit={callbacks.onVerifyEmail}
            onResend={callbacks.onResendVerification}
          />
        )}
        {screen === "forgot" && (
          <ForgotPasswordForm onSubmit={callbacks.onForgotPassword} onReset={callbacks.onResetPassword} />
        )}
        {screen === "reset" && (
          <ResetPasswordForm onSubmit={callbacks.onResetPassword} />
        )}
      </div>
    </AuthShell>
  );
}
