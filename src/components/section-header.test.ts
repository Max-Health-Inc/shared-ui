import { describe, expect, it } from "bun:test"
import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { SectionHeader } from "./section-header"

describe("SectionHeader", () => {
  it("titles a section with an h2 by default", () => {
    expect(renderToStaticMarkup(createElement(SectionHeader, { title: "Cases" }))).toMatch(/<h2 [^>]*>Cases<\/h2>/)
  })

  it("heads the page with an h1 when asked", () => {
    const html = renderToStaticMarkup(createElement(SectionHeader, { title: "Cases", as: "h1" }))
    expect(html).toMatch(/<h1 [^>]*>Cases<\/h1>/)
    expect(html).not.toContain("<h2")
  })
})
