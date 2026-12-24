import { describe, expect, it } from "vitest"

import {
  MODE_FNS,
  SUBSTRING_MODES,
  VALUELESS_MODES,
  getModeFn,
  isInactive,
} from "./filter-modes"

describe("text modes", () => {
  it.each([
    ["contains", "Hello World", "world", true],
    ["contains", "Hello World", "xyz", false],
    ["equals", "ABC", "abc", true],
    ["equals", "ABC", "ab", false],
    ["notEquals", "ABC", "abc", false],
    ["notEquals", "ABC", "xyz", true],
    ["startsWith", "Hello", "he", true],
    ["startsWith", "Hello", "lo", false],
    ["endsWith", "Hello", "LO", true],
    ["endsWith", "Hello", "he", false],
  ] as const)("%s(%j, %j) -> %j", (mode, cell, val, expected) => {
    expect(MODE_FNS[mode](cell, val)).toBe(expected)
  })

  it("fuzzy matches out-of-order / gapped characters, contains does not", () => {
    expect(MODE_FNS.fuzzy("Joanna", "jna")).toBe(true)
    expect(MODE_FNS.contains("Joanna", "jna")).toBe(false)
    expect(MODE_FNS.fuzzy("Joanna", "xyz")).toBe(false)
  })

  it("fuzzy still matches plain substrings and ignores case", () => {
    expect(MODE_FNS.fuzzy("Hello World", "WORLD")).toBe(true)
  })

  it("coerces non-string cells to strings", () => {
    expect(MODE_FNS.contains(12345, "234")).toBe(true)
    expect(MODE_FNS.equals(null, "")).toBe(true)
  })
})

describe("empty / notEmpty", () => {
  it.each([
    [null, true],
    [undefined, true],
    ["", true],
    [[], true],
    [0, false],
    ["a", false],
    [[""], false],
  ])("empty(%j) -> %j", (cell, expected) => {
    expect(MODE_FNS.empty(cell, undefined)).toBe(expected)
    expect(MODE_FNS.notEmpty(cell, undefined)).toBe(!expected)
  })
})

describe("numeric modes", () => {
  it.each([
    ["greaterThan", 5, 3, true],
    ["greaterThan", 3, 3, false],
    ["greaterThanOrEqualTo", 3, 3, true],
    ["lessThan", 2, 3, true],
    ["lessThanOrEqualTo", 3, 3, true],
  ] as const)("%s(%j, %j) -> %j", (mode, cell, val, expected) => {
    expect(MODE_FNS[mode](cell, val)).toBe(expected)
  })

  it("coerces numeric strings", () => {
    expect(MODE_FNS.greaterThan("10", "9")).toBe(true)
  })

  // KNOWN QUIRK: parseFloat-based coercion accepts trailing garbage.
  it("parseFloat coercion: '12abc' behaves as 12", () => {
    expect(MODE_FNS.greaterThan("12abc", 10)).toBe(true)
  })

  it("non-numeric cells never match ordering modes", () => {
    expect(MODE_FNS.greaterThan("abc", 1)).toBe(false)
    expect(MODE_FNS.lessThan("abc", 1)).toBe(false)
  })

  describe("between / betweenInclusive", () => {
    it("between is exclusive of both bounds", () => {
      expect(MODE_FNS.between(5, [1, 10])).toBe(true)
      expect(MODE_FNS.between(1, [1, 10])).toBe(false)
      expect(MODE_FNS.between(10, [1, 10])).toBe(false)
    })

    it("betweenInclusive includes the bounds", () => {
      expect(MODE_FNS.betweenInclusive(1, [1, 10])).toBe(true)
      expect(MODE_FNS.betweenInclusive(10, [1, 10])).toBe(true)
      expect(MODE_FNS.betweenInclusive(11, [1, 10])).toBe(false)
    })

    it("a blank bound is an open end", () => {
      expect(MODE_FNS.between(100, ["", 200])).toBe(true)
      expect(MODE_FNS.between(100, [50, ""])).toBe(true)
    })

    it("both bounds blank matches nothing", () => {
      expect(MODE_FNS.between(100, ["", ""])).toBe(false)
    })

    it("NaN cell matches nothing", () => {
      expect(MODE_FNS.between("abc", [1, 10])).toBe(false)
    })
  })
})

