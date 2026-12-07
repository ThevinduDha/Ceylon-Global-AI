import { render as renderComponent } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import type { ReactElement } from "react";
import en from "@/i18n/messages/en.json";
import si from "@/i18n/messages/si.json";
import ta from "@/i18n/messages/ta.json";
import type { Locale } from "@/i18n/locales";

const catalogs = { en, si, ta };

export function render(component: ReactElement, locale: Locale = "en") {
  return renderComponent(
    <NextIntlClientProvider locale={locale} messages={catalogs[locale]} timeZone="UTC">
      {component}
    </NextIntlClientProvider>,
  );
}
