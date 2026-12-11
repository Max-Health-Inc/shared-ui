/**
 * Vite plugin that writes the pre-paint theme script (`themeScript`) into an SPA's
 * `index.html` right after `<meta charset>` (first in `<head>` without one), so a stored theme
 * applies before anything paints and the encoding stays declared within the first 1024 bytes. Pass the same options as the app's `<ThemeProvider>`.
 *
 * Usage in an app's `vite.config.ts`:
 * ```ts
 * import { themeScriptPlugin } from "@max-health-inc/shared-ui/vite"
 * export default defineConfig({ plugins: [react(), themeScriptPlugin(THEME_OPTIONS)] })
 * ```
 */
import { themeScript } from "../lib/theme.js"

const CHARSET_META = /<meta\s+charset=[^>]*>/i

/**
 * @param {import("../lib/theme.js").ThemeScriptOptions} [options]
 * @returns {import("vite").Plugin}
 */
export function themeScriptPlugin(options = {}) {
  const children = themeScript(options)

  return {
    name: "maxhealth-theme-script",
    transformIndexHtml: (html) => {
      const charset = CHARSET_META.exec(html)
      if (!charset) return [{ tag: "script", children, injectTo: "head-prepend" }]
      const at = charset.index + charset[0].length
      return `${html.slice(0, at)}<script>${children}</script>${html.slice(at)}`
    },
  }
}
