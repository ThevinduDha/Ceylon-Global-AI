import { matchesQuery, consultationResponse, publicError, publicStatuses, type ConsultantError, type ConsultantQuery } from "./contract";
import { historySaveHeader, historySaveStatus } from "./history-contract";

export class ConsultationFailure extends Error {
  constructor(readonly code: ConsultantError) { super(code); }
}

export async function submitConsultation(input: ConsultantQuery, signal: AbortSignal) {
  let response: Response;
  try {
    response = await fetch("/api/export-consultant/query", {
      method: "POST", credentials: "same-origin", cache: "no-store", redirect: "error", signal,
      headers: { "Content-Type": "application/json" }, body: JSON.stringify(input),
    });
  } catch {
    signal.throwIfAborted();
    throw new ConsultationFailure("NETWORK_ERROR");
  }
  let payload: unknown;
  try {
    if (!/^application\/json(?:;|$)/i.test(response.headers.get("content-type") ?? "")) throw new Error();
    payload = await response.json();
  } catch {
    signal.throwIfAborted();
    throw new ConsultationFailure("MALFORMED_RESPONSE");
  }
  if (response.status === 200) {
    const result = consultationResponse.safeParse(payload);
    if (result.success && matchesQuery(result.data, input)) {
      const saved = historySaveStatus.safeParse(response.headers.get(historySaveHeader));
      return {
        response: result.data,
        saveStatus: input.history_save_id ? saved.success ? saved.data : "unavailable" as const : undefined,
      };
    }
  } else {
    const problem = publicError.safeParse(payload);
    if (problem.success && publicStatuses[problem.data.error.code] === response.status) {
      throw new ConsultationFailure(problem.data.error.code);
    }
  }
  throw new ConsultationFailure("MALFORMED_RESPONSE");
}
