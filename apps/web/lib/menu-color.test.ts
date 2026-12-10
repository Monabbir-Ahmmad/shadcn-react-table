// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from "vitest"

import { applyMenuColor } from "./menu-color"

let cleanup: (() => void) | undefined

function menu(translucent: "class" | "attr" | "none" = "class") {
  const el = document.createElement("div")
  el.className = "cn-menu-target"
  if (translucent === "class") el.classList.add("cn-menu-translucent")
  if (translucent === "attr") el.setAttribute("data-menu-translucent", "")
  document.body.appendChild(el)
  return el
}

/** Lets the observer fire, then the animation frame it schedules. */
async function flush() {
  await new Promise((resolve) => setTimeout(resolve, 0))
  await new Promise((resolve) => requestAnimationFrame(() => resolve(null)))
}

beforeEach(() => {
  document.body.innerHTML = ""
})

afterEach(() => {
  cleanup?.()
  cleanup = undefined
})

describe("applyMenuColor", () => {
  it("gives inverted menus the dark class, and takes it back", () => {
    const el = menu()
    cleanup = applyMenuColor("inverted")
    expect(el.classList.contains("dark")).toBe(true)
    cleanup()
    cleanup = applyMenuColor("default")
    expect(el.classList.contains("dark")).toBe(false)
  })

  it("makes a translucent menu solid, keeping it findable", () => {
    const el = menu("class")
    cleanup = applyMenuColor("default")
    expect(el.classList.contains("cn-menu-translucent")).toBe(false)
    expect(el.hasAttribute("data-menu-translucent")).toBe(true)
  })

  it("makes a solid menu translucent again", () => {
    const el = menu("attr")
    cleanup = applyMenuColor("default-translucent")
    expect(el.classList.contains("cn-menu-translucent")).toBe(true)
    expect(el.hasAttribute("data-menu-translucent")).toBe(false)
  })

  it("styles menus that open later", async () => {
    cleanup = applyMenuColor("inverted")
    const el = menu("class")
    await flush()
    expect(el.classList.contains("dark")).toBe(true)
    expect(el.classList.contains("cn-menu-translucent")).toBe(false)
  })

  it("stops watching once cleaned up", async () => {
    cleanup = applyMenuColor("inverted")
    cleanup()
    cleanup = undefined
    const el = menu("class")
    await flush()
    expect(el.classList.contains("dark")).toBe(false)
    expect(el.classList.contains("cn-menu-translucent")).toBe(true)
  })

  it("leaves a closing menu alone, so its exit animation can finish", () => {
    const el = menu("attr")
    el.dataset.state = "closed"
    cleanup = applyMenuColor("inverted-translucent")
    expect(el.classList.contains("cn-menu-translucent")).toBe(false)
    expect(el.classList.contains("dark")).toBe(false)
    expect(el.hasAttribute("data-menu-translucent")).toBe(true)
  })

  it("turns transitions back on after the swap", () => {
    const el = menu()
    cleanup = applyMenuColor("inverted-translucent")
    expect(el.style.transition).toBe("")
  })
})
