// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest"

import { applyThemeCss, THEME_STYLE_ID } from "./apply-theme"

const sheets = () => document.head.querySelectorAll(`#${THEME_STYLE_ID}`)

beforeEach(() => {
  document.head.innerHTML = ""
})

describe("applyThemeCss", () => {
  it("writes the theme into one style element", () => {
    applyThemeCss(":root{--radius:0}")
    expect(sheets()).toHaveLength(1)
    expect(sheets()[0]!.textContent).toBe(":root{--radius:0}")
    expect(THEME_STYLE_ID).toBe("site-theme")
  })

  it("replaces the theme on later calls", () => {
    applyThemeCss(":root{--radius:0}")
    applyThemeCss(":root{--radius:1rem}")
    expect(sheets()).toHaveLength(1)
    expect(sheets()[0]!.textContent).toBe(":root{--radius:1rem}")
  })
})
