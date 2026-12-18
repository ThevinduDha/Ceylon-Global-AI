"use client";

import { useTranslations } from "next-intl";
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
  portal?: "artisan" | "buyer" | "operator";
  passwordSignup?: boolean;
};

export function LoginForm({ onSubmit, portal, passwordSignup = false }: LoginFormProps) {
  const t = useTranslations("Auth");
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
        <SuccessPanel title={t("signedIn")}>
          {t("signedInDetail")}
        </SuccessPanel>
      )}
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
        autoComplete="current-password"
        disabled={isSubmitting}
        registration={register("password")}
        error={errors.password}
        labelAction={
          <a
            href="/forgot-password"
            className="motion-control inline-flex min-h-11 items-center rounded-sm text-sm font-semibold text-primary underline-offset-4 hover:underline"
          >
            {t("forgotLink")}
          </a>
        }
      />
      <Button type="submit" size="lg" loading={isSubmitting} className="w-full whitespace-normal py-2">
        {t(isSubmitting ? "signingIn" : "login.title")}
      </Button>
      {portal !== "operator" && <div className="grid gap-1 border-t pt-2">
        <AuthFormFooter
          prompt={t("newHere")}
          href={portal ? `/register/${portal}` : "/register"}
          linkLabel={t("register.eyebrow")}
        />
        {!portal && !passwordSignup && <AuthFormFooter
          prompt={t("waitingCode")}
          href="/verify-email"
          linkLabel={t("verifyButton")}
        />}
      </div>}
      {isSubmitting && (
        <p className="sr-only" role="status" aria-live="polite">
          {t("signingIn")}
        </p>
      )}
    </form>
  );
}
