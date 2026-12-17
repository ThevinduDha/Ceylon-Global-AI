"use client";

import { useTranslations } from "next-intl";
import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { useState } from "react";
import { useForm } from "react-hook-form";

import { Button } from "@/components/ui/button";
import { forgotPasswordSchema } from "@/features/auth/schemas/auth-schemas";
import type {
  ForgotPasswordValues,
  FormError,
  RecoveryRequested,
  PasswordReset,
  ResetPasswordValues,
  Submit,
} from "@/features/auth/types/auth";
import { TextField } from "./form-controls";
import { FormErrorAlert, SuccessPanel } from "./form-feedback";
import { applyFieldErrors, normalizeEmail } from "./form-utils";
import { ResetPasswordForm } from "./reset-password-form";

export type ForgotPasswordFormProps = {
  onSubmit: Submit<ForgotPasswordValues, RecoveryRequested>;
  onReset: Submit<ResetPasswordValues, PasswordReset>;
  showMailpit?: boolean;
};

export function ForgotPasswordForm({ onSubmit, onReset, showMailpit }: ForgotPasswordFormProps) {
  const t = useTranslations("Auth");
  const [formError, setFormError] = useState<FormError>();
  const [requestedEmail, setRequestedEmail] = useState<string>();
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<ForgotPasswordValues>({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: { email: "" },
  });

  const submit = handleSubmit(async (values) => {
    setFormError(undefined);
    const email = normalizeEmail(values.email);
    const result = await onSubmit({ email });
    if (result.status === "error") {
      applyFieldErrors(result.fieldErrors, setError);
      setFormError(result.formError);
      return;
    }
    setRequestedEmail(email);
  });

  if (requestedEmail) {
    return (
      <ResetPasswordForm initialEmail={requestedEmail} onSubmit={onReset} showMailpit={showMailpit}
        notice={<SuccessPanel title={t("checkEmail")} focusOnMount>
          {t("recoveryRequested")}
        </SuccessPanel>} />
    );
  }

  return (
    <form className="grid gap-5" aria-busy={isSubmitting} onSubmit={submit} noValidate>
      {formError && <FormErrorAlert error={formError} />}
      <TextField
        label={t("email")}
        type="email"
        inputMode="email"
        autoComplete="email"
        disabled={isSubmitting}
        registration={register("email")}
        error={errors.email}
      />
      <Button type="submit" size="lg" loading={isSubmitting} className="w-full whitespace-normal py-2">
        {t(isSubmitting ? "sending" : "sendRecovery")}
      </Button>
      <div className="flex flex-wrap items-center justify-between gap-x-4 border-t pt-2">
        <Link href="/reset-password" className="inline-flex min-h-11 items-center text-sm font-semibold text-primary underline underline-offset-4">{t("enterRecovery")}</Link>
        <Link href="/login" className="inline-flex min-h-11 items-center text-sm font-semibold text-primary underline underline-offset-4">{t("returnLogin")}</Link>
      </div>
      {isSubmitting && (
        <p className="sr-only" role="status" aria-live="polite">
          {t("sending")}
        </p>
      )}
    </form>
  );
}
