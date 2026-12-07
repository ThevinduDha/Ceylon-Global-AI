"use client";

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
        <SuccessPanel title="Password updated">
          Your password has been reset. Sign in again with your new password.
        </SuccessPanel>
        <a
          href="/login"
          className="inline-flex min-h-11 items-center justify-center rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary-strong"
        >
          Return to sign in
        </a>
      </div>
    );
  }

  return (
    <form className="grid gap-5" aria-busy={isSubmitting} onSubmit={submit} noValidate>
      {formError && <FormErrorAlert error={formError} />}
      <TextField
        label="Email address"
        type="email"
        inputMode="email"
        autoComplete="email"
        disabled={isSubmitting}
        registration={register("email")}
        error={errors.email}
      />
      <TextField
        label="Recovery code"
        inputMode="numeric"
        autoComplete="one-time-code"
        disabled={isSubmitting}
        registration={register("code")}
        error={errors.code}
      />
      <PasswordField
        label="New password"
        autoComplete="new-password"
        disabled={isSubmitting}
        showGuidance
        registration={register("newPassword")}
        error={errors.newPassword}
      />
      <PasswordField
        label="Confirm new password"
        autoComplete="new-password"
        disabled={isSubmitting}
        registration={register("confirmPassword")}
        error={errors.confirmPassword}
      />
      <Button type="submit" size="lg" loading={isSubmitting} className="w-full">
        {isSubmitting ? "Updating password…" : "Reset password"}
      </Button>
      <div className="grid gap-3 border-t pt-5">
        <AuthFormFooter
          prompt="Need a new recovery code?"
          href="/forgot-password"
          linkLabel="Start recovery again"
        />
        <AuthFormFooter prompt="Back to your account?" href="/login" linkLabel="Return to sign in" />
      </div>
      {isSubmitting && (
        <p className="sr-only" role="status" aria-live="polite">
          Updating your password. Please wait.
        </p>
      )}
    </form>
  );
}
