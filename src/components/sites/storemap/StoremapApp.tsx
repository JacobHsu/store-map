"use client";

import { useEffect } from "react";

import { storemapMarkup } from "./markup";
import "./storemap.css";

// NEXT_PUBLIC_BASE_PATH is set by next.config.ts (e.g. "/store-map" on GitHub Pages, "" elsewhere).
const SITE = `${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}/sites/storemap`;

// App logic first, then the visual layer that restyles the map.
const SCRIPTS = [`${SITE}/js/app.js`, `${SITE}/fx/night-fx.js?v=8959432c`];

declare global {
  interface Window {
    __storemapBooted?: boolean;
    STOREMAP_SITE?: string;
  }
}

function loadScript(src: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = src;
    script.async = false;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error(`Failed to load ${src}`));
    document.body.appendChild(script);
  });
}

export function StoremapApp() {
  useEffect(() => {
    // The page scripts declare page-wide globals; run them once per page load.
    if (window.__storemapBooted) return;
    window.__storemapBooted = true;
    window.STOREMAP_SITE = SITE;
    SCRIPTS.reduce((chain, src) => chain.then(() => loadScript(src)), Promise.resolve()).catch((error: unknown) => {
      console.error(error);
    });
  }, []);

  return (
    <>
      {/* Visual layer stylesheet; must come after the page styles above. */}
      <link rel="stylesheet" href={`${SITE}/fx/night-fx.css?v=8959432c`} precedence="storemap-fx" />
      <div dangerouslySetInnerHTML={{ __html: storemapMarkup }} />
    </>
  );
}
