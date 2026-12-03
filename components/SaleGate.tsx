"use client";

// Renders its children only while a sale is live. Pages are pre-built, so the first render uses
// the build-time answer, then the browser re-checks against the real clock. That way the Sale
// links vanish on their own when a sale window ends, without a redeploy.

import { useEffect, useState, type ReactNode } from "react";
import { salesLive } from "@/lib/saleLive";

export function useSalesLive(): boolean {
  const [live, setLive] = useState<boolean>(() => salesLive());
  useEffect(() => {
    const recheck = () => setLive(salesLive());
    const first = setTimeout(recheck, 0);
    const t = setInterval(recheck, 60_000);
    return () => { clearTimeout(first); clearInterval(t); };
  }, []);
  return live;
}

export default function SaleGate({ children }: { children: ReactNode }) {
  return useSalesLive() ? <>{children}</> : null;
}
