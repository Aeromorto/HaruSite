"use client";

import { useEffect } from "react";
import { track } from "@/app/_lib/trackClient";

export default function VisitBeacon() {
  useEffect(() => {
    if (window.location.pathname.startsWith("/admin")) return;
    if (window.location.hostname.startsWith("admin.")) return;
    const send = () => track({ kind: "visit", path: window.location.pathname });
    if (typeof window.requestIdleCallback === "function") {
      const id = window.requestIdleCallback(send, { timeout: 3000 });
      return () => window.cancelIdleCallback(id);
    }
    const id = window.setTimeout(send, 1500);
    return () => window.clearTimeout(id);
  }, []);
  return null;
}
