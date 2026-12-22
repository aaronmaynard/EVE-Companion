import { cp } from "node:fs/promises";
import { resolve } from "node:path";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { VitePWA } from "vite-plugin-pwa";

function copySsoCallbackPage() {
  let projectRoot = process.cwd();
  let outputDirectory = resolve(projectRoot, "dist");

  return {
    name: "copy-sso-callback-page",
    apply: "build" as const,
    configResolved(config: { root: string; build: { outDir: string } }) {
      projectRoot = config.root;
      outputDirectory = resolve(projectRoot, config.build.outDir);
    },
    async closeBundle() {
      await cp(
        resolve(projectRoot, "docs/spikes/m0"),
        resolve(outputDirectory, "docs/spikes/m0"),
        { recursive: true },
      );
      await cp(
        resolve(outputDirectory, "index.html"),
        resolve(outputDirectory, "404.html"),
      );
    },
  };
}

export default defineConfig({
  base: "/EVE-Companion/",
  plugins: [
    react(),
    copySsoCallbackPage(),
    VitePWA({
      registerType: "autoUpdate",
      includeAssets: ["app-icon.svg", "favicon.ico", "apple-touch-icon-180x180.png"],
      manifest: {
        name: "Eagle Company's Mobile Companion",
        short_name: "Eagle Companion",
        description: "An unofficial, read-only mobile companion for EVE Online.",
        theme_color: "#091317",
        background_color: "#091317",
        display: "standalone",
        scope: "/EVE-Companion/",
        start_url: "/EVE-Companion/",
        icons: [
          {
            src: "pwa-64x64.png",
            sizes: "64x64",
            type: "image/png",
          },
          {
            src: "pwa-192x192.png",
            sizes: "192x192",
            type: "image/png",
          },
          {
            src: "pwa-512x512.png",
            sizes: "512x512",
            type: "image/png",
          },
          {
            src: "maskable-icon-512x512.png",
            sizes: "512x512",
            type: "image/png",
            purpose: "maskable",
          },
        ],
      },
      workbox: {
        globPatterns: ["**/*.{css,html,js,png,svg,woff2,webmanifest}"],
        navigateFallbackDenylist: [/^\/EVE-Companion\/docs\/spikes\/m0(?:\/|$)/],
      },
    }),
  ],
});
