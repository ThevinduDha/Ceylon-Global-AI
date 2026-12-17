import { resolve } from "node:path";
import type { Locator, Page } from "@playwright/test";

export async function captureFinalPolish(page: Page, name: string, section?: Locator, flag = "CEYLON_FINAL_POLISH_CAPTURE") {
  if (process.env[flag] !== "1") return;
  await page.evaluate(() => document.fonts.ready);
  const options = {
    path: resolve(process.cwd(), "../docs/architecture/assets/phase-12-6d-final-visual-polish", name + ".png"),
    animations: "disabled" as const,
    style: "nextjs-portal { visibility: hidden; }",
  };
  if (section) await section.screenshot(options);
  else await page.screenshot(options);
}
