// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { buildStyleScript } from "./style-script"
import { KEY } from "./theme-store"

const run = () => new Function(buildStyleScript("/base"))()
const link = () =>
  document.getElementById("site-style-sheet") as HTMLLinkElement | null
const save = (value: string) => localStorage.setItem(KEY, value)

function supportBlocking() {
  Object.defineProperty(HTMLLinkElement.prototype, "blocking", {
    configurable: true,
    get: () => ({ supports: () => true }),
  })
}

beforeEach(() => {
  document.head.innerHTML = ""
  document.documentElement.className = "font-x style-vega dark"
  localStorage.clear()
})

afterEach(() => {
  Reflect.deleteProperty(HTMLLinkElement.prototype, "blocking")
  vi.restoreAllMocks()
})

describe("buildStyleScript", () => {
  it("does nothing when no style is saved", () => {
    run()
    expect(link()).toBeNull()
    expect(document.documentElement.className).toBe("font-x style-vega dark")
  })

  it("links the saved style and applies it at once where render blocking works", () => {
    supportBlocking()
    save(JSON.stringify({ style: "nova" }))
    run()
    expect(link()?.getAttribute("href")).toBe("/base/styles/style-nova.css")
    expect(link()?.getAttribute("data-style")).toBe("nova")
    expect(link()?.getAttribute("blocking")).toBe("render")
    expect(document.documentElement.className).toBe("font-x dark style-nova")
  })

  it("keeps Vega until the sheet loads where render blocking is missing", () => {
    save(JSON.stringify({ style: "nova" }))
    run()
    expect(link()?.hasAttribute("blocking")).toBe(false)
    expect(document.documentElement.className).toBe("font-x style-vega dark")
    link()!.dispatchEvent(new Event("load"))
    expect(document.documentElement.className).toBe("font-x dark style-nova")
  })

  it.each([
    ["works", true],
    ["is missing", false],
  ])("marks the sheet loaded where render blocking %s", (_, blocking) => {
    if (blocking) supportBlocking()
    save(JSON.stringify({ style: "nova" }))
    run()
    expect(link()?.hasAttribute("data-loaded")).toBe(false)
    link()!.dispatchEvent(new Event("load"))
    expect(link()?.hasAttribute("data-loaded")).toBe(true)
  })

  it("puts Vega back when the sheet fails where render blocking works", () => {
    supportBlocking()
    save(JSON.stringify({ style: "nova" }))
    run()
    link()!.dispatchEvent(new Event("error"))
    expect(link()).toBeNull()
    expect(document.documentElement.className).toBe("font-x dark style-vega")
  })

  it("drops a failed sheet and keeps Vega where render blocking is missing", () => {
    save(JSON.stringify({ style: "nova" }))
    run()
    link()!.dispatchEvent(new Event("error"))
    expect(link()).toBeNull()
    expect(document.documentElement.className).toBe("font-x style-vega dark")
  })

  it("leaves a picked style alone when the sheet fails late", () => {
    supportBlocking()
    save(JSON.stringify({ style: "nova" }))
    run()
    const sheet = link()!
    document.documentElement.className = "font-x dark style-lyra"
    sheet.dispatchEvent(new Event("error"))
    expect(document.documentElement.className).toBe("font-x dark style-lyra")
  })

  it("ignores the load of a sheet removed while loading", () => {
    save(JSON.stringify({ style: "nova" }))
    run()
    const sheet = link()!
    sheet.remove()
    sheet.dispatchEvent(new Event("load"))
    expect(document.documentElement.className).toBe("font-x style-vega dark")
  })

  it.each([
    ["the default style", JSON.stringify({ style: "vega" })],
    ["an unknown style", JSON.stringify({ style: "bogus" })],
    ["invalid JSON", "{nope"],
  ])("ignores %s", (_, value) => {
    save(value)
    expect(run).not.toThrow()
    expect(link()).toBeNull()
    expect(document.documentElement.className).toBe("font-x style-vega dark")
  })

  it("survives storage that throws", () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("denied")
    })
    expect(run).not.toThrow()
    expect(link()).toBeNull()
    expect(document.documentElement.className).toBe("font-x style-vega dark")
  })
})
