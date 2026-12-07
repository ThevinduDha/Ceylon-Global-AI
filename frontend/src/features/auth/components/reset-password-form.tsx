"use client";

import { useTranslations } from "next-intl";
import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useForm } from "react-hook-form";

import { Button } from "@/components/ui/button";
import { resetPasswordSchema } from "@/features/auth/schemas/auth-schemas";
import type {
  FormError,
  PasswordReset,
  ResetPasswordValues,
  Submit,
} from "@/features/auth/types/auth";
import { AuthFormFooter, PasswordField, TextField } from "./form-controls";
import { FormErrorAlert, SuccessPanel } from "./form-feedback";
import { applyFieldErrors, normalizeEmail } from "./form-utils";

export type ResetPasswordFormProps = {
  onSubmit: Submit<ResetPasswordValues, PasswordReset>;
};

export function ResetPasswordForm({ onSubmit }: ResetPasswordFormProps) {
  const t = useTranslations("Auth");
  const [formError, setFormError] = useState<FormError>();
  const [resetComplete, setResetComplete] = useState(false);
  const {
    register,
    handleSubmit,
    resetField,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<ResetPasswordValues>({
    resolver: zodResolver(resetPasswordSchema),
    defaultValues: {
      email: "",
      code: "",
      newPassword: "",
      confirmPassword: "",
    },
  });

  const submit = handleSubmit(async (values) => {
    setFormError(undefined);
    setResetComplete(false);
    const result = await onSubmit({
      ...values,
      email: normalizeEmail(values.email),
      code: values.code.trim(),
    });
    resetField("newPassword");
    resetField("confirmPassword");
    resetField("code");
    if (result.status === "error") {
      applyFieldErrors(result.fieldErrors, setError);
      setFormError(result.formError);
      return;
    }
    setResetComplete(true);
  });

  if (resetComplete) {
    return (
      <div className="grid gap-5">
        <SuccessPanel title={t("passwordUpdated")}>
          {t("passwordUpdatedDetail")}
        </SuccessPanel>
        <a
          href="/login"
          className="inline-flex min-h-11 items-center justify-center rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary-strong"
        >
          {t("returnLogin")}
        </a>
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
      <TextField
        label={t("recoveryCode")}
        inputMode="numeric"
        autoComplete="one-time-code"
        disabled={isSubmitting}
        registration={register("code")}
        error={errors.code}
      />
      <PasswordField
        label={t("newPassword")}
        autoComplete="new-password"
        disabled={isSubmitting}
        showGuidance
        registration={register("newPassword")}
        error={errors.newPassword}
      />
      <PasswordField
        label={t("confirmNewPassword")}
        autoComplete="new-password"
        disabled={isSubmitting}
        registration={register("confirmPassword")}
        error={errors.confirmPassword}
      />
      <Button type="submit" size="lg" loading={isSubmitting} className="w-full">
        {isSubmitting ? "Updating password…" : t("resetButton")}
      </Button>
      <div className="grid gap-3 border-t pt-5">
        <AuthFormFooter
          prompt={t("needRecovery")}
          href="/forgot-password"
          linkLabel={t("restartRecovery")}
        />
        <AuthFormFooter prompt={t("backAccount")} href="/login" linkLabel={t("returnLogin")} />
      </div>
      {isSubmitting && (
        <p className="sr-only" role="status" aria-live="polite">
          {t("updating")}
        </p>
      )}
    </form>
  );
}
