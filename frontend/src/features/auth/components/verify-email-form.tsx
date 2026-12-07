"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";

import { Button } from "@/components/ui/button";
import { authMessages as copy } from "@/features/auth/messages";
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
import { TextField } from "./form-controls";
import {
  FormErrorAlert,
  InformationPanel,
  SuccessPanel,
} from "./form-feedback";
import { applyFieldErrors, normalizeEmail } from "./form-utils";

export type VerifyEmailFormProps = {
  initialEmail?: string;
  initialResendCooldownSeconds?: number;
  onSubmit: Submit<VerifyEmailValues, EmailVerified>;
  onResend: Submit<ForgotPasswordValues, VerificationPending>;
};

export function VerifyEmailForm({
  initialEmail = "",
  initialResendCooldownSeconds = 0,
  onSubmit,
  onResend,
}: VerifyEmailFormProps) {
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
        message: parsed.error.issues[0]?.message ?? "Enter a valid email address.",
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
      {formError && <FormErrorAlert error={formError} />}
      {resendNotice && (
        <InformationPanel>
          If this email can be registered, we’ll send a new verification code.
        </InformationPanel>
      )}
      {verified && (
        <SuccessPanel title="Email verified">
          <a href="/login" className="underline">{copy.verified}</a>
        </SuccessPanel>
      )}
      <TextField
        label="Email address"
        type="email"
        inputMode="email"
        autoComplete="email"
        disabled={isSubmitting || isResending}
        registration={register("email")}
        error={errors.email}
      />
      <TextField
        label="Verification code"
        inputMode="numeric"
        autoComplete="one-time-code"
        disabled={isSubmitting || isResending}
        registration={register("code")}
        error={errors.code}
      />
      <Button type="submit" size="lg" loading={isSubmitting} className="w-full">
        {isSubmitting ? "Verifying…" : "Verify email"}
      </Button>
      <div className="flex flex-col items-center justify-between gap-2 border-t pt-5 text-sm sm:flex-row">
        <span className="text-muted-foreground">Didn’t receive a code?</span>
        <Button
          type="button"
          variant="ghost"
          disabled={cooldown > 0 || isSubmitting}
          loading={isResending}
          onClick={resend}
        >
          {cooldown > 0 ? `Resend in ${cooldown}s` : "Resend code"}
        </Button>
      </div>
      {(isSubmitting || isResending || cooldown > 0) && (
        <p className="sr-only" role="status" aria-live="polite">
          {isSubmitting
            ? "Verifying your email. Please wait."
            : isResending
              ? "Requesting another code. Please wait."
              : `You can request another code in ${cooldown} seconds.`}
        </p>
      )}
    </form>
  );
}
