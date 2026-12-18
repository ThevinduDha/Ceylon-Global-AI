import { demoBrowserEnabled } from "../server/demo-switch";
import { LiveAuth } from "./live-auth";
import { stagingPasswordSignupEnabled } from "@/lib/staging/runtime";

export async function LiveCodeAuth({ screen, portal }: {
  screen: "register" | "verify" | "forgot" | "reset";
  portal?: "artisan" | "buyer";
}) {
  return <LiveAuth screen={screen} portal={portal} showMailpit={await demoBrowserEnabled()} passwordSignup={stagingPasswordSignupEnabled()} />;
}
