import { describe, expect, it } from "bun:test"
import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { Activity } from "lucide-react"
import { AppShellFrame } from "./app-shell-frame"

describe("AppShellFrame", () => {
  it("draws the header and the main column the scenes key on, with its content inside main", () => {
    const html = renderToStaticMarkup(
      createElement(AppShellFrame, { header: { title: "Consent Manager", icon: Activity, authenticated: false, onSignOut: () => {} }, maxWidth: "max-w-3xl" }, createElement("p", null, "Sign in")),
    )
    expect(html).toContain('data-slot="app-shell"')
    expect(html).toContain("Consent Manager")
    expect(html).toMatch(/<main class="max-w-3xl [^"]*"><p>Sign in<\/p><\/main>/)
  })
})
