import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { Button } from "@/components/ui/button";

describe("Button", () => {
  it("renders its accessible name and calls its action when clicked", async () => {
    const user = userEvent.setup();
    const onClick = vi.fn();
    render(<Button onClick={onClick}>Save draft</Button>);

    await user.click(screen.getByRole("button", { name: "Save draft" }));

    expect(onClick).toHaveBeenCalledOnce();
  });

  it("blocks disabled and loading actions while conveying the busy state", async () => {
    const user = userEvent.setup();
    const onClick = vi.fn();
    render(
      <>
        <Button disabled onClick={onClick}>Unavailable</Button>
        <Button loading onClick={onClick}>Saving draft</Button>
      </>,
    );

    const disabled = screen.getByRole("button", { name: "Unavailable" });
    const loading = screen.getByRole("button", { name: "Saving draft", busy: true });
    expect(disabled).toBeDisabled();
    expect(loading).toBeDisabled();
    await user.click(disabled);
    await user.click(loading);
    expect(onClick).not.toHaveBeenCalled();
  });
});
