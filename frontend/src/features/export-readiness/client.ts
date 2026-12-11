import type { z } from "zod";
import { assessmentSchema, availabilitySchema, matchesAssessment, publicError, publicStatuses,
  type AssessmentInput, type ReadinessError } from "./contract";

export class ReadinessFailure extends Error {
  constructor(readonly code: ReadinessError) { super(code); }
}

async function read<T>(id: string, operation: "assessment" | "availability", schema: z.ZodType<T>, signal: AbortSignal, input?: AssessmentInput) {
  let response: Response;
  try {
    response = await fetch(`/api/products/${id}/export-readiness/${operation}`, {
      method: input ? "POST" : "GET", cache: "no-store", credentials: "same-origin", signal,
      ...(input && { headers: { "Content-Type": "application/json" }, body: JSON.stringify(input) }),
    });
  } catch {
    throw new ReadinessFailure("NETWORK_ERROR");
  }
  const body: unknown = await response.json().catch(() => undefined);
  if (response.status !== 200) {
    const parsed = publicError.safeParse(body);
    if (parsed.success && publicStatuses[parsed.data.error.code] === response.status) throw new ReadinessFailure(parsed.data.error.code);
  } else {
    const parsed = schema.safeParse(body);
    if (parsed.success) return parsed.data;
  }
  throw new ReadinessFailure("MALFORMED_RESPONSE");
}

export async function readAvailability(id: string, signal: AbortSignal) {
  const result = await read(id, "availability", availabilitySchema, signal);
  if (result.product_id !== id) throw new ReadinessFailure("MALFORMED_RESPONSE");
  return result;
}

export async function submitAssessment(id: string, input: AssessmentInput, signal: AbortSignal) {
  const result = await read(id, "assessment", assessmentSchema, signal, input);
  if (!matchesAssessment(result, id, input)) throw new ReadinessFailure("MALFORMED_RESPONSE");
  return result;
}
