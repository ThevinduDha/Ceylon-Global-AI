import { render } from "../render-with-intl";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it } from "vitest";
import { FormExample } from "@/app/design-system/examples";

it("exposes each control through its visible label", () => {
  render(<FormExample />);

  expect(screen.getByRole("textbox", { name: "Studio name" })).toBeRequired();
  expect(screen.getByRole("combobox", { name: "Target market" })).toBeVisible();
  expect(screen.getByRole("textbox", { name: "Product note" })).toBeVisible();
  expect(screen.getByRole("checkbox", { name: "Made by hand" })).toBeChecked();
});

it("focuses the invalid field, explains the error, and confirms a corrected submission", async () => {
  const user = userEvent.setup();
  render(<FormExample />);

  const studio = screen.getByRole("textbox", { name: "Studio name" });
  const submit = screen.getByRole("button", { name: "Validate sample" });

  await user.click(submit);
  expect(studio).toHaveFocus();
  expect(studio).toBeInvalid();
  expect(studio).toHaveAccessibleDescription("Enter at least 3 characters.");

  await user.type(studio, "Lotus Weavers");
  await user.click(submit);

  expect(studio).toBeValid();
  expect(screen.getByRole("status")).toHaveTextContent("Sample fields are valid.");
});
