import { expect, test } from "@playwright/test";
import en from "../../src/i18n/messages/en.json";

const { Design: design, Navigation: navigation } = en;

test("shared preview controls preserve keyboard focus and accessible data", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/design-system");
  await expect(page.getByRole("link", { name: design.browseData })).toHaveCSS("border-color", "rgb(105, 126, 145)");
  const trigger = page.getByRole("button", { name: design.dialog.open });
  await trigger.press("Enter");
  const dialog = page.getByRole("dialog", { name: design.dialog.title });
  await expect(dialog).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(trigger).toBeFocused();
  await expect(trigger).toHaveCSS("outline-width", "2px");

  await page.keyboard.press("Tab");
  const help = page.getByRole("button", { name: design.tooltip.label });
  await expect(help).toBeFocused();
  await expect(help).toHaveCSS("border-color", "rgb(105, 126, 145)");
  await expect(page.getByRole("tooltip")).toHaveText(design.tooltip.detail);
  await expect(help).toHaveAccessibleDescription(design.tooltip.detail);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("tooltip")).toBeHidden();
  await expect(help).toBeFocused();

  const form = page.locator("#controls");
  await form.getByRole("button", { name: design.form.validate }).press("Enter");
  const studio = form.getByRole("textbox", { name: design.form.studio });
  await expect(studio).toBeFocused();
  await expect(studio).toHaveAccessibleDescription(design.form.error);
  await studio.fill("Fictional studio");
  const market = form.getByRole("combobox", { name: design.form.market });
  await market.press("Enter");
  await expect(page.getByRole("listbox")).toBeVisible();
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await expect(market.locator("[data-slot=select-value]")).toHaveText(design.form.canada);

  const choices = page.getByRole("tablist", { name: design.data.title });
  const chart = choices.getByRole("tab", { name: design.data.chart });
  const table = choices.getByRole("tab", { name: design.data.table });
  await expect(chart).toHaveAttribute("aria-selected", "true");
  await chart.press("ArrowRight");
  await expect(table).toBeFocused();
  await table.press("Enter");
  const rows = page.getByRole("table", { name: design.data.count }).getByRole("row");
  await expect(rows).toHaveCount(6);
  await expect(rows.nth(1)).toContainText(design.data.series.batik);
  await expect(rows.nth(1)).toContainText("80");
});

test("shared motion timings resolve normally and the same states remain available with reduced motion", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/design-system");
  const spinner = page.getByRole("button", { name: design.saving }).locator("svg");
  const chartMark = page.locator(".motion-chart-enter").first();
  const language = page.getByRole("button", { name: navigation.language });
  await expect(spinner).toHaveCSS("animation-duration", "1s");
  await expect(chartMark).toHaveCSS("animation-duration", "0.2s");
  await language.press("Enter");
  const menu = page.getByRole("menu", { name: navigation.language });
  await expect(menu).toBeVisible();
  await expect(menu).toHaveCSS("transition-duration", "0.18s, 0.18s");
  await page.keyboard.press("Escape");
  await expect(language).toBeFocused();

  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(spinner).toHaveCSS("animation-name", "none");
  await expect(chartMark).toHaveCSS("animation-name", "none");
  await expect(page.getByRole("figure", { name: design.data.count })).toBeVisible();
  await language.press("Enter");
  await expect(menu).toBeVisible();
  expect(await menu.evaluate((item) => Number.parseFloat(getComputedStyle(item).transitionDuration))).toBeLessThan(0.001);
});
