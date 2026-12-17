import { messageCodes, type ConsultantQuery, type PredefinedResponse } from "../../src/features/export-consultant/contract";

export const requestId = "f97e8075-c4b3-4c1a-93b1-b52382bab0ce";

export function consultation(input: ConsultantQuery, status: PredefinedResponse["status"] = "clarification_required"): PredefinedResponse {
  return {
    request_id: requestId, status, mode: "predefined", language: input.response_language ?? "en",
    target_jurisdiction: input.target_jurisdiction ?? null,
    product_context: input.product_context ? { product_id: input.product_context.product_id, revision: input.product_context.expected_revision } : null,
    retrieval: { mode: "none", policy_version: "export-retrieval-v1" }, message_code: messageCodes[status],
    claims: [], citations: [], next_steps: [], model: null, limitations: [],
    clarification: status === "clarification_required" ? ["TARGET_JURISDICTION_REQUIRED"] : [],
  };
}
