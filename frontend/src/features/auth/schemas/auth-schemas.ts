import { z } from "zod";

export const NEW_PASSWORD_MIN_LENGTH = 12;
export const RESEND_SECONDS = 60;
const nameEdges = /^[\u0009-\u000d\u0020\u0085\u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000]+|[\u0009-\u000d\u0020\u0085\u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000]+$/gu;
export const canonicalName = (value: string) => value.replace(nameEdges, "");
export const fullNameSchema = z.string().transform(canonicalName).refine(
  (name) => [...name].length >= 1 && [...name].length <= 100 && !/[\u0000\ud800-\udfff]/u.test(name),
  "Enter a valid full name of 1 to 100 characters.",
);
const codeSchema = z.string().refine((code) => /^[0-9]{6}$/.test(code.trim()), "Enter the six-digit code.");

const requiredEmail = z
  .string()
  .refine((value) => value.trim().length > 0, "Enter your email address.")
  .refine(
    (value) => z.email().safeParse(value.trim()).success,
    "Enter a valid email address.",
  );

const requiredNewPassword = z
  .string()
  .min(1, "Enter a password.")
  .refine((password) => [...password].length >= NEW_PASSWORD_MIN_LENGTH,
    `Use at least ${NEW_PASSWORD_MIN_LENGTH} characters.`,
  ).refine((password) => new TextEncoder().encode(password).length <= 72 && !/[\u0000\ud800-\udfff]/u.test(password), "Use a valid password of no more than 72 UTF-8 bytes.");

export const loginSchema = z.object({
  email: requiredEmail,
  password: z.string().min(1, "Enter your password."),
});

export const registrationSchema = z
  .object({
    fullName: fullNameSchema,
    email: requiredEmail,
    password: requiredNewPassword,
    confirmPassword: z.string().min(1, "Confirm your password."),
  })
  .refine((values) => values.password === values.confirmPassword, {
    message: "Passwords must match.",
    path: ["confirmPassword"],
  });

export const forgotPasswordSchema = z.object({ email: requiredEmail });

export const verifyEmailSchema = z.object({
  email: requiredEmail,
  code: codeSchema,
});

export const resetPasswordSchema = z
  .object({
    email: requiredEmail,
    code: codeSchema,
    newPassword: requiredNewPassword,
    confirmPassword: z.string().min(1, "Confirm your new password."),
  })
  .refine((values) => values.newPassword === values.confirmPassword, {
    message: "Passwords must match.",
    path: ["confirmPassword"],
  });
