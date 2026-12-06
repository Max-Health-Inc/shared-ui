import { describe, expect, it } from "bun:test"
import { readBrowserStorage } from "./browser-storage"

describe("readBrowserStorage", () => {
  it("reads a stored value", () => {
    expect(readBrowserStorage("k", { getItem: (key) => (key === "k" ? "v" : null) })).toBe("v")
  })

  it("is null when storage refuses the read", () => {
    const blocked = { getItem: (): string | null => { throw new DOMException("The operation is insecure.", "SecurityError") } }
    expect(readBrowserStorage("k", blocked)).toBeNull()
  })

  it("is null without storage", () => {
    expect(readBrowserStorage("k", null)).toBeNull()
  })
})
