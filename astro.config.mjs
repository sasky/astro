import { defineConfig, fontProviders } from "astro/config";
import mdx from "@astrojs/mdx";
import { satteri } from "@astrojs/markdown-satteri";
import { onTips } from "./src/markdown/on-tips";
import { metaToData } from "./src/shiki/meta-to-data";
import terminal from "./src/shiki/sasky-terminal.json" with { type: "json" };

// The share-image card pages (/og, /og/<page path>) exist in `astro dev` only;
// `npm run og` screenshots them. See src/og/card-page.astro.
const ogCardPages = {
  name: "og-card-pages",
  hooks: {
    "astro:config:setup": ({ command, injectRoute }) => {
      if (command === "dev") injectRoute({ pattern: "/og/[...card]", entrypoint: "./src/og/card-page.astro" });
    },
  },
};

const subsets = ["latin", "latin-ext"];
const common = { provider: fontProviders.fontsource(), subsets, formats: ["woff2"], display: "swap" };

// https://astro.build/config
export default defineConfig({
  site: "https://sasky.nz",
  // Pages build as code.html etc., which Netlify serves at /code.
  trailingSlash: "never",
  build: { format: "file" },
  // Self-hosted fonts. Each theme layout renders <Font> for its own families only.
  fonts: [
    {
      // From Google, which can serve only the axes the design uses (opsz and
      // wght, as in the boards). Fontsource serves Fraunces's "full" variable
      // font, with SOFT and WONK too, at twice the size. Still self-hosted.
      ...common,
      provider: fontProviders.google(),
      name: "Fraunces",
      cssVariable: "--font-fraunces",
      weights: ["100 900"],
      styles: ["normal", "italic"],
      fallbacks: ["Georgia", "serif"],
      options: { experimental: { variableAxis: { opsz: [["9", "144"]] } } },
    },
    {
      ...common,
      name: "Source Sans 3",
      cssVariable: "--font-source-sans",
      // Variable: one file per style instead of one per weight.
      weights: ["400 700"],
      styles: ["normal", "italic"],
      fallbacks: ["system-ui", "sans-serif"],
    },
    {
      ...common,
      name: "JetBrains Mono",
      cssVariable: "--font-jetbrains",
      // Variable: one file per style instead of one per weight.
      weights: ["400 800"],
      styles: ["normal", "italic"],
      fallbacks: ["Menlo", "monospace"],
    },
    { ...common, name: "Holtwood One SC", cssVariable: "--font-holtwood", weights: [400], fallbacks: ["serif"] },
    { ...common, name: "Alfa Slab One", cssVariable: "--font-alfa", weights: [400], fallbacks: ["serif"] },
    { ...common, name: "Rye", cssVariable: "--font-rye", weights: [400], fallbacks: ["serif"] },
    {
      ...common,
      name: "Oswald",
      cssVariable: "--font-oswald",
      weights: ["400 700"],
      fallbacks: ["sans-serif"],
    },
  ],
  // Code highlighting (spec 5.14) and the On tip numerals (spec 6.4); MDX
  // inherits both.
  markdown: {
    processor: satteri({ hastPlugins: [onTips] }),
    shikiConfig: { theme: terminal, transformers: [metaToData] },
  },
  integrations: [mdx(), ogCardPages],
});
