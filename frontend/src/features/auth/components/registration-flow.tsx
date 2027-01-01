"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";

import type { AuthUiCallbacks } from "@/features/auth/types/auth";
import { RESEND_SECONDS } from "@/features/auth/schemas/auth-schemas";
import { InformationPanel } from "./form-feedback";
import { RegistrationForm } from "./registration-form";
import { VerifyEmailForm } from "./verify-email-form";

export type RegistrationFlowProps = Pick<
  AuthUiCallbacks,
  "onRegister" | "onVerifyEmail" | "onResendVerification"
> & { loginHref?: string; showMailpit?: boolean; passwordSignup?: boolean };

export function RegistrationFlow({
  onRegister,
  onVerifyEmail,
  onResendVerification,
  loginHref,
  showMailpit,
  passwordSignup,
}: RegistrationFlowProps) {
  const t = useTranslations("Auth");
  const [pendingEmail, setPendingEmail] = useState<string>();

  if (pendingEmail && !passwordSignup) {
    return (
      <div id="verify-email" className="grid gap-5">
        <h2 className="text-xl font-semibold tracking-tight">{t("verify.title")}</h2>
        <InformationPanel focusOnMount>
          {t("verificationPending")}
        </InformationPanel>
        <VerifyEmailForm
          showMailpit={showMailpit}
          initialEmail={pendingEmail}
          initialResendCooldownSeconds={RESEND_SECONDS}
          onSubmit={onVerifyEmail}
          onResend={onResendVerification}
        />
      </div>
    );
  }

  return (
    <RegistrationForm
      loginHref={loginHref}
      passwordSignup={passwordSignup}
      onSubmit={onRegister}
      onVerificationPending={setPendingEmail}
    />
  );
}
