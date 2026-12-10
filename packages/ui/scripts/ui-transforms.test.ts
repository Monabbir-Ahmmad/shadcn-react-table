import { describe, expect, it } from "vitest"

import { fitComponent, hookClasses, sheetRules } from "./ui-transforms.mjs"

describe("fitComponent", () => {
  it("points the cn placeholder at the shared utils", () => {
    const { text } = fitComponent(`import { cn } from "cn"\n`, "x.tsx")
    expect(text).toBe(`import { cn } from "@workspace/ui/lib/utils"\n`)
  })

  it("rewrites registry imports and reports them", () => {
    const r = fitComponent(
      `import { Button } from "@/registry/bases/radix/ui/button"\n`,
      "x.tsx"
    )
    expect(r.text).toContain(`from "@workspace/ui/components/button"`)
    expect(r.components).toEqual(["button"])
  })

  it("turns icon placeholders into lucide icons, keeping other props", () => {
    const src =
      `import { IconPlaceholder } from "@/app/(create)/components/icon-placeholder"\n` +
      `<IconPlaceholder lucide="ChevronDownIcon" tabler="IconChevronDown" hugeicons="ArrowDown01Icon" phosphor="CaretDownIcon" remixicon="RiArrowDownSLine" className="size-4" />\n` +
      `<IconPlaceholder lucide="CheckIcon" tabler="IconCheck" hugeicons="Tick02Icon" phosphor="CheckIcon" remixicon="RiCheckLine" {...props} />\n`
    const r = fitComponent(src, "x.tsx")
    expect(r.text).toContain(
      `import { CheckIcon, ChevronDownIcon } from "lucide-react"`
    )
    expect(r.text).toContain(`<ChevronDownIcon className="size-4" />`)
    expect(r.text).toContain(`<CheckIcon {...props} />`)
    expect(r.text).not.toMatch(/IconPlaceholder|@\/registry|@\/app/)
    expect(r.icons).toEqual(["CheckIcon", "ChevronDownIcon"])
  })

  it("refuses an import it cannot map", () => {
    expect(() =>
      fitComponent(`import { x } from "@/lib/other"\n`, "x.tsx")
    ).toThrow(/x\.tsx/)
  })
})

describe("hookClasses", () => {
  it("lists hook classes without markers", () => {
    expect(
      hookClasses(`"cn-menu-target cn-select-content cn-select-content z-50"`)
    ).toEqual(["cn-select-content"])
  })
})

describe("sheetRules", () => {
  it("finds the rules a sheet defines", () => {
    expect(
      sheetRules(`.style-x { .cn-button-size-xs { } .cn-alert { } }`)
    ).toEqual(new Set(["cn-button-size-xs", "cn-alert"]))
  })
})
