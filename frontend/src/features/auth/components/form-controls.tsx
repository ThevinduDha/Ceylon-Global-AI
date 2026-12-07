"use client";

import { useTranslations } from "next-intl";
import { Eye, EyeOff } from "lucide-react";
import { useId, useState } from "react";
import type { FieldError, UseFormRegisterReturn } from "react-hook-form";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import { useValidationMessage } from "./validation-message";
import { NEW_PASSWORD_MIN_LENGTH } from "@/features/auth/schemas/auth-schemas";

type TextFieldProps = {
  label: string;
  registration: UseFormRegisterReturn;
  error?: FieldError;
  type?: "text" | "email";
  autoComplete?: string;
  disabled?: boolean;
  placeholder?: string;
  inputMode?: "email" | "numeric";
};

export function TextField({
  label,
  registration,
  error,
  type = "text",
  autoComplete,
  disabled,
  placeholder,
  inputMode,
}: TextFieldProps) {
  const id = useId();
  const validation = useValidationMessage();
  const errorId = `${id}-error`;

  return (
    <div className="grid gap-2">
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        type={type}
        autoComplete={autoComplete}
        inputMode={inputMode}
        disabled={disabled}
        placeholder={placeholder}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? errorId : undefined}
        {...registration}
      />
      {error && (
        <p id={errorId} className="text-sm text-destructive">
          {validation(error.message)}
        </p>
      )}
    </div>
  );
}

type PasswordFieldProps = {
  label: string;
  registration: UseFormRegisterReturn;
  error?: FieldError;
  autoComplete: "current-password" | "new-password";
  disabled?: boolean;
  showGuidance?: boolean;
};

export function PasswordField({
  label,
  registration,
  error,
  autoComplete,
  disabled,
  showGuidance = false,
}: PasswordFieldProps) {
  const id = useId();
  const validation = useValidationMessage();
  const errorId = `${id}-error`;
  const t = useTranslations("Auth");
  const guidanceId = `${id}-guidance`;
  const [visible, setVisible] = useState(false);
  const describedBy = [error ? errorId : null, showGuidance ? guidanceId : null]
    .filter(Boolean)
    .join(" ");

  return (
    <div className="grid gap-2">
      <Label htmlFor={id}>{label}</Label>
      <div className="relative">
        <Input
          id={id}
          type={visible ? "text" : "password"}
          autoComplete={autoComplete}
          disabled={disabled}
          aria-invalid={Boolean(error)}
          aria-describedby={describedBy || undefined}
          className="pr-12"
          {...registration}
        />
        <Button
          type="button"
          variant="ghost"
          size="icon"
          disabled={disabled}
          aria-label={t(visible ? "hidePassword" : "showPassword", { label: label.toLowerCase() })}
          aria-pressed={visible}
          className="absolute top-0 right-0 rounded-l-none text-muted-foreground"
          onClick={() => setVisible((value) => !value)}
        >
          {visible ? (
            <EyeOff aria-hidden="true" />
          ) : (
            <Eye aria-hidden="true" />
          )}
        </Button>
      </div>
      {showGuidance && (
        <p id={guidanceId} className="text-sm text-muted-foreground">
          {t("guidance", { min: NEW_PASSWORD_MIN_LENGTH })}
        </p>
      )}
      {error && (
        <p id={errorId} className="text-sm text-destructive">
          {validation(error.message)}
        </p>
      )}
    </div>
  );
}

export function AuthFormFooter({
  prompt,
  href,
  linkLabel,
  className,
}: {
  prompt: string;
  href: string;
  linkLabel: string;
  className?: string;
}) {
  return (
    <p className={cn("text-center text-sm text-muted-foreground", className)}>
      {prompt}{" "}
      <a href={href} className="font-semibold text-primary hover:underline">
        {linkLabel}
      </a>
    </p>
  );
}
