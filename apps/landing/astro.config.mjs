import tailwindcss from "@tailwindcss/vite"
import { defineConfig } from "astro/config"

export default defineConfig({
  site: "https://aorta.soller.synology.me",
  output: "static",
  trailingSlash: "ignore",
  build: { format: "directory", inlineStylesheets: "always" },
  compressHTML: true,
  redirects: { "/fr": "/" },
  image: { responsiveStyles: false },
  vite: { plugins: [tailwindcss()] },
})
