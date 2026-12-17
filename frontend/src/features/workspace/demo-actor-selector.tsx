import { getTranslations } from "next-intl/server";
import { headers } from "next/headers";
import { accountSession } from "@/features/auth/server/account";
import { actors } from "@/features/auth/server/actor";
import { demoSwitchEnabled } from "@/features/auth/server/demo-switch";
import { DemoActorControl } from "./demo-actor-control";

export async function DemoActorSelector({ actor }: { actor: (typeof actors.options)[number] }) {
  if (!demoSwitchEnabled() || (await headers()).get("host") !== "localhost:3000") return null;
  const session = await accountSession();
  if (session.status !== 200 || session.demoActor !== actor) return null;
  const t = await getTranslations("DemoSwitch");
  const labels = await getTranslations("ActorAccess");
  const a11y = await getTranslations("Accessibility");
  return <DemoActorControl title={t("title")} description={t("description")} progress={t("progress")}
    failure={t("failure")} reload={t("reload")} close={a11y("close")}
    choices={actors.options.filter((option) => option !== actor).map((option) => ({ actor: option, label: labels(option) }))} />;
}
