"use client";

import { useTranslations } from "next-intl";
import { zodResolver } from "@hookform/resolvers/zod";
import { useState, type ReactNode } from "react";
import { useForm } from "react-hook-form";

import { Button, buttonVariants } from "@/components/ui/button";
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
import { LocalEmailGuidance } from "./local-email-guidance";

export type ResetPasswordFormProps = {
  onSubmit: Submit<ResetPasswordValues, PasswordReset>;
  initialEmail?: string;
  notice?: ReactNode;
  showMailpit?: boolean;
};

export function ResetPasswordForm({ onSubmit, initialEmail = "", notice, showMailpit }: ResetPasswordFormProps) {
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
      email: initialEmail,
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
        <SuccessPanel title={t("passwordUpdated")} focusOnMount>
          {t("passwordUpdatedDetail")}
        </SuccessPanel>
        {/* A password reset clears the session. Start sign-in with a fresh document. */}
        {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
        <a
          href="/login"
          className={buttonVariants({ size: "lg", className: "whitespace-normal py-2 text-center" })}
        >
          {t("returnLogin")}
        </a>
      </div>
    );
  }

  return (
    <form className="grid gap-5" aria-busy={isSubmitting} onSubmit={submit} noValidate>
      {notice}
      {showMailpit && <LocalEmailGuidance recovery />}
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
      <Button type="submit" size="lg" loading={isSubmitting} className="w-full whitespace-normal py-2">
        {t(isSubmitting ? "updating" : "resetButton")}
      </Button>
      <div className="grid gap-1 border-t pt-2">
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
