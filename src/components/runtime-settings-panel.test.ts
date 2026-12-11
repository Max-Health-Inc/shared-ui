import { describe, expect, it } from "bun:test"
import { Window } from "happy-dom"
import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { RuntimeSettingsPanel, type RuntimeSetting } from "./runtime-settings-panel"

const SETTINGS: RuntimeSetting[] = [
  { key: "api_key", label: "API key", description: "d", secret: true, set: true, source: "database", value: null },
  { key: "client_id", label: "Client id", description: "d", secret: false, set: true, source: "environment", value: null },
  { key: "region", label: "Region", description: "d", secret: false, set: true, source: "database", value: "eu" },
  { key: "hook", label: "Hook", description: "d", secret: true, set: false, source: "unset", value: null },
]

function render(canStoreSecrets = true) {
  const doc = new Window().document
  const props = { settings: SETTINGS, canStoreSecrets, onSave: () => Promise.resolve(true), onClear: () => Promise.resolve() }
  doc.body.innerHTML = renderToStaticMarkup(createElement(RuntimeSettingsPanel, props))
  return doc
}

describe("RuntimeSettingsPanel", () => {
  it("masks secrets and shows a stored plain value only as a placeholder", () => {
    const doc = render()
    expect(doc.querySelector("#setting-api_key")?.getAttribute("type")).toBe("password")
    expect(doc.querySelector("#setting-api_key")?.getAttribute("value")).toBe("")
    expect(doc.querySelector("#setting-region")?.getAttribute("placeholder")).toBe("eu")
  })

  it("offers Clear only for a stored value", () => {
    const clears = [...render().querySelectorAll("button")].filter((b) => b.textContent.includes("Clear"))
    expect(clears).toHaveLength(2)
  })

  it("locks secret fields and warns when secrets cannot be stored", () => {
    const doc = render(false)
    expect(doc.querySelector("[role=alert]")).not.toBeNull()
    expect(doc.querySelector("#setting-hook")?.hasAttribute("disabled")).toBe(true)
    expect(doc.querySelector("#setting-client_id")?.hasAttribute("disabled")).toBe(false)
  })

  it("cannot save while every field is blank", () => {
    const save = [...render().querySelectorAll("button")].find((b) => b.textContent.includes("Save settings"))
    expect(save?.hasAttribute("disabled")).toBe(true)
  })
})
