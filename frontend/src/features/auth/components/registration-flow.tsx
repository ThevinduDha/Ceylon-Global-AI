"use client";

import { useState } from "react";

import type { AuthUiCallbacks } from "@/features/auth/types/auth";
import { InformationPanel } from "./form-feedback";
import { RegistrationForm } from "./registration-form";
import { VerifyEmailForm } from "./verify-email-form";

export type RegistrationFlowProps = Pick<
  AuthUiCallbacks,
  "onRegister" | "onVerifyEmail" | "onResendVerification"
>;

export function RegistrationFlow({
  onRegister,
  onVerifyEmail,
  onResendVerification,
}: RegistrationFlowProps) {
  const [pendingEmail, setPendingEmail] = useState<string>();

  if (pendingEmail) {
    return (
      <div id="verify-email" className="grid gap-5">
        <InformationPanel>
          If this email can be registered, we’ll send a verification code.
        </InformationPanel>
        <VerifyEmailForm
          initialEmail={pendingEmail}
          initialResendCooldownSeconds={30}
          onSubmit={onVerifyEmail}
          onResend={onResendVerification}
        />
      </div>
    );
  }

  return (
    <RegistrationForm
      onSubmit={onRegister}
      onVerificationPending={setPendingEmail}
    />
  );
}
