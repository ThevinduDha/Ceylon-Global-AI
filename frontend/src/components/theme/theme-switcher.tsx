"use client";

import { Menu } from "@base-ui/react/menu";
import { Check, Monitor, Moon, Sun } from "lucide-react";
import { useTranslations } from "next-intl";
import { useTheme } from "next-themes";
import { useId, useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";

const options = [
  { value: "light", Icon: Sun },
  { value: "dark", Icon: Moon },
  { value: "system", Icon: Monitor },
] as const;

const subscribe = () => () => {};

export function ThemeSwitcher({ compact = false }: { compact?: boolean }) {
  const t = useTranslations("Appearance");
  const { theme, setTheme } = useTheme();
  const name = useId();
  const ready = useSyncExternalStore(subscribe, () => true, () => false);
  const selected = ready ? options.find(({ value }) => value === theme) : undefined;

  if (compact) {
    const Icon = selected?.Icon ?? Monitor;
    return (
      <Menu.Root modal={false}>
        <Menu.Trigger
          render={<Button variant="ghost" size="icon" />}
          disabled={!ready}
          aria-label={selected ? t("current", { mode: t(selected.value) }) : t("label")}
          className="text-muted-foreground hover:text-foreground aria-expanded:bg-muted"
        >
          <Icon aria-hidden="true" />
        </Menu.Trigger>
        <Menu.Portal>
          <Menu.Positioner align="end" sideOffset={8} collisionPadding={12} className="z-50">
            <Menu.Popup
              aria-label={t("label")}
              className="min-w-36 origin-(--transform-origin) rounded-lg border bg-popover p-1 text-popover-foreground shadow-overlay motion-safe:transition-[opacity,scale] motion-safe:duration-(--motion-overlay) motion-safe:ease-(--ease-out-refined) motion-safe:data-starting-style:scale-[0.98] motion-safe:data-starting-style:opacity-0 motion-safe:data-ending-style:scale-[0.98] motion-safe:data-ending-style:opacity-0"
            >
              <Menu.RadioGroup value={selected?.value} onValueChange={setTheme}>
                {options.map(({ value, Icon }) => (
                  <Menu.RadioItem
                    key={value}
                    value={value}
                    closeOnClick
                    className="grid min-h-11 cursor-pointer grid-cols-[1rem_1fr_1rem] items-center gap-2 rounded-md px-2.5 text-sm outline-none data-highlighted:bg-muted data-highlighted:outline-2 data-highlighted:-outline-offset-2 data-highlighted:outline-ring"
                  >
                    <Icon aria-hidden="true" className="size-4" />
                    <span className="leading-relaxed">{t(value)}</span>
                    <Menu.RadioItemIndicator>
                      <Check aria-hidden="true" className="size-4 text-primary" />
                    </Menu.RadioItemIndicator>
                  </Menu.RadioItem>
                ))}
              </Menu.RadioGroup>
            </Menu.Popup>
          </Menu.Positioner>
        </Menu.Portal>
      </Menu.Root>
    );
  }

  return (
    <fieldset className="min-w-0" disabled={!ready}>
      <legend className="mb-2 text-sm font-medium text-foreground">{t("label")}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map(({ value, Icon }) => (
          <label key={value} className="relative cursor-pointer">
            <input
              className="peer sr-only"
              type="radio"
              name={name}
              value={value}
              checked={ready && theme === value}
              onChange={() => setTheme(value)}
            />
            <span className="motion-control flex min-h-11 items-center gap-2 rounded-md border border-input bg-card px-3 text-sm text-card-foreground peer-checked:border-primary peer-checked:bg-primary peer-checked:text-primary-foreground peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-ring">
              <Icon aria-hidden="true" className="size-4 shrink-0" />
              {t(value)}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
