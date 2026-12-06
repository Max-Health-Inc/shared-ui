import { describe, expect, it } from "bun:test"
import { Window } from "happy-dom"
import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { ShareLinkExpired } from "./share-link-expired"

describe("ShareLinkExpired", () => {
  it("offers no retry, since an expired link stays expired", () => {
    const doc = new Window().document
    doc.body.innerHTML = renderToStaticMarkup(createElement(ShareLinkExpired, { description: "desc" }))
    expect(doc.querySelector("[data-slot=share-link-expired]")).not.toBeNull()
    expect(doc.querySelectorAll("button")).toHaveLength(0)
  })
})
