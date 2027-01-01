import assert from "node:assert/strict";
import { chromium } from "@playwright/test";
import { mkdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fits, frontend, guard, loadFixtures, login, origin, output, report } from "./local-demo.mjs";

guard();
const fixtures = loadFixtures();
assert.ok(fixtures.phase3Complete, "Run the real marketplace acceptance first.");
const catalogues = Object.fromEntries(["en", "si", "ta"].map(locale => [locale,
  JSON.parse(readFileSync(path.join(frontend, "src/i18n/messages/" + locale + ".json"), "utf8"))]));
const native = { en: "English", si: "සිංහල", ta: "தமிழ்" };
const directory = path.join(output, "ui"); mkdirSync(directory, { recursive: true });
const browser = await chromium.launch();
const checks = [];
let stage = "startup";

async function chooseLanguage(page, current, next) {
  if (current !== next) {
    const trigger = page.getByRole("button", { name: catalogues[current].Navigation.language, exact: true });
    await trigger.focus(); await page.keyboard.press("Enter");
    await page.getByRole("menuitemradio", { name: native[next], exact: true }).focus();
    await page.keyboard.press("Enter");
    await page.waitForFunction(locale => document.documentElement.lang === locale, next, { timeout: 120000 });
    const cookie = (await page.context().cookies()).find(item => item.name === "ceylon-locale");
    assert.equal(cookie?.value, next);
  }
  await page.reload({ timeout: 120000 });
  assert.equal(await page.locator("html").getAttribute("lang"), next);
}

async function chooseTheme(page, locale, theme) {
  const selected = await page.evaluate(() => localStorage.getItem("ceylon-theme") ?? "dark");
  assert.ok(["light", "dark", "system"].includes(selected));
  const t = catalogues[locale].Appearance;
  const trigger = page.getByRole("button", { name: t.current.replace("{mode}", t[selected]), exact: true });
  await trigger.focus(); await page.keyboard.press("Enter");
  await page.getByRole("menuitemradio", { name: t[theme], exact: true }).focus();
  await page.keyboard.press("Enter");
  await page.waitForFunction(mode => localStorage.getItem("ceylon-theme") === mode, theme);
  if (theme !== "system") await page.waitForFunction(mode => document.documentElement.dataset.theme === mode, theme);
}

async function ready(page, role, locale) {
  await page.getByRole("heading", { level: 1 }).first().waitFor({ timeout: 120000 });
  if (role === "artisan") await page.getByText(fixtures.products.tea.name, { exact: true }).first().waitFor({ timeout: 120000 });
  else if (role === "buyer") await page.getByText(fixtures.orders[0].reference, { exact: true }).waitFor({ timeout: 120000 });
  else await page.getByRole("table", { name: catalogues[locale].ActorDashboard.quality, exact: true }).waitFor({ timeout: 120000 });
  assert.equal(await page.locator("[data-workspace-actor]").getAttribute("data-workspace-actor"), role);
}

try {
  for (const [role, account, route] of [["artisan", fixtures.accounts.multi, "/products"],
    ["buyer", fixtures.accounts.buyer, "/buyer/dashboard?view=orders"],
    ["operator", fixtures.accounts.operator, "/operator/dashboard?view=evidence"]]) {
    const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, reducedMotion: "reduce", colorScheme: "light" });
    const page = await context.newPage();
    const errors = []; page.on("pageerror", error => errors.push(error.name));
    stage = role + " password sign-in"; await login(page, account);
    await page.goto(origin + route, { timeout: 120000 }); await ready(page, role, "en");
    stage = role + " system preference";
    await chooseTheme(page, "en", "system");
    for (const scheme of ["dark", "light"]) {
      await page.emulateMedia({ colorScheme: scheme });
      await page.waitForFunction(mode => document.documentElement.dataset.theme === mode, scheme);
    }
    checks.push({ role, case: "system theme follows OS preference", passed: true });
    let current = "en";
    for (const locale of ["en", "si", "ta"]) {
      stage = role + " " + locale + " language preference";
      await chooseLanguage(page, current, locale); current = locale;
      await ready(page, role, locale);
      for (const theme of ["light", "dark"]) {
        stage = role + " " + locale + " " + theme;
        await page.setViewportSize({ width: 1440, height: 1000 });
        await chooseTheme(page, locale, theme);
        await page.reload({ timeout: 120000 }); await ready(page, role, locale);
        assert.equal(await page.locator("html").getAttribute("data-theme"), theme);
        const skip = page.getByRole("link", { name: catalogues[locale].Accessibility.skip, exact: true });
        await skip.focus();
        assert.ok(await skip.evaluate(element => parseFloat(getComputedStyle(element).outlineWidth) > 0));
        await page.keyboard.press("Enter");
        assert.equal(await page.evaluate(() => document.activeElement.id), "workspace-content");
        assert.ok(await page.evaluate(() => matchMedia("(prefers-reduced-motion: reduce)").matches));
        for (const width of [375, 768, 1440, 1920]) {
          await page.setViewportSize({ width, height: 1000 }); await fits(page);
          if (width === 375 || (width === 1440 && locale === "en")) {
            await page.evaluate(() => scrollTo(0, 0));
            await page.screenshot({ path: path.join(directory, `${role}-${locale}-${theme}-${width}.png`), fullPage: true,
              animations: "disabled", timeout: 45000 });
          }
        }
        assert.deepEqual(errors, []);
        checks.push({ role, locale, theme, persisted: true, keyboard_skip_and_menus: true,
          reduced_motion: true, viewports: [375, 768, 1440, 1920], uncaught_errors: 0 });
        console.log(`PASS ${role} ${locale} ${theme}: persisted preferences, keyboard and four widths.`);
      }
    }
    await chooseLanguage(page, current, "en");
    if (role === "buyer") {
      await page.goto(origin + "/buyer/dashboard?view=saved", { timeout: 120000 });
      await page.getByText(catalogues.en.ActorDashboard.emptySaved, { exact: true }).waitFor({ timeout: 120000 });
      checks.push({ role, case: "actual empty saved collection", passed: true });
    }
    await context.close();
  }
  report("phase-07-ui", checks);
  console.log("PASS three-actor, three-language, light/dark matrix at 72 viewport combinations.");
} catch (error) {
  report("phase-07-ui-failed", [...checks, { stage, failure: error.message.split("\n")[0] }]);
  console.error("Live UI acceptance stopped at " + stage + ": " + error.message.split("\n")[0]); process.exitCode = 1;
} finally { await browser.close(); }
