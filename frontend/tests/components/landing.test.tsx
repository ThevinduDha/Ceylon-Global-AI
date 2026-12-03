import { render, screen, within } from "@testing-library/react";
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
    expect(within(mobileNavigation).getByRole("link", { name: "Features" })).toHaveAttribute("href", "#features");

    await user.click(within(mobileNavigation).getByRole("link", { name: "Features" }));
    expect(screen.getByRole("button", { name: "Open navigation menu" })).toHaveAttribute("aria-expanded", "false");
  });
});

describe("temporary platform access", () => {
  it("explains the planned register route without navigating to a missing page", async () => {
    const user = userEvent.setup();
    render(<PlatformAccessDialog action="register" label="Get Started" />);

    await user.click(screen.getByRole("button", { name: "Get Started" }));

    const dialog = screen.getByRole("dialog", { name: "Registration is coming soon" });
    expect(dialog).toHaveTextContent("/register");
    expect(dialog).toHaveTextContent("not available in this landing-page release");
  });
});
