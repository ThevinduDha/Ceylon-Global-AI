"use server";

import { cookies } from "next/headers";
import { isLocale, localeCookie } from "./locales";

export async function changeLocale(locale: unknown) {
  if (!isLocale(locale)) return false;

  (await cookies()).set(localeCookie, locale, {
    path: "/",
    sameSite: "lax",
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    maxAge: 365 * 24 * 60 * 60,
  });

  return true;
}
