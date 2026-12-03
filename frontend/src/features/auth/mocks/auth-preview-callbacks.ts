import type {
  AuthUiCallbacks,
  FormError,
} from "@/features/auth/types/auth";

export type AuthPreviewScenario =
  | "success"
  | "delayed"
  | "field_error"
  | "generic_error"
  | "rate_limited"
  | "expired_code";

const delay = (milliseconds: number) =>
  new Promise<void>((resolve) => window.setTimeout(resolve, milliseconds));

const formErrorFor = (scenario: AuthPreviewScenario): FormError | undefined => {
  switch (scenario) {
    case "generic_error":
      return {
        code: "invalid_credentials",
        message: "We couldn’t sign you in. Check your details or use account help.",
      };
    case "rate_limited":
      return {
        code: "rate_limited",
        message: "Too many attempts were made. Please wait before trying again.",
        retryAfterSeconds: 45,
      };
    case "expired_code":
      return {
        code: "invalid_or_expired_code",
        message: "This code is invalid or has expired. Request a new code and try again.",
      };
    default:
      return undefined;
  }
};

async function prepareScenario(scenario: AuthPreviewScenario) {
  if (scenario === "delayed") await delay(1200);
}

export function createAuthPreviewCallbacks(
  scenario: AuthPreviewScenario,
): AuthUiCallbacks {
  return {
    onLogin: async () => {
      await prepareScenario(scenario);
      if (scenario === "field_error") {
        return {
          status: "error",
          fieldErrors: { email: "Check the email format and try again." },
        };
      }
      const formError = formErrorFor(scenario);
      if (formError) return { status: "error", formError };
      return {
        status: "success",
        result: { kind: "authenticated", destination: "/onboarding" },
      };
    },
    onRegister: async () => {
      await prepareScenario(scenario);
      if (scenario === "field_error") {
        return {
          status: "error",
          fieldErrors: {
            email: "Review this email address before continuing.",
          },
        };
      }
      const formError = formErrorFor(scenario);
      if (formError) return { status: "error", formError };
      return {
        status: "success",
        result: { kind: "verification_pending" },
      };
    },
    onVerifyEmail: async () => {
      await prepareScenario(scenario);
      if (scenario === "field_error") {
        return {
          status: "error",
          fieldErrors: { code: "Review the code and try again." },
        };
      }
      const formError = formErrorFor(scenario);
      if (formError) return { status: "error", formError };
      return {
        status: "success",
        result: { kind: "authenticated", destination: "/onboarding" },
      };
    },
    onResendVerification: async () => {
      await prepareScenario(scenario);
      const formError = formErrorFor(scenario);
      if (formError) return { status: "error", formError };
      return {
        status: "success",
        result: { kind: "verification_pending" },
      };
    },
    onForgotPassword: async () => {
      await prepareScenario(scenario);
      if (scenario === "field_error") {
        return {
          status: "error",
          fieldErrors: { email: "Review this email address before continuing." },
        };
      }
      const formError = formErrorFor(scenario);
      if (formError) return { status: "error", formError };
      return {
        status: "success",
        result: { kind: "recovery_requested", destination: "/reset-password" },
      };
    },
    onResetPassword: async () => {
      await prepareScenario(scenario);
      if (scenario === "field_error") {
        return {
          status: "error",
          fieldErrors: { code: "Review the recovery code and try again." },
        };
      }
      const formError = formErrorFor(scenario);
      if (formError) return { status: "error", formError };
      return {
        status: "success",
        result: { kind: "password_reset", destination: "/login" },
      };
    },
  } satisfies AuthUiCallbacks;
}

export const previewScenarioLabels: Record<AuthPreviewScenario, string> = {
  success: "Success",
  delayed: "Delayed success",
  field_error: "Server field error",
  generic_error: "Generic failure",
  rate_limited: "Rate limited",
  expired_code: "Invalid or expired code",
};
