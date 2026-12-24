import { describe, expect, it } from "vitest"

import { findDependencyProblems } from "./registry-imports.mjs"

const problems = (
  content: string,
  dependencies: string[] = [],
  registryDependencies: string[] = []
) =>
  findDependencyProblems({
    files: [{ target: "components/ui/data-table/file.tsx", content }],
    dependencies,
    registryDependencies,
  })

describe("findDependencyProblems", () => {
  it.each([
    ["a static import", `import { a } from "pkg"`],
    ["a comment with a quote", `import { a, // it's used\n b } from "pkg"`],
    ["a side-effect import", `import "pkg/style.css"`],
    ["a dynamic import", `const Lazy = lazy(() => import("pkg"))`],
    ["a re-export", `export { a } from "pkg/sub"`],
    ["a star re-export", `export * from "pkg"`],
    ["a type-only import", `import type { A } from "pkg"`],
    ["an import type", `type A = import("pkg").A`],
  ])("finds the package of %s", (_, content) => {
    expect(problems(content)).toEqual([
      "npm package pkg is imported but not declared",
    ])
    expect(problems(content, ["pkg@^1.0.0"])).toEqual([])
  })

  it("finds the shadcn primitives", () => {
    const content = `const Chart = lazy(() => import("@/components/ui/chart"))`
    expect(problems(content)).toEqual([
      "shadcn primitive chart is imported but not declared",
    ])
    expect(problems(content, [], ["chart"])).toEqual([])
  })

  it("reports what is declared but not imported", () => {
    // A comment or a text is no import.
    const content = `// import "@scope/a"\nexport const b = 'import "b"'`
    expect(problems(content, ["@scope/a@^1.0.0"], ["b"])).toEqual([
      "npm package @scope/a is declared but not imported",
      "shadcn primitive b is declared but not imported",
    ])
  })

  it("asks for nothing the consumer's app has", () => {
    const content = `
      import * as React from "react"
      import { flushSync } from "react-dom"
      import { cn } from "@/lib/utils"
      import { dt } from "../core/internal"`
    expect(problems(content)).toEqual([])
  })
})
