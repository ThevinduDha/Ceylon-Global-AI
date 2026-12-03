import { z } from "zod";

export const NEW_PASSWORD_MIN_LENGTH = 12;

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
  .min(
    NEW_PASSWORD_MIN_LENGTH,
    `Use at least ${NEW_PASSWORD_MIN_LENGTH} characters.`,
  );

export const loginSchema = z.object({
  email: requiredEmail,
  password: z.string().min(1, "Enter your password."),
});

export const registrationSchema = z
  .object({
    fullName: z
      .string()
      .refine((value) => value.trim().length > 0, "Enter your full name.")
      .refine(
        (value) => [...value.trim()].length <= 100,
        "Full name must be 100 characters or fewer.",
      ),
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
  code: z
    .string()
    .refine((value) => value.trim().length > 0, "Enter your verification code."),
});

export const resetPasswordSchema = z
  .object({
    email: requiredEmail,
    code: z
      .string()
      .refine((value) => value.trim().length > 0, "Enter your recovery code."),
    newPassword: requiredNewPassword,
    confirmPassword: z.string().min(1, "Confirm your new password."),
  })
  .refine((values) => values.newPassword === values.confirmPassword, {
    message: "Passwords must match.",
    path: ["confirmPassword"],
  });
