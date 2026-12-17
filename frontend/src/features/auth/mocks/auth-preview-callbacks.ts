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
      };
    case "rate_limited":
      return {
        code: "rate_limited",
        retryAfterSeconds: 45,
      };
    case "expired_code":
      return {
        code: "invalid_or_expired_code",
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
          fieldErrors: { email: "emailInvalid" },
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
            email: "emailInvalid",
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
          fieldErrors: { code: "code" },
        };
      }
      const formError = formErrorFor(scenario);
      if (formError) return { status: "error", formError };
      return {
        status: "success",
        result: { kind: "email_verified", destination: "/login" },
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
          fieldErrors: { email: "emailInvalid" },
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
          fieldErrors: { code: "code" },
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

export const previewScenarios = ["success", "delayed", "field_error", "generic_error", "rate_limited", "expired_code"] as const satisfies readonly AuthPreviewScenario[];
