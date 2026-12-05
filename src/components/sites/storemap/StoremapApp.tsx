"use client";

import { useEffect } from "react";

import { storemapMarkup } from "./markup";
import "./storemap.css";

const SITE = "/sites/storemap";

// App logic first, then the visual layer that restyles the map.
const SCRIPTS = [`${SITE}/js/app.js`, `${SITE}/fx/night-fx.js?v=8959432c`];

declare global {
  interface Window {
    __storemapBooted?: boolean;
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
