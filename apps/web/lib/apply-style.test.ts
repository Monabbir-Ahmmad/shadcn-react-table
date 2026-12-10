// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

type Module = typeof import("./apply-style")

let applyStyle: Module["applyStyle"]

const links = () =>
  Array.from(
    document.head.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"]')
  )
const html = () => document.documentElement.className

beforeEach(async () => {
  vi.resetModules()
  ;({ applyStyle } = await import("./apply-style"))
  document.head.innerHTML = ""
  document.documentElement.className = "dark style-vega"
})

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe("applyStyle", () => {
  it("drops a linked sheet when going back to the default style", () => {
    const stale = document.createElement("link")
    stale.rel = "stylesheet"
    stale.id = "site-style-sheet"
    document.head.appendChild(stale)
    applyStyle("vega", "/base")
    expect(links()).toHaveLength(0)
    expect(html()).toBe("dark style-vega")
    expect(document.head.querySelector("style")).toBeNull()
  })

  it("swaps the class only once the new sheet has loaded", () => {
    applyStyle("nova", "/base")
    expect(links()).toHaveLength(1)
    expect(links()[0]!.getAttribute("href")).toBe("/base/styles/style-nova.css")
    expect(html()).toBe("dark style-vega")
    links()[0]!.dispatchEvent(new Event("load"))
    expect(links()[0]!.id).toBe("site-style-sheet")
    expect(html()).toBe("dark style-nova")
  })

  it("lets the last pick win while a sheet is still loading", () => {
    applyStyle("nova", "/base")
    applyStyle("lyra", "/base")
    expect(links().map((l) => l.dataset.style)).toEqual(["lyra"])
    links()[0]!.dispatchEvent(new Event("load"))
    expect(html()).toBe("dark style-lyra")
  })

  it("cancels a loading sheet when going back to the default", () => {
    applyStyle("nova", "/base")
    applyStyle("vega", "/base")
    expect(links()).toHaveLength(0)
    expect(html()).toBe("dark style-vega")
  })

  it("keeps the current style when a sheet fails to load", () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {})
    applyStyle("nova", "/base")
    links()[0]!.dispatchEvent(new Event("error"))
    expect(links()).toHaveLength(0)
    expect(html()).toBe("dark style-vega")
    expect(error).toHaveBeenCalledOnce()
  })

  it("marks a loaded sheet", () => {
    applyStyle("nova", "/base")
    links()[0]!.dispatchEvent(new Event("load"))
    expect(links()[0]!.hasAttribute("data-loaded")).toBe(true)
  })

  describe("with the head script's sheet", () => {
    function headSheet(loaded: boolean) {
      const sheet = document.createElement("link")
      sheet.rel = "stylesheet"
      sheet.id = "site-style-sheet"
      sheet.setAttribute("data-style", "nova")
      if (loaded) sheet.setAttribute("data-loaded", "")
      document.head.appendChild(sheet)
      return sheet
    }

    it("swaps at once when it has loaded", () => {
      headSheet(true)
      applyStyle("nova", "/base")
      expect(links()).toHaveLength(1)
      expect(html()).toBe("dark style-nova")
    })

    it("waits for it while it is still loading", () => {
      const sheet = headSheet(false)
      applyStyle("nova", "/base")
      expect(links()).toEqual([sheet])
      expect(html()).toBe("dark style-vega")
      sheet.dispatchEvent(new Event("load"))
      expect(html()).toBe("dark style-nova")
    })

    it("puts the default back when it fails", () => {
      vi.spyOn(console, "error").mockImplementation(() => {})
      document.documentElement.className = "dark style-nova"
      const sheet = headSheet(false)
      applyStyle("nova", "/base")
      sheet.dispatchEvent(new Event("error"))
      expect(links()).toHaveLength(0)
      expect(html()).toBe("dark style-vega")
    })

    it("drops it for a different pick", () => {
      headSheet(false)
      applyStyle("lyra", "/base")
      links()
        .find((l) => l.dataset.style === "lyra")!
        .dispatchEvent(new Event("load"))
      expect(links().map((l) => l.dataset.style)).toEqual(["lyra"])
      expect(html()).toBe("dark style-lyra")
    })
  })

  it("links a style once when picked twice", () => {
    applyStyle("nova", "/base")
    applyStyle("nova", "/base")
    expect(links()).toHaveLength(1)
  })

  it("suppresses transitions for the swap only", () => {
    vi.useFakeTimers()
    document.documentElement.className = "dark style-nova"
    applyStyle("vega", "/base")
    expect(html()).toBe("dark style-vega")
    expect(document.head.querySelector("style")?.textContent).toContain(
      "transition:none"
    )
    vi.advanceTimersByTime(1)
    expect(document.head.querySelector("style")).toBeNull()
  })
})
