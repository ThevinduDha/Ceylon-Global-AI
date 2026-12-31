import { afterEach, expect, it, vi } from "vitest";
import { pdfFailure, pdfRuntime } from "@/features/reports/pdf-runtime";

afterEach(() => vi.restoreAllMocks());

it.each([
  [{}, "local"], [{ VERCEL: "1" }, "serverless"], [{ VERCEL: "0" }, "local"],
  [{ VERCEL: "1", CEYLON_PDF_CHROMIUM: "local" }, "local"],
  [{ CEYLON_PDF_CHROMIUM: "serverless" }, "serverless"],
  [{ VERCEL: "1", CEYLON_PDF_CHROMIUM: "  " }, "serverless"],
  [{ CEYLON_PDF_CHROMIUM: " serverless " }, "serverless"],
] as const)("selects the intended runtime for %j", (env, expected) => expect(pdfRuntime(env)).toBe(expected));

it.each(["invalid", "SERVERLESS", "https://example.test/browser"])("rejects invalid configuration %s", value => {
  expect(() => pdfRuntime({ CEYLON_PDF_CHROMIUM: value })).toThrow("Invalid PDF Chromium configuration.");
});

it("logs only bounded operational metadata", () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  pdfFailure("fonts", "pricing", "si", "serverless");
  expect(log).toHaveBeenCalledExactlyOnceWith("[pdf-generation]", { stage: "fonts", kind: "pricing", locale: "si", runtime: "serverless" });
});
