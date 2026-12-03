"use client";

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
        <SuccessPanel title="Check your email">
          If an account matches this email, we’ll send a recovery code.
        </SuccessPanel>
        <a
          href="/reset-password"
          className="inline-flex min-h-11 items-center justify-center rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary-strong"
        >
          Enter recovery code
        </a>
        <AuthFormFooter prompt="Ready to try again?" href="/login" linkLabel="Return to sign in" />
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
      <Button type="submit" size="lg" loading={isSubmitting} className="w-full">
        {isSubmitting ? "Sending instructions…" : "Send recovery code"}
      </Button>
      <AuthFormFooter
        prompt="Remembered your password?"
        href="/login"
        linkLabel="Return to sign in"
        className="border-t pt-5"
      />
      {isSubmitting && (
        <p className="sr-only" role="status" aria-live="polite">
          Requesting recovery instructions. Please wait.
        </p>
      )}
    </form>
  );
}
