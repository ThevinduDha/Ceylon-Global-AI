import { getTranslations } from "next-intl/server";
import { buttonVariants } from "@/components/ui/button";
import { accountSession } from "../server/account";
import { actorAccessEnabled, actorSnapshot } from "../server/actor";
import { AccountForm, LiveAuth } from "./live-auth";

export async function LoginEntry({ portal }: { portal?: "artisan" | "buyer" | "operator" }) {
  if (actorAccessEnabled()) {
    const session = await accountSession();
    if (session.status === 200) {
      const actor = await actorSnapshot(session.token).catch(() => undefined);
      const t = await getTranslations("Auth");
      return <div className="grid gap-3">
        <p className="text-sm/relaxed">{t("errors.activeSession")}</p>
        {actor?.status === 200 && <a href={actor.actor.destination} className={buttonVariants()}>{t("sessionContinue")}</a>}
        <AccountForm needsProfile={false} />
      </div>;
    }
  }
  return <LiveAuth screen="login" portal={portal} />;
}
