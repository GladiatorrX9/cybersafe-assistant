import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";

/** Asks for the two font files with the page itself, so they arrive before the text is drawn. */
const preloadFonts: Plugin = {
  name: "preload-fonts",
  apply: "build",
  transformIndexHtml: {
    order: "post",
    handler: (_html, ctx) =>
      Object.keys(ctx.bundle ?? {})
        .filter((f) => /anek-devanagari-(latin|devanagari)-.*\.woff2$/.test(f))
        .map((f) => ({ tag: "link", attrs: { rel: "preload", as: "font", type: "font/woff2", href: `/${f}`, crossorigin: true }, injectTo: "head-prepend" as const })),
  },
};

export default defineConfig({ plugins: [react(), preloadFonts], build: { target: "es2022" } });
