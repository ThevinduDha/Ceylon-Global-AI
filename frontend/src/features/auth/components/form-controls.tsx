"use client";

import { useTranslations } from "next-intl";
import { Eye, EyeOff } from "lucide-react";
import { useId, useState, type ReactNode } from "react";
import type { FieldError, UseFormRegisterReturn } from "react-hook-form";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import { useValidationMessage } from "./validation-message";
import { NEW_PASSWORD_MIN_LENGTH } from "@/features/auth/schemas/auth-schemas";

const fieldStyle = "motion-control px-3 md:text-base";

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
        className={cn(fieldStyle, autoComplete === "one-time-code" && "font-mono tracking-[0.2em]")}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? errorId : undefined}
        {...registration}
      />
      {error && (
        <p id={errorId} className="text-sm/relaxed wrap-anywhere text-destructive">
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
  labelAction?: ReactNode;
};

export function PasswordField({
  label,
  registration,
  error,
  autoComplete,
  disabled,
  showGuidance = false,
  labelAction,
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
      <div className="flex flex-wrap items-center justify-between gap-x-3">
        <Label htmlFor={id}>{label}</Label>
        {labelAction}
      </div>
      <div className="relative">
        <Input
          id={id}
          type={visible ? "text" : "password"}
          autoComplete={autoComplete}
          disabled={disabled}
          aria-invalid={Boolean(error)}
          aria-describedby={describedBy || undefined}
          className={cn(fieldStyle, "pe-12")}
          {...registration}
        />
        <Button
          type="button"
          variant="ghost"
          size="icon"
          disabled={disabled}
          aria-label={t(visible ? "hidePassword" : "showPassword", { label: label.toLowerCase() })}
          aria-pressed={visible}
          className="absolute end-0 top-0 rounded-s-none text-muted-foreground"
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
        <p id={errorId} className="text-sm/relaxed wrap-anywhere text-destructive">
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
    <p className={cn("flex flex-wrap items-center gap-x-2 text-sm/relaxed text-muted-foreground", className)}>
      <span>{prompt}</span>
      <a href={href} className="motion-control inline-flex min-h-11 items-center rounded-sm font-semibold text-primary underline-offset-4 hover:underline">
        {linkLabel}
      </a>
    </p>
  );
}
