import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, it, vi } from "vitest";

import { AccountLogoutItem } from "@/features/auth/components/live-auth";
import { WorkspaceAccountMenu } from "@/features/workspace/workspace-account-menu";
import en from "@/i18n/messages/en.json";
import { render } from "../render-with-intl";

afterEach(() => vi.unstubAllGlobals());

it("opens the account menu with a pointer and keeps logout failure feedback visible", async () => {
  const fetchRequest = vi.fn().mockResolvedValue(new Response(JSON.stringify({
    status: "error",
    formError: { code: "service_unavailable", detail: "logout" },
  })));
  vi.stubGlobal("fetch", fetchRequest);
  const user = userEvent.setup();
  render(<WorkspaceAccountMenu
    name={en.Workspace.sampleAccount}
    label={en.Workspace.accountMenu}
    accountLabel={en.Workspace.account}
    accountHref="/account"
    action={<AccountLogoutItem />}
  />);

  await user.click(screen.getByRole("button", { name: en.Workspace.accountMenu }));
  // Base UI opens from mousedown on an animation frame.
  await user.click(await screen.findByRole("menuitem", { name: en.Account.logout }));

  expect(fetchRequest).toHaveBeenCalledExactlyOnceWith("/auth/callback", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ intent: "logout" }),
    cache: "no-store",
    redirect: "error",
  });
  expect(await screen.findByRole("alert")).toHaveTextContent(en.Auth.errors.logout);
  expect(screen.getByRole("menuitem", { name: en.Account.logout })).toBeVisible();
});
