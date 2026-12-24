import { describe, expect, it } from "vitest"

import { measureColumnWidth } from "./measure-column-width"

// jsdom has no canvas, so the helper uses its fallback of 8px per character.
const options = { font: "14px sans-serif", padding: 16 }

describe("measureColumnWidth", () => {
  it("fits the widest value or the header", () => {
    expect(measureColumnWidth(["abc", "abcdef"], "id", options)).toBe(
      6 * 8 + 16
    )
    expect(measureColumnWidth(["a"], "header", options)).toBe(6 * 8 + 16)
  })

  it("adds each value's inset to that value only", () => {
    expect(
      measureColumnWidth(["abcdef", "ab"], "", {
        ...options,
        valueInsets: [0, 64],
      })
    ).toBe(2 * 8 + 16 + 64)
  })

  it("caps a long value, and lets an inset come on top of the cap", () => {
    const long = "x".repeat(100)
    expect(measureColumnWidth([long], "", options)).toBe(400)
    expect(
      measureColumnWidth([long], "", { ...options, valueInsets: [32] })
    ).toBe(432)
  })

  it("does not lift the cap for a long value with a deep, short row", () => {
    const long = "x".repeat(100)
    expect(
      measureColumnWidth([long, "a"], "", {
        ...options,
        valueInsets: [0, 160],
      })
    ).toBe(400)
  })

  it("makes room for the header's controls beside the header only", () => {
    const withControls = { ...options, headerExtraWidth: 80, headerPadding: 24 }
    expect(measureColumnWidth(["a".repeat(30)], "id", withControls)).toBe(
      30 * 8 + 16
    )
    expect(measureColumnWidth(["abc"], "id", withControls)).toBe(
      2 * 8 + 24 + 80
    )
  })

  it("adds the values' own extra space to each value", () => {
    expect(
      measureColumnWidth(["abcdef"], "id", { ...options, valueExtraWidth: 30 })
    ).toBe(6 * 8 + 16 + 30)
  })

  it("keeps the minimum width", () => {
    expect(measureColumnWidth(["a"], "", { ...options, minWidth: 80 })).toBe(80)
  })
})
