import type {
  FieldPath,
  FieldValues,
  UseFormSetError,
} from "react-hook-form";

import type { FieldErrors } from "@/features/auth/types/auth";

export function applyFieldErrors<Values extends FieldValues>(
  errors: FieldErrors<Values> | undefined,
  setError: UseFormSetError<Values>,
) {
  for (const [field, message] of Object.entries(errors ?? {})) {
    if (typeof message === "string") {
      setError(field as FieldPath<Values>, { type: "server", message });
    }
  }
}

export function normalizeEmail(email: string) {
  return email.trim();
}
