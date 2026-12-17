import "server-only";

import { actorAccessEnabled, actors } from "./actor";

type Actor = (typeof actors.options)[number];

export function demoPassword(actor: Actor) {
  return process.env[`CEYLON_DEMO_${actor.toUpperCase()}_PASSWORD`];
}

export function demoSwitchEnabled() {
  return actorAccessEnabled() && process.env.CEYLON_LOCAL_DEMO_ACCESS === "true" &&
    process.env.NEXT_PUBLIC_LOCAL_SUPABASE_URL?.trim() === "http://127.0.0.1:54321" &&
    (process.env.CEYLON_API_ORIGIN ?? "http://127.0.0.1:8000") === "http://127.0.0.1:8000" &&
    actors.options.every(demoPassword);
}
