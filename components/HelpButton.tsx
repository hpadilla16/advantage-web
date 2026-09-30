"use client";

import { openHelp } from "./SiteHeader";

/** Opens the Help drawer from a server-rendered place (the footer). */
export function HelpButton({ label }: { label: string }) {
  return (
    <button type="button" onClick={openHelp}>
      {label}
    </button>
  );
}
