"use client";

import { useTranslations } from "next-intl";
import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";

import { Button } from "@/components/ui/button";
import {
  forgotPasswordSchema,
  RESEND_SECONDS,
  verifyEmailSchema,
} from "@/features/auth/schemas/auth-schemas";
import type {
  ForgotPasswordValues,
  FormError,
  EmailVerified,
  Submit,
  VerificationPending,
  VerifyEmailValues,
} from "@/features/auth/types/auth";
import { AuthFormFooter, TextField } from "./form-controls";
import {
  FormErrorAlert,
  InformationPanel,
  SuccessPanel,
} from "./form-feedback";
import { applyFieldErrors, normalizeEmail } from "./form-utils";
import { LocalEmailGuidance } from "./local-email-guidance";

export type VerifyEmailFormProps = {
  initialEmail?: string;
  initialResendCooldownSeconds?: number;
  showMailpit?: boolean;
  onSubmit: Submit<VerifyEmailValues, EmailVerified>;
  onResend: Submit<ForgotPasswordValues, VerificationPending>;
};

export function VerifyEmailForm({
  initialEmail = "",
  initialResendCooldownSeconds = 0,
  showMailpit,
  onSubmit,
  onResend,
}: VerifyEmailFormProps) {
  const t = useTranslations("Auth");
  const [formError, setFormError] = useState<FormError>();
  const [verified, setVerified] = useState(false);
  const [resendNotice, setResendNotice] = useState(false);
  const [isResending, setIsResending] = useState(false);
  const [cooldown, setCooldown] = useState(initialResendCooldownSeconds);
  const {
    register,
    handleSubmit,
    getValues,
    resetField,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<VerifyEmailValues>({
    resolver: zodResolver(verifyEmailSchema),
    defaultValues: { email: initialEmail, code: "" },
  });

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setInterval(
      () => setCooldown((value) => Math.max(0, value - 1)),
      1000,
    );
    return () => window.clearInterval(timer);
  }, [cooldown]);

  const submit = handleSubmit(async (values) => {
    setFormError(undefined);
    setVerified(false);
    const result = await onSubmit({
      email: normalizeEmail(values.email),
      code: values.code.trim(),
    });
    resetField("code");
    if (result.status === "error") {
      applyFieldErrors(result.fieldErrors, setError);
      setFormError(result.formError);
      return;
    }
    setVerified(true);
  });

  const resend = async () => {
    const email = getValues("email");
    const parsed = forgotPasswordSchema.safeParse({ email });
    if (!parsed.success) {
      setError("email", {
        type: "manual",
        message: parsed.error.issues[0]?.message ?? "emailInvalid",
      });
      return;
    }

    setIsResending(true);
    setFormError(undefined);
    setResendNotice(false);
    const result = await onResend({ email: normalizeEmail(email) });
    setIsResending(false);
    if (result.status === "error") {
      applyFieldErrors(result.fieldErrors, setError);
      setFormError(result.formError);
      return;
    }
    setCooldown(RESEND_SECONDS);
    setResendNotice(true);
  };

  return (
    <form className="grid gap-5" aria-busy={isSubmitting || isResending} onSubmit={submit} noValidate>
      {showMailpit && !verified && <LocalEmailGuidance />}
      {formError && <FormErrorAlert error={formError} />}
      {resendNotice && (
        <InformationPanel>
          {t("verificationResent")}
        </InformationPanel>
      )}
      {verified && (
        <SuccessPanel title={t("emailVerified")} focusOnMount>
          {/* OTP verification revokes the proof session. Start sign-in with a fresh document. */}
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
          <a href="/login" className="inline-flex min-h-11 items-center rounded-sm">{t("freshLogin")}</a>
        </SuccessPanel>
      )}
      <TextField
        label={t("email")}
        type="email"
        inputMode="email"
        autoComplete="email"
        disabled={isSubmitting || isResending}
        registration={register("email")}
        error={errors.email}
      />
      <TextField
        label={t("verificationCode")}
        inputMode="numeric"
        autoComplete="one-time-code"
        disabled={isSubmitting || isResending}
        registration={register("code")}
        error={errors.code}
      />
      <Button type="submit" size="lg" loading={isSubmitting} className="w-full whitespace-normal py-2">
        {t(isSubmitting ? "verifying" : "verifyButton")}
      </Button>
      <div className="flex flex-wrap items-center justify-between gap-x-2 border-t pt-2 text-sm">
        <span className="text-muted-foreground">{t("noCode")}</span>
        <Button
          type="button"
          variant="ghost"
          className="max-w-full whitespace-normal text-primary"
          disabled={cooldown > 0 || isSubmitting}
          loading={isResending}
          onClick={resend}
        >
          {cooldown > 0 ? t("resendIn", { seconds: cooldown }) : t("resend")}
        </Button>
      </div>
      {!verified && <AuthFormFooter prompt={t("backAccount")} href="/login" linkLabel={t("returnLogin")} />}
      {(isSubmitting || isResending || cooldown > 0) && (
        <p className="sr-only" role="status" aria-live="polite">
          {isSubmitting
            ? t("verifying")
            : isResending
              ? t("resending")
              : t("resendStatus", { seconds: cooldown })}
        </p>
      )}
    </form>
  );
}
