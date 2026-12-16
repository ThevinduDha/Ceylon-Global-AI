"use client";

import { Menu } from "@base-ui/react/menu";
import { Check, Languages } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { changeLocale } from "@/i18n/change-locale";
import { isLocale, locales } from "@/i18n/locales";

const names = { en: "English", si: "සිංහල", ta: "தமிழ்" };

export function LanguageSwitcher() {
  const locale = useLocale();
  const t = useTranslations("Navigation");
  const [pending, startTransition] = useTransition();
  const [failed, setFailed] = useState(false);

  function select(value: unknown) {
    if (pending || !isLocale(value) || value === locale) return;
    setFailed(false);
    startTransition(async () => {
      try {
        setFailed(!(await changeLocale(value)));
      } catch {
        setFailed(true);
      }
    });
  }

  return (
    <Menu.Root modal={false}>
      <Menu.Trigger
        render={<Button variant="ghost" size="icon" />}
        aria-label={t("language")}
        aria-busy={pending}
        className="text-muted-foreground hover:text-foreground aria-expanded:bg-muted"
      >
        <Languages aria-hidden="true" />
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Positioner align="end" sideOffset={8} collisionPadding={12} className="z-50">
          <Menu.Popup aria-label={t("language")} className="min-w-36 origin-(--transform-origin) rounded-lg border bg-popover p-1 text-popover-foreground shadow-overlay motion-menu">
            <Menu.RadioGroup value={locale} onValueChange={select}>
              {locales.map((value) => (
                <Menu.RadioItem
                  key={value}
                  value={value}
                  closeOnClick
                  disabled={pending}
                  className="grid min-h-11 cursor-pointer grid-cols-[1fr_1rem] items-center gap-3 rounded-md px-3 text-sm outline-none data-highlighted:bg-muted data-highlighted:outline-2 data-highlighted:-outline-offset-2 data-highlighted:outline-ring"
                >
                  <span lang={value}>{names[value]}</span>
                  <Menu.RadioItemIndicator><Check aria-hidden="true" className="size-4 text-primary" /></Menu.RadioItemIndicator>
                </Menu.RadioItem>
              ))}
            </Menu.RadioGroup>
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
      <span role="status" className="sr-only">{failed ? t("languageError") : ""}</span>
    </Menu.Root>
  );
}
