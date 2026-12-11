import type { ConsultantError, PredefinedResponse } from "./contract";

export const errorPresentation = {
  AUTH_REQUIRED: { key: "auth", href: "/login" },
  FORBIDDEN: { key: "forbidden" },
  RESOURCE_NOT_FOUND: { key: "productMissing" },
  PRODUCT_VERSION_CONFLICT: { key: "stale" },
  PROFILE_REQUIRED: { key: "profile", href: "/account" },
  ONBOARDING_REQUIRED: { key: "onboarding", href: "/onboarding" },
  METHOD_NOT_ALLOWED: { key: "malformed" },
  PAYLOAD_TOO_LARGE: { key: "invalid" },
  UNSUPPORTED_MEDIA_TYPE: { key: "invalid" },
  VALIDATION_ERROR: { key: "invalid" },
  QUERY_TOO_LONG: { key: "limit" },
  RATE_LIMITED: { key: "rate", retry: true },
  RETRIEVAL_UNAVAILABLE: { key: "retrieval", retry: true },
  SERVICE_UNAVAILABLE: { key: "service", retry: true },
  GENERATION_UNAVAILABLE: { key: "generation" },
  NETWORK_ERROR: { key: "network", retry: true },
  MALFORMED_RESPONSE: { key: "malformed" },
} as const satisfies Record<ConsultantError, { key: string; retry?: true; href?: string }>;

export function problemPresentation(code: string) {
  return Object.hasOwn(errorPresentation, code) ? errorPresentation[code as ConsultantError] : errorPresentation.MALFORMED_RESPONSE;
}

export function predefinedPresentation(code: PredefinedResponse["message_code"]) {
  switch (code) {
    case "CLARIFICATION_REQUIRED": return "clarification";
    case "INSUFFICIENT_EVIDENCE": return "insufficient";
    case "OUT_OF_SCOPE": return "outside";
    default: return "malformed";
  }
}
