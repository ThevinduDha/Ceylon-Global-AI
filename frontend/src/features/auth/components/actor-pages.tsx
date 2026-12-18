import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";

import { AuthIntl } from "./auth-intl";
import { AuthShell } from "./auth-shell";
import { AccountForm } from "./live-auth";
import { LiveCodeAuth } from "./live-code-auth";
import { LoginEntry } from "./login-entry";
import { actorAccessEnabled, actors, workspaceAccess } from "../server/actor";
import { accountSession } from "../server/account";
import { stagingPasswordSignupEnabled } from "@/lib/staging/runtime";

type Actor = "artisan" | "buyer" | "operator";

export async function ActorAuthPage({ portal, register = false }: { portal: string; register?: boolean }) {
  const role = actors.safeParse(portal);
  const enabled = actorAccessEnabled();
  if (!role.success || (register && (!enabled || role.data === "operator"))) notFound();
  const t = await getTranslations("Auth.register");
  const actor = await getTranslations("ActorAccess");
  const portals = await getTranslations("Portals");
  const selected = role.data;

  return (
    <AuthIntl>
      <AuthShell appearance={selected} eyebrow={register ? actor(selected) : undefined}
        title={register ? t("title") : portals(`${selected}.name`)}
        description={register ? t(stagingPasswordSignupEnabled() ? "stagingDescription" : "description") : portals(`${selected}.loginDescription`)}>
        {enabled
          ? register && selected !== "operator" ? <LiveCodeAuth screen="register" portal={selected} /> : <LoginEntry portal={selected} />
          : <p className="border-s-2 border-accent py-2 ps-4 text-sm/relaxed">{portals("unavailable")}</p>}
        {!register && (
          <div className="mt-4 flex flex-wrap gap-x-5 border-t pt-2 text-sm font-semibold">
            {selected === "buyer" && <Link className="inline-flex min-h-11 items-center underline underline-offset-4" href="/artisans">{portals("browse")}</Link>}
            <Link className="inline-flex min-h-11 items-center underline underline-offset-4" href="/portals">{portals("allPortals")}</Link>
          </div>
        )}
      </AuthShell>
    </AuthIntl>
  );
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
