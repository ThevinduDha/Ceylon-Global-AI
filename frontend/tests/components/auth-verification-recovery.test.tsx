import { render } from "../render-with-intl";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { ForgotPasswordForm } from "@/features/auth/components/forgot-password-form";
import { ResetPasswordForm } from "@/features/auth/components/reset-password-form";
import { VerifyEmailForm } from "@/features/auth/components/verify-email-form";
import type { AuthUiCallbacks } from "@/features/auth/types/auth";

const verifySuccess: AuthUiCallbacks["onVerifyEmail"] = async () => ({
  status: "success",
  result: { kind: "email_verified", destination: "/login" },
});

const resendSuccess: AuthUiCallbacks["onResendVerification"] = async () => ({
  status: "success",
  result: { kind: "verification_pending" },
});

describe("email verification", () => {
  it("requires a code and preserves leading zeros for the callback", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn(verifySuccess);
    render(<VerifyEmailForm showMailpit onSubmit={onSubmit} onResend={resendSuccess} />);
    const inbox = screen.getByRole("link", { name: /open mailpit inbox/i });
    expect(inbox).toHaveAttribute("href", "http://127.0.0.1:54324");
    expect(inbox).toHaveAttribute("target", "_blank");
    expect(inbox).toHaveAttribute("rel", "noopener noreferrer");

    await user.type(screen.getByLabelText("Email address"), "maker@example.com");
    await user.click(screen.getByRole("button", { name: "Verify email" }));
    expect(screen.getByLabelText("Verification code")).toHaveAccessibleDescription(
      "Enter the six-digit code.",
    );

    const code = screen.getByLabelText("Verification code");
    expect(code).toHaveAttribute("type", "text");
    expect(code).toHaveAttribute("inputmode", "numeric");
    expect(code).toHaveAttribute("autocomplete", "one-time-code");
    await user.click(code);
    await user.paste("001204");
    await user.click(screen.getByRole("button", { name: "Verify email" }));
    await waitFor(() =>
      expect(onSubmit).toHaveBeenCalledWith({
        email: "maker@example.com",
        code: "001204",
      }),
    );
    expect(screen.getByText("Email verified")).toBeVisible();
    expect(inbox).not.toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveFocus();
  });

  it("shows invalid or expired code feedback", async () => {
    const user = userEvent.setup();
    render(
      <VerifyEmailForm
        onSubmit={async () => ({
          status: "error",
          formError: {
            code: "invalid_or_expired_code",
            message: "The code is invalid or expired. Request a new code and try again.",
          },
        })}
        onResend={resendSuccess}
      />,
    );

    await user.type(screen.getByLabelText("Email address"), "maker@example.com");
    await user.type(screen.getByLabelText("Verification code"), "123456");
    await user.click(screen.getByRole("button", { name: "Verify email" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "The code is invalid or expired.",
    );
  });

  it("requests a resend and starts an account-neutral cooldown", async () => {
    const user = userEvent.setup();
    const onResend = vi.fn(resendSuccess);
    render(<VerifyEmailForm onSubmit={verifySuccess} onResend={onResend} />);
    expect(screen.queryByRole("link", { name: /open mailpit inbox/i })).not.toBeInTheDocument();

    await user.type(screen.getByLabelText("Email address"), "maker@example.com");
    await user.click(screen.getByRole("button", { name: "Resend code" }));

    await waitFor(() =>
      expect(onResend).toHaveBeenCalledWith({ email: "maker@example.com" }),
    );
    expect(
      screen.getByText(
        "If this email can be registered, we’ll send a new verification code.",
      ),
    ).toBeVisible();
    expect(screen.getByRole("button", { name: "Resend in 60s" })).toBeDisabled();
  });
});

describe("password recovery", () => {
  it("shows the same recovery confirmation regardless of account existence", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn<AuthUiCallbacks["onForgotPassword"]>(async () => ({
      status: "success",
      result: { kind: "recovery_requested", destination: "/reset-password" },
    }));
    const onReset = vi.fn<AuthUiCallbacks["onResetPassword"]>();
    render(<ForgotPasswordForm showMailpit onSubmit={onSubmit} onReset={onReset} />);
    expect(screen.queryByRole("link", { name: /open mailpit inbox/i })).not.toBeInTheDocument();

    await user.type(screen.getByLabelText("Email address"), "unknown@example.com");
    await user.click(screen.getByRole("button", { name: "Send recovery code" }));

    expect(await screen.findByRole("status")).toHaveTextContent(
      "If an account matches this email, we’ll send a recovery code.",
    );
    expect(screen.getByRole("status")).toHaveFocus();
    expect(screen.getByLabelText("Email address")).toHaveValue("unknown@example.com");
    expect(screen.getByLabelText("Recovery code")).toBeVisible();
    expect(screen.getByRole("link", { name: /open mailpit inbox/i })).toBeVisible();
    expect(onReset).not.toHaveBeenCalled();
  });

  it("validates reset confirmation and presents successful completion", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn<AuthUiCallbacks["onResetPassword"]>(async () => ({
      status: "success",
      result: { kind: "password_reset", destination: "/login" },
    }));
    render(<ResetPasswordForm onSubmit={onSubmit} />);
    expect(screen.queryByRole("link", { name: /open mailpit inbox/i })).not.toBeInTheDocument();

    await user.type(screen.getByLabelText("Email address"), "maker@example.com");
    await user.type(screen.getByLabelText("Recovery code"), "000091");
    await user.type(screen.getByLabelText("New password"), "a secure password");
    await user.type(screen.getByLabelText("Confirm new password"), "does not match");
    await user.click(screen.getByRole("button", { name: "Reset password" }));
    expect(screen.getByLabelText("Confirm new password")).toHaveAccessibleDescription(
      "Passwords must match.",
    );
    expect(onSubmit).not.toHaveBeenCalled();

    await user.clear(screen.getByLabelText("Confirm new password"));
    await user.type(screen.getByLabelText("Confirm new password"), "a secure password");
    await user.click(screen.getByRole("button", { name: "Reset password" }));

    await waitFor(() =>
      expect(onSubmit).toHaveBeenCalledWith({
        email: "maker@example.com",
        code: "000091",
        newPassword: "a secure password",
        confirmPassword: "a secure password",
      }),
    );
    expect(screen.getByRole("status")).toHaveTextContent("Password updated");
    expect(screen.getByRole("link", { name: "Return to sign in" })).toHaveAttribute(
      "href",
      "/login",
    );
  });
});
