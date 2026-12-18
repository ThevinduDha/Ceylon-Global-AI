import { getTranslations } from "next-intl/server";
import { buttonVariants } from "@/components/ui/button";
import { accountSession } from "../server/account";
import { actorAccessEnabled, actorSnapshot } from "../server/actor";
import { demoBrowserEnabled } from "../server/demo-switch";
import { DemoEntryButton } from "./demo-entry-button";
import { AccountForm, LiveAuth } from "./live-auth";
import { stagingPasswordSignupEnabled } from "@/lib/staging/runtime";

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
    if (portal && session.status === 401 && await demoBrowserEnabled()) {
      const t = await getTranslations("Portals");
      return <div className="grid gap-5">
        <LiveAuth screen="login" portal={portal} />
        <div className="border-t pt-5"><DemoEntryButton portal={portal} label={t("tryDemo")} /></div>
      </div>;
    }
  }
  return <LiveAuth screen="login" portal={portal} passwordSignup={stagingPasswordSignupEnabled()} />;
}
