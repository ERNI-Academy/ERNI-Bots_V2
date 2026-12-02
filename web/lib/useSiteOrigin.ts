"use client";

import { useSyncExternalStore } from "react";

// The address this site is served from, for links and QR codes that point back at
// it. The server has no window, so it renders the App Service address; the browser
// switches to its own address right after hydration.
const SERVER_ORIGIN = "https://ernibots-v2.azurewebsites.net";
const subscribe = () => () => {};

export function useSiteOrigin(): string {
  return useSyncExternalStore(subscribe, () => window.location.origin, () => SERVER_ORIGIN);
}
