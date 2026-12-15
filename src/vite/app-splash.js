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
import { APP_SPLASH_FADE_MS, APP_SPLASH_ID, bootAfterFirstPaint, dismissSplashWhenRootPaints } from "../lib/app-splash.js"

const STYLE = `#${APP_SPLASH_ID}{position:fixed;inset:0;z-index:2147483646;display:flex;align-items:center;justify-content:center;pointer-events:none;color:var(--foreground,currentColor);transition:opacity ${APP_SPLASH_FADE_MS}ms ease-out}
#${APP_SPLASH_ID}[data-leaving]{opacity:0}
#${APP_SPLASH_ID}>svg{width:4rem;height:4rem;opacity:.9;animation:app-splash-float 2.4s ease-in-out infinite alternate}
@keyframes app-splash-float{from{transform:translateY(5px)}to{transform:translateY(-7px)}}
@media (prefers-reduced-motion:reduce){#${APP_SPLASH_ID}>svg{animation:none}}`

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
  const script = `(${dismissSplashWhenRootPaints.toString()})(${JSON.stringify(APP_SPLASH_ID)},${JSON.stringify(rootId)},${APP_SPLASH_FADE_MS})`

  return {
    name: "maxhealth-app-splash",
    transformIndexHtml: {
      order: "post",
      handler: (html, ctx) => {
        const tags = [
          { tag: "style", children: STYLE, injectTo: "head" },
          { tag: "div", attrs: { id: APP_SPLASH_ID, role: "status", "aria-label": label }, children: svg, injectTo: "body-prepend" },
          { tag: "script", children: script, injectTo: "body" },
        ]
        if (!ctx.bundle) return tags
        const entries = new Set(Object.values(ctx.bundle).filter((out) => out.type === "chunk" && out.isEntry).map((out) => out.fileName))
        return { html: deferEntryScripts(html, entries), tags }
      },
    },
  }
}
