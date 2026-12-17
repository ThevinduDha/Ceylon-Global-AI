"use client";

import { useEffect } from "react";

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
    }, { rootMargin: "0px 0px -9% 0px" });

    const sections = document.querySelectorAll(
      ".heritage-landing section:not(#home), .heritage-landing .heritage-capability",
    );
    sections.forEach((section) => {
      if (!section.hasAttribute("data-entered")) observer.observe(section);
    });
    return () => observer.disconnect();
  }, []);

  return null;
}
