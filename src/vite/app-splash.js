/**
 * Vite plugin that paints the app's icon, floating, in `index.html` itself, so the page is
 * never blank while the bundle loads and the app works out what to show. It leaves on its
 * own as soon as the app draws anything into its root element. A build runs the entry
 * script only after that first paint.
 *
 * ```ts
 * import { appSplashPlugin } from "@max-health-inc/shared-ui/vite"
 * export default defineConfig({ plugins: [react(), appSplashPlugin({ icon: BotMessageSquare })] })
 * ```
 */
import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import {
  APP_SPLASH_CLASS,
  APP_SPLASH_FADE_MS,
  APP_SPLASH_FLOAT,
  APP_SPLASH_ID,
  APP_SPLASH_STYLE,
  alignSplashFloat,
  bootAfterFirstPaint,
  dismissSplashWhenRootPaints,
} from "../lib/app-splash.js"

const ENTRY_SCRIPT = /<script\b([^>]*)\bsrc="([^"]+)"([^>]*)><\/script>/g

/**
 * @param {string} html
 * @param {Set<string>} entries
 */
function deferEntryScripts(html, entries) {
  return html.replace(ENTRY_SCRIPT, (tag, before, src, after) => {
    const attrs = `${before} ${after}`
    if (!/\btype="module"/.test(attrs) || ![...entries].some((file) => src.endsWith(`/${file}`))) return tag
    const crossorigin = /\bcrossorigin\b/.test(attrs) ? " crossorigin" : ""
    return `<link rel="modulepreload"${crossorigin} href="${src}"><script type="module">(${bootAfterFirstPaint.toString()})(${JSON.stringify(src)})</script>`
  })
}

/**
 * @param {import("./app-splash").AppSplashOptions} options
 * @returns {import("vite").Plugin}
 */
export function appSplashPlugin({ icon, label = "Loading", rootId = "root" }) {
  const svg = typeof icon === "string" ? icon : renderToStaticMarkup(createElement(icon, { "aria-hidden": "true" }))
  const id = JSON.stringify(APP_SPLASH_ID)
  const script = [
    `(${alignSplashFloat.toString()})(document.getElementById(${id}),${JSON.stringify(APP_SPLASH_FLOAT)})`,
    `(${dismissSplashWhenRootPaints.toString()})(${id},${JSON.stringify(rootId)},${APP_SPLASH_FADE_MS})`,
  ].join(";")

  return {
    name: "maxhealth-app-splash",
    transformIndexHtml: {
      order: "post",
      handler: (html, ctx) => {
        const tags = [
          { tag: "style", children: APP_SPLASH_STYLE, injectTo: "head" },
          { tag: "div", attrs: { id: APP_SPLASH_ID, class: APP_SPLASH_CLASS, role: "status", "aria-label": label }, children: svg, injectTo: "body-prepend" },
          { tag: "script", children: script, injectTo: "body" },
        ]
        if (!ctx.bundle) return tags
        const entries = new Set(Object.values(ctx.bundle).filter((out) => out.type === "chunk" && out.isEntry).map((out) => out.fileName))
        return { html: deferEntryScripts(html, entries), tags }
      },
    },
  }
}
