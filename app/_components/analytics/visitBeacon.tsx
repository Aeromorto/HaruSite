"use client";

import { useEffect } from "react";
import { track } from "@/app/_lib/trackClient";

export default function VisitBeacon() {
  useEffect(() => {
    track({ kind: "visit", path: window.location.pathname });
  }, []);
  return null;
}
