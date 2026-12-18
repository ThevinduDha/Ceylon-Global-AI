"use client";

import { useTranslations } from "next-intl";
import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useForm } from "react-hook-form";

import { Button } from "@/components/ui/button";
import { canonicalName, registrationSchema } from "@/features/auth/schemas/auth-schemas";
import { isAccountDestination } from "@/features/auth/account-destination";
import type {
  FormError,
  RegistrationValues,
  SignedIn,
  Submit,
  VerificationPending,
} from "@/features/auth/types/auth";
import { AuthFormFooter, PasswordField, TextField } from "./form-controls";
import { FormErrorAlert } from "./form-feedback";
import { applyFieldErrors, normalizeEmail } from "./form-utils";

export type RegistrationFormProps = {
  loginHref?: string;
  onSubmit: Submit<RegistrationValues, VerificationPending | SignedIn>;
  onVerificationPending: (email: string) => void;
  passwordSignup?: boolean;
};

export function RegistrationForm({
  loginHref = "/login",
  onSubmit,
  onVerificationPending,
  passwordSignup = false,
}: RegistrationFormProps) {
  const t = useTranslations("Auth");
  const [formError, setFormError] = useState<FormError>();
  const {
    register,
    handleSubmit,
    resetField,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<RegistrationValues>({
    resolver: zodResolver(registrationSchema),
    defaultValues: {
      fullName: "",
      email: "",
      password: "",
      confirmPassword: "",
    },
  });

  const submit = handleSubmit(async (values) => {
    setFormError(undefined);
    const normalized = {
      ...values,
      fullName: canonicalName(values.fullName),
      email: normalizeEmail(values.email),
    };
    const result = await onSubmit(normalized);
    resetField("password");
    resetField("confirmPassword");

    if (result.status === "error") {
      applyFieldErrors(result.fieldErrors, setError);
      setFormError(result.formError);
      return;
    }

    if (result.result.kind === "authenticated" && isAccountDestination(result.result.destination)) {
      window.location.replace(result.result.destination);
    } else if (result.result.kind === "verification_pending" && !passwordSignup) {
      onVerificationPending(normalized.email);
    } else {
      setFormError({ code: "service_unavailable" });
    }
  });

  return (
    <form className="grid gap-5" aria-busy={isSubmitting} onSubmit={submit} noValidate>
      {formError && <FormErrorAlert error={formError} />}
      <TextField
        label={t("fullName")}
        autoComplete="name"
        disabled={isSubmitting}
        registration={register("fullName")}
        error={errors.fullName}
      />
      <TextField
        label={t("email")}
        type="email"
        inputMode="email"
        autoComplete="email"
        disabled={isSubmitting}
        registration={register("email")}
        error={errors.email}
      />
      <PasswordField
        label={t("password")}
        autoComplete="new-password"
        disabled={isSubmitting}
        showGuidance
        registration={register("password")}
        error={errors.password}
      />
      <PasswordField
        label={t("confirmPassword")}
        autoComplete="new-password"
        disabled={isSubmitting}
        registration={register("confirmPassword")}
        error={errors.confirmPassword}
      />
      <Button type="submit" size="lg" loading={isSubmitting} className="w-full whitespace-normal py-2">
        {t(isSubmitting ? "creating" : "createAccount")}
      </Button>
      <AuthFormFooter
        prompt={t("alreadyAccount")}
        href={loginHref}
        linkLabel={t("login.title")}
        className="border-t pt-2"
      />
      {!passwordSignup && <AuthFormFooter prompt={t("waitingCode")} href="/verify-email" linkLabel={t("verifyButton")} />}
      {isSubmitting && (
        <p className="sr-only" role="status" aria-live="polite">
          {t("creating")}
        </p>
      )}
    </form>
  );
}
