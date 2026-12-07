import { render } from "../render-with-intl";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import { EmptyState } from "@/components/shared/empty-state";
import { ErrorState } from "@/components/shared/error-state";
import { LoadingState } from "@/components/shared/loading-state";
import { PageHeader } from "@/components/shared/page-header";
import { StatCard } from "@/components/shared/stat-card";

it("renders a page title, description, and actionable header slot", async () => {
  const user = userEvent.setup();
  const onExport = vi.fn();
  render(
    <PageHeader
      title="Market outlook"
      description="Compare example markets."
      actions={<button onClick={onExport}>Export sample</button>}
    />,
  );

  expect(screen.getByRole("heading", { level: 1, name: "Market outlook" })).toBeVisible();
  expect(screen.getByText("Compare example markets.")).toBeVisible();
  await user.click(screen.getByRole("button", { name: "Export sample" }));
  expect(onExport).toHaveBeenCalledOnce();
});

it("explains an empty list and supports its supplied action", async () => {
  const user = userEvent.setup();
  const onAdd = vi.fn();
  render(
    <EmptyState
      title="No saved samples"
      description="Saved samples will appear here."
      action={<button onClick={onAdd}>Add sample</button>}
    />,
  );

  expect(screen.getByRole("heading", { name: "No saved samples" })).toBeVisible();
  expect(screen.getByText("Saved samples will appear here.")).toBeVisible();
  await user.click(screen.getByRole("button", { name: "Add sample" }));
  expect(onAdd).toHaveBeenCalledOnce();
});

it("presents an error announcement and lets the user retry", async () => {
  const user = userEvent.setup();
  const onRetry = vi.fn();
  render(<ErrorState description="The preview could not load." onRetry={onRetry} />);

  expect(screen.getByRole("alert")).toHaveTextContent("The preview could not load.");
  await user.click(screen.getByRole("button", { name: "Retry" }));
  expect(onRetry).toHaveBeenCalledOnce();
});

it("announces the loading label as a status", () => {
  render(<LoadingState label="Loading market examples" />);

  expect(screen.getByRole("status")).toHaveTextContent("Loading market examples");
});

it("renders the metric, its value and supporting context", () => {
  render(
    <div role="region" aria-label="Sample metrics">
      <StatCard label="Sample markets" value={3} description="Regions in this preview" />
    </div>,
  );

  const metrics = within(screen.getByRole("region", { name: "Sample metrics" }));
  expect(metrics.getByText("Sample markets")).toBeVisible();
  expect(metrics.getByText("3", { exact: true })).toBeVisible();
  expect(metrics.getByText("Regions in this preview")).toBeVisible();
});