describe("date modes", () => {
  // Local-time Date constructors avoid string-parsing timezone variance.
  const jan5Morning = new Date(2024, 0, 5, 10, 0)
  const jan5Midnight = new Date(2024, 0, 5, 0, 0)
  const jan4 = new Date(2024, 0, 4, 12, 0)
  const jan6 = new Date(2024, 0, 6, 12, 0)

  it("before: cell strictly earlier than start-of-day of the filter", () => {
    expect(MODE_FNS.before(jan4, jan5Morning)).toBe(true)
    expect(MODE_FNS.before(jan5Midnight, jan5Morning)).toBe(false)
  })

  // The filter date is a whole day, so a cell later on the same date is not
  // "after" it; only a later date is.
  it("after: same-day cell with a later clock time does not match", () => {
    expect(MODE_FNS.after(jan5Morning, jan5Midnight)).toBe(false)
    expect(MODE_FNS.after(jan6, jan5Morning)).toBe(true)
    expect(MODE_FNS.after(jan4, jan5Morning)).toBe(false)
  })

  it("unparseable dates never match", () => {
    expect(MODE_FNS.after("not-a-date", jan5Morning)).toBe(false)
    expect(MODE_FNS.before(jan4, "not-a-date")).toBe(false)
  })

  describe("betweenDates", () => {
    it("inclusive of same-day boundaries via start-of-day flooring", () => {
      expect(MODE_FNS.betweenDates(jan5Morning, [jan5Midnight, jan6])).toBe(
        true
      )
      expect(MODE_FNS.betweenDates(jan4, [jan5Midnight, jan6])).toBe(false)
    })

    it("open-ended ranges work with one bound", () => {
      expect(MODE_FNS.betweenDates(jan6, [jan5Midnight, null])).toBe(true)
      expect(MODE_FNS.betweenDates(jan4, [null, jan5Midnight])).toBe(true)
    })

    it("no bounds matches nothing", () => {
      expect(MODE_FNS.betweenDates(jan5Morning, [null, null])).toBe(false)
      expect(MODE_FNS.betweenDates(jan5Morning, "not-an-array")).toBe(false)
    })
  })
})

describe("fixed modes", () => {
  it("equalsString is case-sensitive exact match", () => {
    expect(MODE_FNS.equalsString("ABC", "ABC")).toBe(true)
    expect(MODE_FNS.equalsString("ABC", "abc")).toBe(false)
  })

  it("arrIncludesSome matches membership; empty selection matches all", () => {
    expect(MODE_FNS.arrIncludesSome("a", ["a", "b"])).toBe(true)
    expect(MODE_FNS.arrIncludesSome("c", ["a", "b"])).toBe(false)
    expect(MODE_FNS.arrIncludesSome("anything", [])).toBe(true)
  })

  it("equalsBool compares truthiness", () => {
    expect(MODE_FNS.equalsBool(true, true)).toBe(true)
    expect(MODE_FNS.equalsBool(0, false)).toBe(true)
    expect(MODE_FNS.equalsBool("x", true)).toBe(true)
  })
})

describe("cells that hold a list", () => {
  const tags = ["red", "blue"]

  it("match an option that is one of their entries", () => {
    expect(MODE_FNS.arrIncludesSome(tags, ["blue", "green"])).toBe(true)
    expect(MODE_FNS.arrIncludesSome(tags, ["green"])).toBe(false)
    expect(MODE_FNS.equalsString(tags, "red")).toBe(true)
    expect(MODE_FNS.equalsString(tags, "green")).toBe(false)
  })

  it("match the whole list, the option without `getUniqueValues`", () => {
    expect(MODE_FNS.arrIncludesSome(tags, ["red,blue"])).toBe(true)
    expect(MODE_FNS.equalsString(tags, "red,blue")).toBe(true)
  })
})

