import { afterAll, describe, expect, it } from "bun:test"
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { createElement } from "react"
import { build } from "vite"
import { appSplashPlugin } from "./index"

const Glyph = (props: { className?: string }) => createElement("svg", { ...props, "data-glyph": "" })

function transform(plugin: ReturnType<typeof appSplashPlugin>) {
  const hook = plugin.transformIndexHtml
  if (!hook || typeof hook === "function") throw new Error("expected an ordered transformIndexHtml hook")
  return Reflect.apply(hook.handler, {}, ["<html><head></head><body></body></html>", { path: "/index.html", filename: "index.html" }])
}

describe("appSplashPlugin", () => {
  it("draws the app's icon component as a labelled status, before anything else in <body>", () => {
    const tags = transform(appSplashPlugin({ icon: Glyph, label: "Loading the app" }))
    const splash = tags.find((tag: { attrs?: Record<string, string> }) => tag.attrs?.id === "app-splash")
    expect(splash).toMatchObject({ tag: "div", injectTo: "body-prepend", attrs: { role: "status", "aria-label": "Loading the app" } })
    expect(splash.children).toContain("data-glyph")
    expect(splash.children).toContain('aria-hidden="true"')
  })

  it("takes the icon as ready SVG markup too", () => {
    const tags = transform(appSplashPlugin({ icon: "<svg data-raw></svg>" }))
    expect(tags.find((tag: { attrs?: Record<string, string> }) => tag.attrs?.id === "app-splash").children).toContain("data-raw")
  })

  describe("in a real Vite build", () => {
    const dirs: string[] = []
    afterAll(async () => {
      await Promise.all(dirs.map((dir) => rm(dir, { recursive: true, force: true })))
    })

    it("puts the splash in the page the browser paints first", async () => {
      const root = await mkdtemp(join(tmpdir(), "app-splash-"))
      dirs.push(root)
      await writeFile(
        join(root, "index.html"),
        '<!doctype html><html><head><title>t</title></head><body><div id="root"></div><script type="module" src="./main.js"></script></body></html>',
      )
      await writeFile(join(root, "main.js"), "document.title = 'ok'\n")
      await build({ root, configFile: false, logLevel: "silent", plugins: [appSplashPlugin({ icon: Glyph })], build: { outDir: join(root, "dist") } })

      const html = await readFile(join(root, "dist", "index.html"), "utf8")
      expect(html.indexOf('id="app-splash"')).toBeLessThan(html.indexOf('id="root"'))
      expect(html).toContain("dismissSplashWhenRootPaints")
    }, 30_000)

    it("fetches the entry at once but runs it only after the splash has painted", async () => {
      const root = await mkdtemp(join(tmpdir(), "app-splash-"))
      dirs.push(root)
      await writeFile(
        join(root, "index.html"),
        '<!doctype html><html><head><title>t</title></head><body><div id="root"></div><script type="module" src="./main.js"></script></body></html>',
      )
      await writeFile(join(root, "main.js"), "document.title = 'ok'\n")
      await build({ root, configFile: false, logLevel: "silent", plugins: [appSplashPlugin({ icon: Glyph })], build: { outDir: join(root, "dist") } })

      const html = await readFile(join(root, "dist", "index.html"), "utf8")
      const entry = /<link rel="modulepreload" crossorigin href="(\/assets\/index-[^"]+\.js)">/.exec(html)?.[1]
      expect(entry).toBeDefined()
      expect(html).not.toContain(`src="${entry}"`)
      expect(html).toContain(`bootAfterFirstPaint`)
      expect(html).toContain(`(${JSON.stringify(entry)})</script>`)
    }, 30_000)
  })
})
