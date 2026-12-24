import { afterEach, describe, expect, it } from "bun:test"
import type { i18n as I18nInstance } from "i18next"
import { createAppI18n, switchLanguage } from "./i18n"
import { setUiLanguage } from "./ui-language"

const translations = { _languages: ["de", "fr"], Save: ["Speichern", "Enregistrer"] }

function ready(instance: I18nInstance): Promise<void> {
  return new Promise((resolve) => {
    if (instance.isInitialized) resolve()
    else instance.on("initialized", () => resolve())
  })
}

function visit(path: string): void {
  window.history.replaceState(null, "", path)
}

describe("createAppI18n and the ?lang= link", () => {
  afterEach(() => {
    visit("/")
    window.localStorage.clear()
    document.cookie = "locale=; Expires=Thu, 01 Jan 1970 00:00:00 GMT; Path=/"
    setUiLanguage(undefined)
  })

  it("starts in the language a ?lang= link names, before the stored one", async () => {
    window.localStorage.setItem("i18nextLng", "de")
    visit("/records?lang=fr")
    const instance = createAppI18n(translations)
    await ready(instance)
    expect(instance.resolvedLanguage).toBe("fr")
  })

  it("never writes a locale cookie", async () => {
    const instance = createAppI18n(translations)
    await ready(instance)
    await switchLanguage(instance, "de")
    expect(document.cookie).not.toContain("locale=")
  })

  it("keeps a switch in the page link, replacing an earlier ?lang= and keeping the rest", async () => {
    visit("/records?tab=labs&lang=fr#top")
    const instance = createAppI18n(translations, { detect: false })
    await ready(instance)
    await switchLanguage(instance, "de")
    expect(instance.language).toBe("de")
    expect(`${window.location.pathname}${window.location.search}${window.location.hash}`).toBe("/records?tab=labs&lang=de#top")
  })
})
