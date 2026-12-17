import "server-only";

import { notFound, redirect } from "next/navigation";
import type { z } from "zod";

import { accountSession } from "@/features/auth/server/account";
import { actorAccessEnabled, actorDashboardApi, workspaceAccess } from "@/features/auth/server/actor";

export async function dashboardSession(role: "buyer" | "operator") {
  if (!actorAccessEnabled()) notFound();
  const session = await accountSession();
  if (session.status === 401 || session.status === 403) redirect(`/login/${role}`);
  if (session.status !== 200) return null;
  const status = await workspaceAccess(session.token, role).catch(() => 503);
  if (status === 401) redirect(`/login/${role}`);
  if (status === 403) notFound();
  return status === 200 ? session : null;
}

export async function dashboardData<T>(token: string, path: `/me/${"buyer" | "operator"}/${string}`, schema: z.ZodType<T>) {
  let status: number | undefined;
  try {
    const response = await actorDashboardApi(token, path);
    status = response.status;
    if (response.ok) {
      const parsed = schema.safeParse(await response.json());
      if (parsed.success) return parsed.data;
    }
  } catch {
    // The caller renders the localized unavailable state.
  }
  if (status === 401) redirect(path.startsWith("/me/buyer/") ? "/login/buyer" : "/login/operator");
  if (status === 403) notFound();
  return null;
}
