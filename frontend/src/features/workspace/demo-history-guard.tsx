"use client";

import { useEffect } from "react";

let sessionChannel: BroadcastChannel | undefined;

export function announceDemoSessionChange() {
  sessionChannel?.postMessage("revalidate");
}

export function DemoHistoryGuard() {
  useEffect(() => {
    // A back/forward snapshot must never paint a previous actor's private workspace.
    function hide(event: PageTransitionEvent) {
      if (event.persisted) document.body.style.visibility = "hidden";
    }
    function revalidate(event: PageTransitionEvent) {
      if (event.persisted) window.location.reload();
    }
    const channel = typeof BroadcastChannel === "undefined" ? undefined : new BroadcastChannel("ceylon-demo-session");
    sessionChannel = channel;
    function revalidateTab(event: MessageEvent) {
      if (event.data !== "revalidate") return;
      if (!document.querySelector(".application-workspace")) return;
      document.body.style.visibility = "hidden";
      window.location.reload();
    }
    channel?.addEventListener("message", revalidateTab);
    window.addEventListener("pagehide", hide);
    window.addEventListener("pageshow", revalidate);
    return () => {
      channel?.close();
      if (sessionChannel === channel) sessionChannel = undefined;
      window.removeEventListener("pagehide", hide);
      window.removeEventListener("pageshow", revalidate);
    };
  }, []);
  return null;
}
