"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useForm } from "react-hook-form";

import { Button } from "@/components/ui/button";
import { loginSchema } from "@/features/auth/schemas/auth-schemas";
import type {
  FormError,
  LoginValues,
  SignedIn,
  Submit,
} from "@/features/auth/types/auth";
import { AuthFormFooter, PasswordField, TextField } from "./form-controls";
import { FormErrorAlert, SuccessPanel } from "./form-feedback";
import { applyFieldErrors, normalizeEmail } from "./form-utils";

export type LoginFormProps = {
  onSubmit: Submit<LoginValues, SignedIn>;
};

export function LoginForm({ onSubmit }: LoginFormProps) {
  const [formError, setFormError] = useState<FormError>();
  const [signedIn, setSignedIn] = useState(false);
  const {
    register,
    handleSubmit,
    resetField,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<LoginValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: "", password: "" },
  });

  const submit = handleSubmit(async (values) => {
    setFormError(undefined);
    setSignedIn(false);
    const result = await onSubmit({
      email: normalizeEmail(values.email),
      password: values.password,
    });
    resetField("password");

    if (result.status === "error") {
      applyFieldErrors(result.fieldErrors, setError);
      setFormError(result.formError);
      return;
    }

    setSignedIn(true);
  });

  return (
    <form className="grid gap-5" aria-busy={isSubmitting} onSubmit={submit} noValidate>
      {formError && <FormErrorAlert error={formError} />}
      {signedIn && (
        <SuccessPanel title="Sign-in complete">
          Your authentication adapter can now continue to the approved destination.
        </SuccessPanel>
      )}
      <TextField
        label="Email address"
        type="email"
        inputMode="email"
        autoComplete="email"
        disabled={isSubmitting}
        registration={register("email")}
        error={errors.email}
      />
      <div className="grid gap-2">
        <div className="flex items-end justify-end">
          <a
            href="/forgot-password"
            className="rounded-sm text-sm font-semibold text-primary hover:underline"
          >
            Forgot password?
          </a>
        </div>
        <PasswordField
          label="Password"
          autoComplete="current-password"
          disabled={isSubmitting}
          registration={register("password")}
          error={errors.password}
        />
      </div>
      <Button type="submit" size="lg" loading={isSubmitting} className="w-full">
        {isSubmitting ? "Signing in…" : "Sign in"}
      </Button>
      <div className="grid gap-3 border-t pt-5">
        <AuthFormFooter
          prompt="New to Ceylon Global AI?"
          href="/register"
          linkLabel="Create an account"
        />
        <AuthFormFooter
          prompt="Still waiting for your code?"
          href="/register#verify-email"
          linkLabel="Verify email"
        />
      </div>
      {isSubmitting && (
        <p className="sr-only" role="status" aria-live="polite">
          Signing in. Please wait.
        </p>
      )}
    </form>
  );
}
