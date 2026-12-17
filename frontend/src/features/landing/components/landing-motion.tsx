"use client";

import { useEffect } from "react";

const revealTargets = [
  ".heritage-below-hero :is(section:not(.heritage-closing) h2, figure, .heritage-capability, .actor-portals, .closing-copy)",
  ".landing-footer-content",
].join(", ");

export function LandingMotion() {
  useEffect(() => {
    if (typeof IntersectionObserver === "undefined" ||
        !window.matchMedia("(prefers-reduced-motion: no-preference)").matches) return;

    const observer = new IntersectionObserver((entries) => {
      for (const { target, isIntersecting } of entries) {
        if (!isIntersecting) continue;
        target.setAttribute("data-entered", "");
        observer.unobserve(target);
      }
    }, { rootMargin: "0px 0px -5% 0px" });

    document.querySelectorAll(revealTargets).forEach((target) => {
      if (!target.hasAttribute("data-entered")) observer.observe(target);
    });
    return () => observer.disconnect();
  }, []);

  return null;
}
