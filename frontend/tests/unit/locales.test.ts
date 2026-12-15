import { createTranslator } from "next-intl";
import type { ReactNode } from "react";
import { describe, expect, it } from "vitest";
import { locales, resolveLocale } from "@/i18n/locales";
import en from "@/i18n/messages/en.json";
import si from "@/i18n/messages/si.json";
import ta from "@/i18n/messages/ta.json";

function flatten(node: Record<string, unknown>, prefix = ""): [string, string][] {
  return Object.entries(node).flatMap(([key, value]) => {
    const path = prefix + key;
    if (typeof value === "string") return [[path, value]];
    if (value && typeof value === "object" && !Array.isArray(value)) {
      return flatten(value as Record<string, unknown>, path + ".");
    }
    throw new Error("Invalid catalog entry " + path);
  });
}

const placeholders = (message: string) =>
  Array.from(message.matchAll(/\{\s*(\w+)[^}]*\}|<(\w+)>/g), (match) => match[1] ?? match[2]).sort();

const sharedLiterals = new Map([
  ["Showcase.platform", "Ceylon Global AI"],
  ["Showcase.contact.facebook", "Facebook"],
  ["Showcase.contact.instagram", "Instagram"],
  ["ExportConsultant.history.item", "{date} · {language}"],
]);

describe("locale contract", () => {
  it.each(locales)("accepts %s", (locale) => expect(resolveLocale(locale)).toBe(locale));
  it.each([undefined, null, "", "fr", "SI", "ta-LK", "../en", 1])("falls back for %s", (value) => {
    expect(resolveLocale(value)).toBe("en");
  });
  it.each([["si", si], ["ta", ta]] as const)("matches all English keys and ICU placeholders in %s", (locale, messages) => {
    const reference = new Map(flatten(en));
    const translated = new Map(flatten(messages));
    expect([...translated.keys()].sort()).toEqual([...reference.keys()].sort());
    for (const [key, message] of translated) {
      expect(message.trim(), key).not.toBe("");
      const expected = reference.get(key)!;
      expect(placeholders(message), key).toEqual(placeholders(expected));
      const shared = sharedLiterals.get(key);
      if (shared !== undefined) {
        expect(expected, key).toBe(shared);
        expect(message, key).toBe(shared);
      } else if (key !== "Metadata.root.title" && key !== "Landing.footer.copyright") {
        expect(message, key).not.toBe(expected);
      }
      const values = Object.fromEntries(placeholders(message).map((name) => [name, name === "highlight" ? (value: ReactNode) => value : 12]));
      const t = createTranslator({ locale, messages: { entry: message }, onError: (error) => { throw error; } });
      expect(t.rich("entry", values), key).toBeTruthy();
    }
  });
});
