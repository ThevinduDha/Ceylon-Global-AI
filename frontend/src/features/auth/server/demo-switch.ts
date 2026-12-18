import "server-only";

import { headers } from "next/headers";
import { localAuthEnabled } from "@/lib/staging/runtime";
import { actorAccessEnabled, actors } from "./actor";

type Actor = (typeof actors.options)[number];

export function demoPassword(actor: Actor) {
  return process.env[`CEYLON_DEMO_${actor.toUpperCase()}_PASSWORD`];
}

export function demoSwitchEnabled() {
  return localAuthEnabled() && actorAccessEnabled() && process.env.CEYLON_LOCAL_DEMO_ACCESS === "true" &&
    // The pinned Next.js listener sets this value after binding the server socket.
    process.env.__NEXT_PRIVATE_ORIGIN === "http://127.0.0.1:3000" &&
    process.env.NEXT_PUBLIC_LOCAL_SUPABASE_URL?.trim() === "http://127.0.0.1:54321" &&
    (process.env.CEYLON_API_ORIGIN ?? "http://127.0.0.1:8000") === "http://127.0.0.1:8000" &&
    actors.options.every(demoPassword);
}

export async function demoBrowserEnabled() {
  return demoSwitchEnabled() && (await headers()).get("host") === "localhost:3000";
}
