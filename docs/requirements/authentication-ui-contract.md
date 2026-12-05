# Authentication UI handoff for Developer B

**Status** · This handoff includes the [approved post-confirmation transition](../architecture/closed-profile-access-decision.md). The TypeScript examples describe future integration. Existing UI code and synthetic callbacks still need to be aligned.

## Component ownership

Developer B owns presentation, input validation and mock callbacks on assigned authentication UI tasks. Developer A owns route integration, Supabase clients, requests, tokens, cookies, sessions, guards, environment variables, and actual error mapping. The auth UI receives values and typed async callbacks. It needs no Supabase import, network requests, client secrets, real accounts or protected route logic. Keep auth UI work separate from the public landing-page task and branch.

## Fields and validation

| Form | Field and type | Visible label, browser hint and rules |
| --- | --- | --- |
| Registration | `fullName: string` | **Full name** with `autocomplete="name"`. Required. Apply the [canonical full-name rules](../architecture/authentication-data-model.md#canonical-full-name). |
| Registration, login, forgot password, verification and reset | `email: string` | **Email address** with `type="email"` and `autocomplete="email"`. Required. Trim outer whitespace, preserve the entered case for the provider, and check plausible email format. The provider is authoritative. |
| Registration | `password: string` | **Password** with `autocomplete="new-password"`. Required. Follow the approved new-password policy. |
| Registration | `confirmPassword: string` | **Confirm password** with `autocomplete="new-password"`. Required. Must exactly match `password`. |
| Login | `password: string` | **Password** with `autocomplete="current-password"`. Required. Pass unchanged and leave credential validation to Supabase. Keep login compatible with existing passwords when creation rules change. |
| Email verification and recovery reset | `code: string` | **Verification code** on signup or **Recovery code** on reset. Use `autocomplete="one-time-code"`. Required. Keep it as text so leading zeros survive. Trim outer whitespace and use the configured OTP format and length. Use a numeric input hint if Developer A confirms numeric codes. |
| Recovery reset | `newPassword: string`, `confirmPassword: string` | **New password** and **Confirm new password** with `autocomplete="new-password"`. Required. Apply the approved policy and exact confirmation check. |

Propose a minimum of 12 characters for newly set passwords. Allow paste and password managers. Avoid arbitrary composition rules unless chosen in Supabase. Keep passwords exactly as entered, including whitespace. Developer A must confirm provider minimum, maximum and byte-limit behavior, composition rules, and leaked-password protection and match the client validation and displayed guidance to those settings. Use the mock policy for design work. Confirmation is local validation, and adapters exclude it from provider and callback requests. Discard passwords and email codes after the relevant attempt or navigation and keep them out of logs, analytics, profiles and persistent client storage. Account registration has no business fields, phone number, address, or role.

## Proposed TypeScript shapes

```ts
interface LoginValues {
  email: string;
  password: string;
}

interface RegistrationValues {
  fullName: string;
  email: string;
  password: string;
  confirmPassword: string;
}

interface ForgotPasswordValues {
  email: string;
}

interface VerifyEmailValues {
  email: string;
  code: string;
}

interface ResetPasswordValues {
  email: string;
  code: string;
  newPassword: string;
  confirmPassword: string;
}

type FieldErrors<Values> = Partial<Record<keyof Values, string>>;

type FormError = {
  code:
    | "invalid_credentials"
    | "invalid_or_expired_code"
    | "invalid_input"
    | "network_error"
    | "rate_limited"
    | "service_unavailable";
  message: string;
  retryAfterSeconds?: number;
};

type SignedInDestination =
  | "/onboarding"
  | "/dashboard"
  | "/products"
  | "/portfolio"
  | "/settings";

type SignedIn = {
  kind: "authenticated";
  destination: SignedInDestination;
};

type VerificationPending = { kind: "verification_pending" };
type EmailVerified = { kind: "email_verified"; destination: "/login" };
type RecoveryRequested = {
  kind: "recovery_requested";
  destination: "/reset-password";
};
type PasswordReset = { kind: "password_reset"; destination: "/login" };

type SubmissionResult<Values, Success> =
  | { status: "success"; result: Success }
  | { status: "error"; fieldErrors?: FieldErrors<Values>; formError?: FormError };

type SubmissionState<Values, Success> =
  | { status: "idle" }
  | { status: "submitting" }
  | SubmissionResult<Values, Success>;

type Submit<Values, Success> = (
  values: Values,
) => Promise<SubmissionResult<Values, Success>>;

interface AuthUiCallbacks {
  onLogin: Submit<LoginValues, SignedIn>;
  onRegister: Submit<RegistrationValues, VerificationPending>;
  onVerifyEmail: Submit<VerifyEmailValues, EmailVerified>;
  onResendVerification: Submit<ForgotPasswordValues, VerificationPending>;
  onForgotPassword: Submit<ForgotPasswordValues, RecoveryRequested>;
  onResetPassword: Submit<ResetPasswordValues, PasswordReset>;
}

const mockLogin: AuthUiCallbacks["onLogin"] = async () => ({
  status: "success",
  result: { kind: "authenticated", destination: "/onboarding" },
});

const mockRegister: AuthUiCallbacks["onRegister"] = async () => ({
  status: "success",
  result: { kind: "verification_pending" },
});
```

Pass only the callback needed by each component. Mount the same component with mock callbacks that return success, field errors, an error summary, or a delayed result to demonstrate loading. For error results supply at least one actionable field or form error. Do not conflate these UI result types with the FastAPI application error envelope. The integrator maps network and provider outcomes to safe UI messages.

## Submission and accessible presentation

| State | Component behavior |
| --- | --- |
| Idle or invalid locally | Use React Hook Form and Zod where helpful. Keep visible labels and errors linked through `aria-describedby` and set `aria-invalid` on invalid fields. Focus the first invalid field on submit. Preserve input values except where security requires clearing them. |
| Submitting | Disable duplicate submissions, mark the form `aria-busy`, and announce progress politely. Use existing Button loading and state components. Move focus predictably when a new panel appears. |
| Login rejected or email unverified | Show the same generic form error for invalid credentials, missing accounts and unverified email. Example: “We couldn’t sign you in. Check your details or use account help.” Always offer **Forgot password?** to `/forgot-password` and **Verify email** to the verification panel on `/register`. Avoid provider messages or account-status hints. |
| Registration accepted | Show “If this email can be registered, we’ll send a verification code.” Show the separate email and code entry panel and a resend action with cooldown. Return the same public state where feasible for an already registered address. Announce it with a status region and never show a confirmed-account badge until verification succeeds. |
| Recovery accepted | Show “If an account matches this email, we’ll send a recovery code.” Offer a fixed link to `/reset-password`. Ask for email again if it is unavailable in memory. Keep email, code and passwords out of URLs. |
| Network or service error | Use safe retry text and preserve nonsensitive fields. An ambiguous result must not be presented as a definite account change. |
| Rate limit | Show an account-neutral message. Display a retry time only when the adapter provides a safe value. The mock timer is a UI aid, and the real limit is enforced at the provider and application boundaries. |
| Email verification success | Announce that the email is confirmed and prompt for fresh password sign-in at `/login`. Clear the signup OTP. Do not show a signed-in state or navigate to a protected route. |
| Login success | The integration adapter returns the authenticated outcome only after ordinary-session admission and resolves the destination from the protected profile and onboarding flow. Components can present success or hand the result off. Mock destinations remain presentation fixtures. |
| Password reset success | Confirm the update and ask the user to sign in again at `/login`. Invalid or expired codes get safe copy and a recovery link to `/forgot-password`. |

Later UI integration must update the verification success type, synthetic callback, confirmation copy, navigation, and relevant fixtures and tests. Login success remains distinct from email verification and password reset. Align registration validation and later profile input with the canonical name rules. Developer A owns admission, session handling, and profile calls.

Use the [shared design system](../architecture/design-system.md) for layout, form controls, error patterns and responsive behavior. Cover keyboard navigation, focus transitions, and readable layout at 375px, 768px and 1440px. All mock values should be synthetic.
