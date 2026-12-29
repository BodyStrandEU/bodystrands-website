"use client";
import { usePathname } from "next/navigation";
import { useEffect } from "react";

export default function AnalyticsPageview() {
  const pathname = usePathname();

  useEffect(() => {
    if (!pathname || pathname.startsWith("/admin")) return;
    const gtag = (window as unknown as { gtag?: Function }).gtag;
    if (typeof gtag === "function") {
      gtag("event", "page_view", {
        page_path: pathname,
        page_title: document.title,
        // Do not include recipient parcel identifiers in analytics.
        page_location: pathname === "/track" ? `${window.location.origin}/track` : window.location.href,
      });
    }
  }, [pathname]);

  return null;
}
