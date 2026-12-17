import { getTranslations } from "next-intl/server";
import { notFound, redirect } from "next/navigation";

import { AuthIntl } from "./auth-intl";
import { AuthShell } from "./auth-shell";
import { AccountForm, LiveAuth } from "./live-auth";
import { actorAccessEnabled, actors, workspaceAccess } from "../server/actor";
import { accountSession } from "../server/account";

type Actor = "artisan" | "buyer" | "operator";

export async function ActorAuthPage({ portal, register = false }: { portal: string; register?: boolean }) {
  const role = actors.safeParse(portal);
  if (!actorAccessEnabled() || !role.success || (register && role.data === "operator")) notFound();
  const t = await getTranslations(register ? "Auth.register" : "Auth.login");
  const actor = await getTranslations("ActorAccess");
  return <AuthIntl><AuthShell eyebrow={actor(role.data)} title={t("title")} description={t("description")}>
    <LiveAuth screen={register ? "register" : "login"} portal={role.data} />
  </AuthShell></AuthIntl>;
}

export async function ActorWorkspace({ role }: { role: Actor }) {
  if (!actorAccessEnabled()) notFound();
  const session = await accountSession();
  if (session.status === 401 || session.status === 403) redirect("/login/" + role);
  const status = session.status === 200
    ? await workspaceAccess(session.token, role).catch(() => 503)
    : session.status;
  if (status === 401) redirect("/login/" + role);
  if (status === 403) notFound();
  if (status === 200 && role === "artisan") redirect("/dashboard");
  const t = await getTranslations("ActorAccess");
  return <AuthIntl><AuthShell eyebrow={t(role)} title={t(role)} description={t(status === 200 ? "ready" : "unavailable")}>
    {status === 200 && <AccountForm needsProfile={false} />}
  </AuthShell></AuthIntl>;
}
