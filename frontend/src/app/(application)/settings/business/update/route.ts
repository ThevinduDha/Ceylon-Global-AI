import { appOrigin } from "@/lib/staging/runtime";
import { accountSession, accountSnapshot, loadAccount, updateBusiness } from "@/features/auth/server/account";
import { matchesBusinessInput } from "@/features/business/onboarding-contract";
import { businessReplacementSchema, businessSettings, type BusinessSettingsResult } from "@/features/business/business-settings-contract";
import { readBusinessJson } from "@/features/business/server/read-business-json";

type ErrorCode = Extract<BusinessSettingsResult, { status: "error" }>["code"];

function reply(status: number, body: BusinessSettingsResult) {
  return Response.json(body, { status, headers: { "Cache-Control": "private, no-store" } });
}

function fail(status: number, code: ErrorCode, uncertain?: true) {
  return reply(status, { status: "error", code, uncertain });
}

function unavailable(status: 401 | 403 | 503, uncertain?: true) {
  return fail(status, status === 401 ? "AUTH_REQUIRED" : status === 403 ? "FORBIDDEN" : "SERVICE_UNAVAILABLE", uncertain);
}

export async function GET() {
  const snapshot = await loadAccount();
  if (snapshot.status !== 200) return unavailable(snapshot.status);
  if (!snapshot.account.profile) return fail(409, "PROFILE_REQUIRED");
  if (!snapshot.account.business) return fail(409, "ONBOARDING_REQUIRED");
  return reply(200, { status: "saved", current: businessSettings(snapshot.account.business) });
}

export async function PUT(request: Request) {
  if (request.headers.get("origin") !== appOrigin()) return fail(403, "FORBIDDEN");
  if (request.headers.get("content-type")?.split(";", 1)[0].trim().toLowerCase() !== "application/json") {
    return fail(422, "VALIDATION_ERROR");
  }
  const session = await accountSession();
  if (session.status !== 200) return unavailable(session.status);
  const input = businessReplacementSchema.safeParse(await readBusinessJson(request));
  if (!input.success) return fail(422, "VALIDATION_ERROR");

  let conflicted = false;
  try {
    const response = await updateBusiness(session.token, input.data);
    if (response.status === 401 || response.status === 403) return unavailable(response.status);
    if (response.status === 422) return fail(422, "VALIDATION_ERROR");
    conflicted = response.status === 409;
  } catch {
    // The backend may have committed before the response was lost.
  }

  const snapshot = await accountSnapshot(session.token, session.id);
  if (snapshot.status !== 200) return unavailable(snapshot.status, snapshot.status === 503 ? true : undefined);
  if (!snapshot.account.profile) return fail(409, "PROFILE_REQUIRED");
  if (!snapshot.account.business) return fail(409, "ONBOARDING_REQUIRED");
  const current = businessSettings(snapshot.account.business);
  if (current.revision >= input.data.expected_revision && matchesBusinessInput(current.business, input.data.business)) {
    return reply(200, { status: "saved", current });
  }
  if (conflicted || current.revision > input.data.expected_revision) return fail(409, "BUSINESS_VERSION_CONFLICT");
  return fail(503, "SERVICE_UNAVAILABLE", true);
}