describe.each(["range", "range-slider"])("equals on a %s column", (variant) => {
  const equals = getModeFn("equals", variant)!
  const notEquals = getModeFn("notEquals", variant)!

  it.each([
    [10, "10.0", true],
    [1.5, "1.50", true],
    [7, "007", true],
    [1000, "1e3", true],
    ["10.0", "10", true],
    [10, "11", false],
    // Not zero.
    [null, "0", false],
    ["", "0", false],
    // Not a number: compared as text.
    ["10 kg", "10", false],
    ["n/a", "N/A", true],
  ])("%j, %j -> %j", (cell, value, expected) => {
    expect(equals(cell, value)).toBe(expected)
    expect(notEquals(cell, value)).toBe(!expected)
  })
})

describe("mode sets and isInactive", () => {
  it("valueless modes are exactly empty/notEmpty", () => {
    expect([...VALUELESS_MODES].sort()).toEqual(["empty", "notEmpty"])
  })

  it("substring modes drive highlighting", () => {
    expect(SUBSTRING_MODES.has("contains")).toBe(true)
    expect(SUBSTRING_MODES.has("between")).toBe(false)
  })

  it.each([
    [null, true],
    ["", true],
    [["", null], true],
    ["0", false],
    [0, false],
    [["", "5"], false],
  ])("isInactive(%j) -> %j", (value, expected) => {
    expect(isInactive(value)).toBe(expected)
  })
})

// Bounds use full local datetimes: date-only ISO strings parse as UTC while
// startOfDay/endOfDay are local, which would make these zone-dependent.
describe("date modes treat the boundary as a whole day", () => {
  it("betweenDates includes a datetime later on the end day", () => {
    expect(
      MODE_FNS.betweenDates("2025-01-10T15:00:00", [
        "2025-01-01T00:00:00",
        "2025-01-10T00:00:00",
      ])
    ).toBe(true)
    expect(
      MODE_FNS.betweenDates("2025-01-11T00:00:01", [
        "2025-01-01T00:00:00",
        "2025-01-10T00:00:00",
      ])
    ).toBe(false)
  })

  it("after excludes datetimes on the same day", () => {
    expect(MODE_FNS.after("2025-01-10T15:00:00", "2025-01-10T00:00:00")).toBe(
      false
    )
    expect(MODE_FNS.after("2025-01-11T00:00:01", "2025-01-10T00:00:00")).toBe(
      true
    )
  })

  it("before excludes datetimes on the same day", () => {
    expect(MODE_FNS.before("2025-01-10T15:00:00", "2025-01-10T00:00:00")).toBe(
      false
    )
    expect(MODE_FNS.before("2025-01-09T23:59:59", "2025-01-10T00:00:00")).toBe(
      true
    )
  })
})

describe("equals / notEquals on date columns compare whole days", () => {
  const picked = new Date(2025, 0, 10)
  const cells: [cell: unknown, sameDay: boolean][] = [
    [new Date(2025, 0, 10), true],
    [new Date(2025, 0, 10, 23, 59), true],
    [new Date(2025, 0, 10, 12).toISOString(), true],
    [new Date(2025, 0, 10, 12).getTime(), true],
    ["2025-01-10", true],
    [new Date(2025, 0, 11), false],
    ["2025-01-09", false],
    [null, false],
    ["not a date", false],
  ]

  it.each(["date", "date-range"])("%s", (variant) => {
    const equals = getModeFn("equals", variant)!
    const notEquals = getModeFn("notEquals", variant)!
    for (const [cell, sameDay] of cells) {
      expect(equals(cell, picked), String(cell)).toBe(sameDay)
      expect(notEquals(cell, picked), String(cell)).toBe(!sameDay)
    }
  })
})
