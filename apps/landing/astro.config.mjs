import tailwindcss from "@tailwindcss/vite"
import { defineConfig } from "astro/config"
import { brand } from "./src/brand.ts"

export default defineConfig({
  site: brand.url,
  output: "static",
  trailingSlash: "ignore",
  build: { format: "directory", inlineStylesheets: "always" },
  compressHTML: true,
  redirects: { "/fr": "/" },
  image: { responsiveStyles: false },
  vite: { plugins: [tailwindcss()] },
})
