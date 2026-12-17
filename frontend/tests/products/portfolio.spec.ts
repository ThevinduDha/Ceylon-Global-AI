import { expect, test, type Page } from "@playwright/test";
import en from "../../src/i18n/messages/en.json";
import si from "../../src/i18n/messages/si.json";
import ta from "../../src/i18n/messages/ta.json";

test.skip(!process.env.CEYLON_PORTFOLIO_EMAIL_A, "Requires separate local portfolio fixtures");
const screenshots = "tests/products/test-results/portfolio";

async function signIn(page: Page, owner: "A" | "B") {
  const email = process.env["CEYLON_PORTFOLIO_EMAIL_" + owner];
  const password = process.env["CEYLON_PORTFOLIO_PASSWORD_" + owner];
  if (!email || !/^portfolio-verify-[0-9a-f]{32}@example\.test$/.test(email) || !password) {
    throw new Error("Dedicated local fixture unavailable");
  }
  await page.goto("/login");
  try {
    await page.getByLabel(en.Auth.email, { exact: true }).fill(email);
    await page.getByLabel(en.Auth.password, { exact: true }).fill(password);
  } catch { throw new Error("Disposable login fields unavailable"); }
  await page.getByRole("button", { name: en.Auth.login.title, exact: true }).click();
  await expect(page).toHaveURL(/dashboard$/);
}

async function capture(page: Page, name: string) {
  await page.locator("main img").evaluateAll(async (elements) => {
    await Promise.all(elements.filter((element) => {
      const bounds = element.getBoundingClientRect();
      return bounds.top < innerHeight && bounds.bottom > 0;
    }).map((element) => (element as HTMLImageElement).decode().catch(() => undefined)));
  });
  await page.screenshot({ path: screenshots + "/" + name + ".png", fullPage: true,
    animations: "disabled", style: "nextjs-portal { visibility: hidden }" });
}

async function fit(page: Page) {
  expect(await page.locator("html").evaluate((element) => element.scrollWidth - element.clientWidth)).toBeLessThanOrEqual(1);
}

test("verified portfolio owner curates a collection and sees the saved private preview", async ({ page, browser }) => {
  const t = en.Portfolio;
  await page.goto("/portfolio/preview");
  await expect(page).toHaveURL(/login$/);
  await signIn(page, "A");
  const link = page.locator("#workspace-sidebar").getByRole("link", { name: en.Workspace.portfolio });
  await link.click();
  await expect(link).toHaveAttribute("aria-current", "page");
  await expect(page.getByRole("heading", { name: "Indigo and Loom" })).toBeVisible();
  await capture(page, "management-desktop-light");
  await page.getByText(t.pickProducts, { exact: true }).press("Enter");
  await expect(page.getByRole("list", { name: t.eligible })).toBeVisible();
  await expect(page.getByText("Palm Weave Sample")).toHaveCount(0);
  await capture(page, "product-selection");
  await page.getByRole("button", { name: "Remove Cinnamon Border Runner" }).click();
  await page.getByRole("button", { name: "Add Cinnamon Border Runner" }).click();
  await page.getByLabel("Photograph for Cinnamon Border Runner").selectOption({ index: 1 });
  await page.getByRole("button", { name: "Move Cinnamon Border Runner earlier" }).press("Enter");
  const collection = page.getByRole("region", { name: t.collection });
  await expect(collection.getByRole("heading", { level: 3 }).first()).toHaveText("Cinnamon Border Runner");
  await collection.getByRole("listitem").first().getByRole("button", { name: t.chooseCover }).click();
  await expect(collection.getByRole("listitem").first().getByRole("button", { name: t.chooseCover })).toHaveAttribute("aria-pressed", "true");
  await page.getByLabel(t.titleField).fill("Indigo and Loom · Collection");
  const style = page.getByRole("button", { name: /Appearance/ });
  await style.click();
  await page.getByRole("menuitemradio", { name: en.Appearance.dark }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect(page.getByLabel(t.titleField)).toHaveValue("Indigo and Loom · Collection");
  await page.getByRole("button", { name: t.save }).click();
  await expect(page.getByText(t.saved, { exact: true })).toBeVisible();
  await page.getByText(t.pickProducts, { exact: true }).click();
  await capture(page, "management-desktop-dark");
  await style.click();
  await page.getByRole("menuitemradio", { name: en.Appearance.system }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");

  for (const width of [320, 375, 768, 1440]) {
    await page.setViewportSize({ width, height: 920 });
    await fit(page);
  }
  await page.setViewportSize({ width: 375, height: 920 });
  await page.getByRole("button", { name: en.Navigation.open }).click();
  await expect(page.getByRole("dialog").getByRole("link", { name: en.Workspace.portfolio })).toHaveAttribute("aria-current", "page");
  await page.keyboard.press("Escape");
  await capture(page, "management-mobile");
  await page.getByLabel(t.introduction).fill("An unsaved review note.");
  await page.getByRole("button", { name: en.Navigation.language }).click();
  await page.getByRole("menuitemradio", { name: "සිංහල", exact: true }).click();
  await expect(page.getByLabel(si.Portfolio.introduction)).toHaveValue("An unsaved review note.");
  await page.setViewportSize({ width: 320, height: 920 });
  for (const locale of [si, ta]) {
    await expect(page.getByRole("button", { name: locale.Portfolio.save })).toBeVisible();
    const zoom = await page.addStyleTag({ content: ":root { font-size: 200% !important; }" });
    await fit(page);
    await zoom.evaluate((node) => node.parentNode?.removeChild(node));
    if (locale === si) {
      await capture(page, "management-sinhala");
      await page.getByRole("button", { name: si.Navigation.language }).click();
      await page.getByRole("menuitemradio", { name: "தமிழ்", exact: true }).click();
    }
  }
  await page.getByRole("button", { name: ta.Navigation.language }).click();
  await page.getByRole("menuitemradio", { name: "English", exact: true }).click();
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.getByRole("link", { name: en.Publication.review, exact: true }).click();
  await expect(page.getByText(t.privatePreview)).toBeVisible();
  await expect(page.getByRole("heading", { name: "Indigo and Loom · Collection" })).toBeVisible();
  await expect(page.getByText("An unsaved review note.")).toHaveCount(0);
  await expect(page.getByText("4921.37")).toHaveCount(0);
  await expect(link).toHaveAttribute("aria-current", "page");
  await capture(page, "preview-desktop");
  await page.setViewportSize({ width: 375, height: 920 });
  await fit(page);
  await capture(page, "preview-mobile");

  const other = await browser.newContext({ baseURL: "http://localhost:3000" });
  try {
    const pageB = await other.newPage();
    await signIn(pageB, "B");
    await pageB.goto("/portfolio/preview");
    await expect(pageB.getByRole("heading", { name: t.missingTitle })).toBeVisible();
    await expect(pageB.getByText("Cinnamon Border Runner")).toHaveCount(0);
    await expect(pageB.getByText(t.issues.PRODUCT_REQUIRED)).toBeVisible();
  } finally { await other.close(); }
});
