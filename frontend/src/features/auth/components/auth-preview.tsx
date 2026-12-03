"use client";

import { FlaskConical } from "lucide-react";
import { useMemo, useState } from "react";

import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import { AuthShell } from "./auth-shell";
import { ForgotPasswordForm } from "./forgot-password-form";
import { LoginForm } from "./login-form";
import { RegistrationFlow } from "./registration-flow";
import { ResetPasswordForm } from "./reset-password-form";
import { VerifyEmailForm } from "./verify-email-form";
import {
  createAuthPreviewCallbacks,
  previewScenarioLabels,
  type AuthPreviewScenario,
} from "@/features/auth/mocks/auth-preview-callbacks";

type AuthPreviewScreen =
  | "login"
  | "register"
  | "verify"
  | "forgot"
  | "reset";

const screens: Record<
  AuthPreviewScreen,
  { label: string; title: string; description: string; eyebrow: string }
> = {
  login: {
    label: "Login",
    title: "Welcome back",
    description: "Sign in to continue building your path from local craft to global markets.",
    eyebrow: "Secure account access",
  },
  register: {
    label: "Register",
    title: "Create your account",
    description: "Start with your account details. Business and product information come later.",
    eyebrow: "Join Ceylon Global AI",
  },
  verify: {
    label: "Verify email",
    title: "Verify your email",
    description: "Enter the code sent to your email address to finish account verification.",
    eyebrow: "One more step",
  },
  forgot: {
    label: "Forgot password",
    title: "Recover your account",
    description: "Enter your email address and we’ll send recovery instructions when possible.",
    eyebrow: "Account help",
  },
  reset: {
    label: "Reset password",
    title: "Choose a new password",
    description: "Use the recovery code from your email and set a new password for your account.",
    eyebrow: "Secure password reset",
  },
};

const scenarios = Object.keys(previewScenarioLabels) as AuthPreviewScenario[];

export function AuthPreview() {
  const [screen, setScreen] = useState<AuthPreviewScreen>("login");
  const [scenario, setScenario] = useState<AuthPreviewScenario>("success");
  const callbacks = useMemo(
    () => createAuthPreviewCallbacks(scenario),
    [scenario],
  );
  const copy = screens[screen];
  const formKey = `${screen}-${scenario}`;

  const previewControls = (
    <aside
      aria-label="Authentication UI preview controls"
      className="mb-5 rounded-xl border border-warning/30 bg-warning-soft p-4"
    >
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <Badge variant="outline" className="border-warning/40 text-warning">
          <FlaskConical aria-hidden="true" />
          UI preview only
        </Badge>
        <p className="text-xs text-muted-foreground">
          Synthetic callbacks only. No account, session, or network request is created.
        </p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="grid gap-1.5">
          <Label htmlFor="preview-screen">Screen</Label>
          <select
            id="preview-screen"
            value={screen}
            onChange={(event) => setScreen(event.target.value as AuthPreviewScreen)}
            className="h-11 w-full rounded-lg border border-input bg-card px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            {(Object.keys(screens) as AuthPreviewScreen[]).map((value) => (
              <option key={value} value={value}>
                {screens[value].label}
              </option>
            ))}
          </select>
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="preview-scenario">Mock response</Label>
          <select
            id="preview-scenario"
            value={scenario}
            onChange={(event) =>
              setScenario(event.target.value as AuthPreviewScenario)
            }
            className="h-11 w-full rounded-lg border border-input bg-card px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            {scenarios.map((value) => (
              <option key={value} value={value}>
                {previewScenarioLabels[value]}
              </option>
            ))}
          </select>
        </div>
      </div>
    </aside>
  );

  return (
    <AuthShell {...copy} previewControls={previewControls}>
      <div key={formKey}>
        {screen === "login" && <LoginForm onSubmit={callbacks.onLogin} />}
        {screen === "register" && (
          <RegistrationFlow
            onRegister={callbacks.onRegister}
            onVerifyEmail={callbacks.onVerifyEmail}
            onResendVerification={callbacks.onResendVerification}
          />
        )}
        {screen === "verify" && (
          <VerifyEmailForm
            onSubmit={callbacks.onVerifyEmail}
            onResend={callbacks.onResendVerification}
          />
        )}
        {screen === "forgot" && (
          <ForgotPasswordForm onSubmit={callbacks.onForgotPassword} />
        )}
        {screen === "reset" && (
          <ResetPasswordForm onSubmit={callbacks.onResetPassword} />
        )}
      </div>
    </AuthShell>
  );
}
