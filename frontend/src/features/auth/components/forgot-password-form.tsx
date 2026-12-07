"use client";

import { useTranslations } from "next-intl";
import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useForm } from "react-hook-form";

import { Button } from "@/components/ui/button";
import { forgotPasswordSchema } from "@/features/auth/schemas/auth-schemas";
import type {
  ForgotPasswordValues,
  FormError,
  RecoveryRequested,
  Submit,
} from "@/features/auth/types/auth";
import { AuthFormFooter, TextField } from "./form-controls";
import { FormErrorAlert, SuccessPanel } from "./form-feedback";
import { applyFieldErrors, normalizeEmail } from "./form-utils";

export type ForgotPasswordFormProps = {
  onSubmit: Submit<ForgotPasswordValues, RecoveryRequested>;
};

export function ForgotPasswordForm({ onSubmit }: ForgotPasswordFormProps) {
  const t = useTranslations("Auth");
  const [formError, setFormError] = useState<FormError>();
  const [requested, setRequested] = useState(false);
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
    setRequested(false);
    const result = await onSubmit({ email: normalizeEmail(values.email) });
    if (result.status === "error") {
      applyFieldErrors(result.fieldErrors, setError);
      setFormError(result.formError);
      return;
    }
    setRequested(true);
  });

  if (requested) {
    return (
      <div className="grid gap-5">
        <SuccessPanel title={t("checkEmail")}>
          {t("recoveryRequested")}
        </SuccessPanel>
        <a
          href="/reset-password"
          className="inline-flex min-h-11 items-center justify-center rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary-strong"
        >
          {t("enterRecovery")}
        </a>
        <AuthFormFooter prompt={t("readyAgain")} href="/login" linkLabel={t("returnLogin")} />
      </div>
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
      <Button type="submit" size="lg" loading={isSubmitting} className="w-full">
        {isSubmitting ? "Sending instructions…" : t("sendRecovery")}
      </Button>
      <AuthFormFooter
        prompt={t("remembered")}
        href="/login"
        linkLabel={t("returnLogin")}
        className="border-t pt-5"
      />
      {isSubmitting && (
        <p className="sr-only" role="status" aria-live="polite">
          {t("sending")}
        </p>
      )}
    </form>
  );
}
