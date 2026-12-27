"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import Lenis from "lenis";

/**
 * Lenis smooth scrolling with anchor-link integration.
 * Automatically skips users who prefer reduced motion.
 */
export function SmoothScroll({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const lenisRef = useRef<Lenis | null>(null);
  const handledReloadRef = useRef(false);

  useEffect(() => {
    const navEntry = performance.getEntriesByType?.("navigation")[0] as
      | PerformanceNavigationTiming
      | undefined;
    const isReload = navEntry?.type === "reload";

    const isHome = window.location.pathname === "/";

    if (isReload && isHome) {
      handledReloadRef.current = true;
      if (window.location.hash) {
        window.history.replaceState(null, "", window.location.pathname + window.location.search);
      }
      window.scrollTo(0, 0);
      if ("scrollRestoration" in window.history) {
        window.history.scrollRestoration = "auto";
      }
    }

    if (
      window.matchMedia("(prefers-reduced-motion: reduce)").matches ||
      window.innerWidth < 768 ||
      window.matchMedia("(pointer: coarse)").matches
    ) {
      return;
    }

    const lenis = new Lenis({
      duration: 1.15,
      easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
      smoothWheel: true,
    });
    lenisRef.current = lenis;

    if (isReload && isHome) {
      lenis.scrollTo(0, { immediate: true });
    }

    let raf = 0;
    const loop = (time: number) => {
      lenis.raf(time);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);

    const onClick = (e: MouseEvent) => {
      const anchor = (e.target as HTMLElement).closest?.('a[href^="#"], a[href^="/#"]');
      if (!anchor) return;
      const href = anchor.getAttribute("href") || "";
      const id = href.replace(/^\//, "");
      if (!id.startsWith("#") || id.length < 2) return;
      const el = document.getElementById(id.slice(1));
      if (!el) return;
      e.preventDefault();
      lenis.scrollTo(el, { offset: -84, duration: 1.4 });
      if (window.location.hash !== id) {
        window.history.pushState(null, "", id);
      }
    };

    const onPopState = () => {
      const hash = window.location.hash;
      if (hash && hash.length > 1) {
        const el = document.getElementById(hash.slice(1));
        if (el) {
          lenis.scrollTo(el, { offset: -84, duration: 1.1 });
        }
      } else {
        lenis.scrollTo(0, { duration: 1.1 });
      }
    };

    document.addEventListener("click", onClick);
    window.addEventListener("popstate", onPopState);

    return () => {
      cancelAnimationFrame(raf);
      document.removeEventListener("click", onClick);
      window.removeEventListener("popstate", onPopState);
      lenis.destroy();
      lenisRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (handledReloadRef.current) {
      handledReloadRef.current = false;
      return;
    }
    const lenis = lenisRef.current;
    if (!lenis) return;
    const hash = window.location.hash;
    if (!hash || hash.length <= 1) return;

    const frame = requestAnimationFrame(() => {
      const el = document.getElementById(hash.slice(1));
      if (el) {
        lenis.scrollTo(el, { offset: -84, duration: 1.2 });
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [pathname]);

  return <>{children}</>;
}
