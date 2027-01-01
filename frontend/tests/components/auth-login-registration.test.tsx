import tamil from "@/i18n/messages/ta.json";
import sinhala from "@/i18n/messages/si.json";
import english from "@/i18n/messages/en.json";
import { render } from "../render-with-intl";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { NextIntlClientProvider } from "next-intl";

import { LoginForm } from "@/features/auth/components/login-form";
import { RegistrationFlow } from "@/features/auth/components/registration-flow";
import type { AuthUiCallbacks } from "@/features/auth/types/auth";

const loginSuccess: AuthUiCallbacks["onLogin"] = async () => ({
  status: "success",
  result: { kind: "authenticated", destination: "/onboarding" },
});

describe("login form", () => {
  it.each(["artisan", "buyer", "operator"] as const)("uses the correct account links for %s", (portal) => {
    render(<LoginForm onSubmit={loginSuccess} portal={portal} />);
    expect(screen.getByRole("link", { name: "Forgot password?" })).toHaveAttribute("href", "/forgot-password");
    const registration = screen.queryByRole("link", { name: "Create an account" });
    if (portal === "operator") {
      expect(registration).toBeNull();
      expect(document.querySelector('a[href="/verify-email"]')).toBeNull();
    } else {
      expect(registration).toHaveAttribute("href", `/register/${portal}`);
    }
  });

  it("validates required fields and an invalid email before invoking the callback", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn(loginSuccess);
    render(<LoginForm onSubmit={onSubmit} />);

    await user.click(screen.getByRole("button", { name: "Sign in" }));
    await waitFor(() => expect(screen.getByLabelText("Email address")).toHaveFocus());
    expect(screen.getByLabelText("Email address")).toHaveAccessibleDescription(
      "Enter your email address.",
    );

    await user.type(screen.getByLabelText("Email address"), "not-an-email");
    await user.type(screen.getByLabelText("Password"), "existing password");
    await user.click(screen.getByRole("button", { name: "Sign in" }));

    expect(screen.getByLabelText("Email address")).toHaveAccessibleDescription(
      "Enter a valid email address.",
    );
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("toggles password visibility with an accessible pressed state", async () => {
    const user = userEvent.setup();
    render(<LoginForm onSubmit={loginSuccess} />);

    const password = screen.getByLabelText("Password");
    const toggle = screen.getByRole("button", { name: "Show password" });
    expect(password).toHaveAttribute("type", "password");
    expect(toggle).toHaveAttribute("aria-pressed", "false");

    await user.click(toggle);
    expect(password).toHaveAttribute("type", "text");
    expect(screen.getByRole("button", { name: "Hide password" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  });

  it("normalizes only email whitespace and invokes the typed callback", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn(async () => ({
      status: "success" as const,
      result: { kind: "authenticated" as const, destination: "/dashboard" as const },
    }));
    render(<LoginForm onSubmit={onSubmit} />);

    await user.type(screen.getByLabelText("Email address"), "  Maker@Example.COM  ");
    await user.type(screen.getByLabelText("Password"), " password with spaces ");
    await user.click(screen.getByRole("button", { name: "Sign in" }));

    await waitFor(() =>
      expect(onSubmit).toHaveBeenCalledWith({
        email: "Maker@Example.COM",
        password: " password with spaces ",
      }),
    );
    expect(screen.getByText("Sign-in complete")).toBeVisible();
  });

  it("disables duplicate submission while loading", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn(
      () => new Promise<Awaited<ReturnType<AuthUiCallbacks["onLogin"]>>>(() => undefined),
    );
    render(<LoginForm onSubmit={onSubmit} />);

    await user.type(screen.getByLabelText("Email address"), "maker@example.com");
    await user.type(screen.getByLabelText("Password"), "existing password");
    await user.click(screen.getByRole("button", { name: "Sign in" }));

    const submit = screen.getByRole("button", { name: "Signing in…" });
    expect(submit).toBeDisabled();
    expect(submit.closest("form")).toHaveAttribute("aria-busy", "true");
    await user.click(submit);
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it("presents a generic authentication failure without account-status detail", async () => {
    const user = userEvent.setup();
    render(
      <LoginForm
        onSubmit={async () => ({
          status: "error",
          formError: {
            code: "invalid_credentials",
            message: "Couldn’t sign in. Check your details or use account help.",
          },
        })}
      />,
    );

    await user.type(screen.getByLabelText("Email address"), "maker@example.com");
    await user.type(screen.getByLabelText("Password"), "wrong password");
    await user.click(screen.getByRole("button", { name: "Sign in" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Couldn’t sign in. Check your details or use account help.",
    );
  });
});

describe("registration flow", () => {
  const verificationSuccess: AuthUiCallbacks["onVerifyEmail"] = async () => ({
    status: "success",
    result: { kind: "email_verified", destination: "/login" },
  });
  const resendSuccess: AuthUiCallbacks["onResendVerification"] = async () => ({
    status: "success",
    result: { kind: "verification_pending" },
  });

  it("discards a displayed signup OTP step when password demo mode becomes active", async () => {
    const user = userEvent.setup();
    const props = {
      onRegister: vi.fn<AuthUiCallbacks["onRegister"]>(async () => ({
        status: "success", result: { kind: "verification_pending" },
      })),
      onVerifyEmail: vi.fn(verificationSuccess),
      onResendVerification: vi.fn(resendSuccess),
    };
    const { rerender } = render(<RegistrationFlow {...props} />);
    await user.type(screen.getByLabelText("Full name"), "Fictional Maker");
    await user.type(screen.getByLabelText("Email address"), "maker@example.test");
    await user.type(screen.getByLabelText("Password"), "a secure password");
    await user.type(screen.getByLabelText("Confirm password"), "a secure password");
    await user.click(screen.getByRole("button", { name: "Create account" }));
    expect(await screen.findByRole("heading", { name: english.Auth.verify.title })).toBeVisible();

    rerender(<NextIntlClientProvider locale="en" messages={english} timeZone="UTC">
      <RegistrationFlow {...props} passwordSignup />
    </NextIntlClientProvider>);

    expect(screen.queryByRole("heading", { name: english.Auth.verify.title })).toBeNull();
    expect(screen.getByLabelText("Full name")).toBeVisible();
    expect(document.querySelector('a[href="/verify-email"]')).toBeNull();
    expect(props.onVerifyEmail).not.toHaveBeenCalled();
    expect(props.onResendVerification).not.toHaveBeenCalled();
  });

  it.each([["en", english], ["si", sinhala], ["ta", tamil]] as const)("hides registration verification links in %s password signup", (locale, messages) => {
    const { unmount } = render(<RegistrationFlow passwordSignup onRegister={vi.fn()}
      onVerifyEmail={verificationSuccess} onResendVerification={resendSuccess} />, locale);
    expect(screen.getByLabelText(messages.Auth.fullName)).toBeVisible();
    expect(screen.getByLabelText(messages.Auth.email)).toBeVisible();
    expect(screen.getByLabelText(messages.Auth.password, { exact: true })).toBeVisible();
    expect(screen.getByLabelText(messages.Auth.confirmPassword)).toBeVisible();
    expect(document.querySelector('a[href="/verify-email"]')).toBeNull();
    expect(screen.queryByText(messages.Auth.verificationPending)).toBeNull();
    unmount();
    render(<LoginForm onSubmit={loginSuccess} passwordSignup />, locale);
    expect(document.querySelector('a[href="/verify-email"]')).toBeNull();
    expect(document.querySelector('a[href="/forgot-password"]')).not.toBeNull();
  });

  it("enforces the approved password length and exact confirmation", async () => {
    const user = userEvent.setup();
    const onRegister = vi.fn(async () => ({
      status: "success" as const,
      result: { kind: "verification_pending" as const },
    }));
    render(
      <RegistrationFlow
        onRegister={onRegister}
        onVerifyEmail={verificationSuccess}
        onResendVerification={resendSuccess}
      />,
    );

    await user.type(screen.getByLabelText("Full name"), "කුමුදු පෙරේරා");
    await user.type(screen.getByLabelText("Email address"), "maker@example.com");
    await user.type(screen.getByLabelText("Password"), "short");
    await user.type(screen.getByLabelText("Confirm password"), "different");
    await user.click(screen.getByRole("button", { name: "Create account" }));

    expect(screen.getByLabelText("Password")).toHaveAccessibleDescription(
      expect.stringContaining("Use at least 12 characters."),
    );
    expect(screen.getByLabelText("Confirm password")).toHaveAccessibleDescription(
      "Passwords must match.",
    );
    expect(onRegister).not.toHaveBeenCalled();
  });

  it("submits normalized profile values and moves to verification", async () => {
    const user = userEvent.setup();
    const onRegister = vi.fn(async () => ({
      status: "success" as const,
      result: { kind: "verification_pending" as const },
    }));
    render(
      <RegistrationFlow
        onRegister={onRegister}
        onVerifyEmail={verificationSuccess}
        onResendVerification={resendSuccess}
      />,
    );

    await user.type(screen.getByLabelText("Full name"), "  අමා පෙරේරා  ");
    await user.type(screen.getByLabelText("Email address"), "  Maker@Example.com  ");
    await user.type(screen.getByLabelText("Password"), "a secure password");
    await user.type(screen.getByLabelText("Confirm password"), "a secure password");
    await user.click(screen.getByRole("button", { name: "Create account" }));

    await waitFor(() =>
      expect(onRegister).toHaveBeenCalledWith({
        fullName: "අමා පෙරේරා",
        email: "Maker@Example.com",
        password: "a secure password",
        confirmPassword: "a secure password",
      }),
    );
    expect(
      screen.getByText(
        "If this email can be registered, we’ll send a verification code.",
      ),
    ).toBeVisible();
    expect(screen.getByText("If this email can be registered, we’ll send a verification code.").closest('[role="status"]')).toHaveFocus();
    expect(screen.getByLabelText("Email address")).toHaveValue("Maker@Example.com");
    expect(screen.getByRole("button", { name: "Resend in 60s" })).toBeDisabled();
  });
});


it("renders Tamil validation for an empty login submission", async () => {
  const user = userEvent.setup();
  const onSubmit = vi.fn();
  render(<LoginForm onSubmit={onSubmit} />, "ta");
  await user.click(screen.getByRole("button", { name: tamil.Auth.login.title }));
  expect(screen.getByLabelText(tamil.Auth.email)).toHaveAccessibleDescription(tamil.Validation.emailRequired);
  expect(onSubmit).not.toHaveBeenCalled();
});

it("shows the localized progress label during a Tamil login submission", async () => {
  const user = userEvent.setup();
  const onSubmit = vi.fn<AuthUiCallbacks["onLogin"]>(() => new Promise(() => undefined));
  render(<LoginForm onSubmit={onSubmit} />, "ta");
  await user.type(screen.getByLabelText(tamil.Auth.email), "maker@example.test");
  await user.type(screen.getByLabelText(tamil.Auth.password), "synthetic password");
  await user.click(screen.getByRole("button", { name: tamil.Auth.login.title }));
  expect(screen.getByRole("button", { name: tamil.Auth.signingIn })).toBeDisabled();
});
