import { render } from "../render-with-intl";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { LandingHeader } from "@/features/landing/components/landing-header";
import { PlatformAccessDialog } from "@/features/landing/components/platform-access-dialog";

describe("landing navigation", () => {
  it("exposes internal links and toggles the mobile navigation accessibly", async () => {
    const user = userEvent.setup();
    render(<LandingHeader />);

    const toggle = screen.getByRole("button", { name: "Open navigation menu" });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    await user.click(toggle);

    expect(screen.getByRole("button", { name: "Close navigation menu" })).toHaveAttribute("aria-expanded", "true");
    const mobileNavigation = screen.getByRole("navigation", { name: "Mobile navigation" });
    expect(within(mobileNavigation).getAllByRole("link").map((link) => link.getAttribute("href"))).toEqual([
      "#home", "/artisans", "#ai-studio", "#features", "#about",
    ]);

    await user.click(within(mobileNavigation).getByRole("link", { name: "Solutions" }));
    expect(screen.getByRole("button", { name: "Open navigation menu" })).toHaveAttribute("aria-expanded", "false");
  });
});

describe("platform access", () => {
  it("links to registration", () => {
    render(<PlatformAccessDialog action="register" label="Get Started" />);
    expect(screen.getByRole("link", { name: "Get Started" })).toHaveAttribute("href", "/register");
  });
});
