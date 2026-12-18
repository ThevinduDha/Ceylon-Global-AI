export interface LoginValues {
  email: string;
  password: string;
}

export interface RegistrationValues {
  fullName: string;
  email: string;
  password: string;
  confirmPassword: string;
}

export interface ForgotPasswordValues {
  email: string;
}

export interface VerifyEmailValues {
  email: string;
  code: string;
}

export interface ResetPasswordValues {
  email: string;
  code: string;
  newPassword: string;
  confirmPassword: string;
}

export type FieldErrors<Values> = Partial<Record<keyof Values, string>>;

export type FormError = {
  code:
    | "invalid_credentials"
    | "invalid_or_expired_code"
    | "invalid_input"
    | "network_error"
    | "rate_limited"
    | "service_unavailable";
  message?: string;
  detail?: "logout" | "differentPassword" | "activeSession" | "registrationConflict";
  retryAfterSeconds?: number;
};

export type SignedInDestination =
  | "/account"
  | "/onboarding"
  | "/dashboard"
  | "/buyer/dashboard"
  | "/operator/dashboard"
  | "/products"
  | "/portfolio"
  | "/settings";

export type SignedIn = {
  kind: "authenticated";
  destination: SignedInDestination;
};

export type VerificationPending = { kind: "verification_pending" };
export type EmailVerified = { kind: "email_verified"; destination: "/login" };

export type RecoveryRequested = {
  kind: "recovery_requested";
  destination: "/reset-password";
};

export type PasswordReset = {
  kind: "password_reset";
  destination: "/login";
};

export type SubmissionResult<Values, Success> =
  | { status: "success"; result: Success }
  | {
      status: "error";
      fieldErrors?: FieldErrors<Values>;
      formError?: FormError;
    };

export type Submit<Values, Success> = (
  values: Values,
) => Promise<SubmissionResult<Values, Success>>;

export interface AuthUiCallbacks {
  onLogin: Submit<LoginValues, SignedIn>;
  onRegister: Submit<RegistrationValues, VerificationPending | SignedIn>;
  onVerifyEmail: Submit<VerifyEmailValues, EmailVerified>;
  onResendVerification: Submit<ForgotPasswordValues, VerificationPending>;
  onForgotPassword: Submit<ForgotPasswordValues, RecoveryRequested>;
  onResetPassword: Submit<ResetPasswordValues, PasswordReset>;
}
