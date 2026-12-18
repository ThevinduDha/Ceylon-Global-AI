import { appOrigin } from "@/lib/staging/runtime";
import { z } from "zod";

import { accountSession, accountSnapshot, completeBusiness } from "@/features/auth/server/account";
import {
  businessInputSchema, businessSchema, errorCodeSchema, matchesBusinessInput, type SubmissionResult,
} from "@/features/business/onboarding-contract";

import { readBusinessJson } from "@/features/business/server/read-business-json";

const errorBody = z.object({ error: z.object({ code: errorCodeSchema }) });
const headers = { "Cache-Control": "private, no-store" };

function reply(status: number, body: SubmissionResult) {
  return Response.json(body, { status, headers });
}

export async function POST(request: Request) {
  if (request.headers.get("origin") !== appOrigin()) {
    return reply(403, { status: "error", code: "FORBIDDEN" });
  }
  if (request.headers.get("content-type")?.split(";", 1)[0].trim().toLowerCase() !== "application/json") {
    return reply(422, { status: "error", code: "VALIDATION_ERROR" });
  }
  const session = await accountSession();
  if (session.status !== 200) {
    const code = session.status === 401 ? "AUTH_REQUIRED" : session.status === 403 ? "FORBIDDEN" : "SERVICE_UNAVAILABLE";
    return reply(session.status, { status: "error", code });
  }
  const input = businessInputSchema.safeParse(await readBusinessJson(request));
  if (!input.success) return reply(422, { status: "error", code: "VALIDATION_ERROR" });

  const business = input.data;
  let accepted: number | undefined;
  let unavailable: "INTERNAL_ERROR" | "SERVICE_UNAVAILABLE" = "SERVICE_UNAVAILABLE";
  try {
    const response = await completeBusiness(session.token, business);
    if (response.status === 401 || response.status === 403) {
      return reply(response.status, { status: "error", code: response.status === 401 ? "AUTH_REQUIRED" : "FORBIDDEN" });
    }
    if (response.status === 422) return reply(422, { status: "error", code: "VALIDATION_ERROR" });
    if (response.status === 409) {
      const result = errorBody.safeParse(await response.json());
      const code = result.success ? result.data.error.code : undefined;
      if (code === "PROFILE_REQUIRED" || code === "ONBOARDING_ALREADY_COMPLETE") {
        return reply(409, { status: "error", code });
      }
    }
    if (response.status === 200 || response.status === 201) {
      const saved = businessSchema.safeParse(await response.json());
      if (saved.success && matchesBusinessInput(saved.data, business)) accepted = response.status;
    } else if (response.status === 500) {
      unavailable = "INTERNAL_ERROR";
    }
  } catch {
    // The write may have reached the backend before the connection failed.
  }

  const snapshot = await accountSnapshot(session.token, session.id);
  if (snapshot.status === 401 || snapshot.status === 403) {
    return reply(snapshot.status, { status: "error", code: snapshot.status === 401 ? "AUTH_REQUIRED" : "FORBIDDEN" });
  }
  if (snapshot.status === 200) {
    if (snapshot.account.business) {
      return matchesBusinessInput(snapshot.account.business, business)
        ? reply(accepted ?? 200, { status: "complete" })
        : reply(409, { status: "error", code: "ONBOARDING_ALREADY_COMPLETE" });
    }
    if (!snapshot.account.profile) return reply(409, { status: "error", code: "PROFILE_REQUIRED" });
  }
  // An earlier write might still be committing even when the first read has no row.
  return reply(unavailable === "INTERNAL_ERROR" ? 500 : 503, { status: "error", code: unavailable, uncertain: true });
}
