export type PdfRuntime = "local" | "serverless";

export function pdfRuntime(env: Record<string, string | undefined> = process.env): PdfRuntime {
  const configured = env.CEYLON_PDF_CHROMIUM?.trim();
  if (configured === "local" || configured === "serverless") return configured;
  if (configured) throw new Error("Invalid PDF Chromium configuration.");
  return env.VERCEL === "1" ? "serverless" : "local";
}

export function pdfFailure(stage: "fonts" | "browser" | "render" | "cleanup", kind: string, locale: string, runtime: PdfRuntime) {
  // Never log report text, identifiers, images, credentials or internal errors.
  console.error("[pdf-generation]", { stage, kind, locale, runtime });
}
