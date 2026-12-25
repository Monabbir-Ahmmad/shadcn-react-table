import { execFileSync } from "node:child_process"
import { copyFileSync, mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import process from "node:process"
import { fileURLToPath, pathToFileURL } from "node:url"
import { describe, expect, it } from "vitest"

import {
  findDependencyProblems,
  findUndeclaredPackages,
} from "./registry-imports.mjs"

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

describe("findUndeclaredPackages", () => {
  const undeclared = (content: string, dependencies: string[] = []) =>
    findUndeclaredPackages({
      files: [{ target: "components/ui/data-table/file.tsx", content }],
      dependencies,
    })

  it.each([
    ["a static import", `import { a } from "pkg"`],
    ["an import over several lines", `import {\n  a,\n  b,\n} from "pkg"`],
    ["a comment with a quote", `import { a, // it's used\n b } from "pkg"`],
    ["a default and a namespace", `import a, * as all from 'pkg'`],
    ["a side-effect import", `import "pkg/style.css"`],
    ["a re-export", `export { a } from "pkg/sub"`],
    ["a star re-export", `export * from "pkg"`],
    ["a type-only import", `import type { A } from "pkg"`],
    ["an import after other code", `const a = 1\n  import b from "pkg"`],
  ])("finds the package of %s", (_, content) => {
    expect(undeclared(content)).toEqual(["pkg"])
    expect(undeclared(content, ["pkg@^1.0.0"])).toEqual([])
  })

  it("names a package once, by its name without the path", () => {
    const content = `
      import { a } from "@scope/a/deep/file"
      import { b } from "@scope/a"
      import { c } from "c/sub"`
    expect(undeclared(content)).toEqual(["@scope/a", "c"])
    expect(undeclared(content, ["@scope/a@^1.0.0", "c@~2.1.0"])).toEqual([])
  })

  it("takes a comment or a text for no import", () => {
    const content = `
      // import "@scope/a"
      /**
       * import { b } from "b"
       */
      export const c = 'import "c"'
      export const d = Array.from("d")
      export const from = "e"`
    expect(undeclared(content)).toEqual([])
  })

  it("asks for nothing the consumer's app has", () => {
    const content = `
      import * as React from "react"
      import { flushSync } from "react-dom"
      import { Button } from "@/components/ui/button"
      import { cn } from "@/lib/utils"
      import { dt } from "../core/internal"`
    expect(undeclared(content)).toEqual([])
  })

  // A pattern that can end a comment in more than one place does not fail on
  // these blocks, it goes on for hours. So the scan runs apart, where it can
  // be stopped.
  it("is done at once with a block of comments that imports nothing", () => {
    const comment = "The rows are kept in the order the data has them in"
    const lines = (count: number, line: (index: number) => string) =>
      Array.from({ length: count }, (_, index) => line(index)).join("\n")
    const files = [
      `export interface RowOrderOptions {\n${lines(12, () => `  // ${comment}`)}\n  keepOrder: boolean\n}`,
      `export enum RowOrder {\n${lines(40, (index) => `  /** ${comment} */\n  Order${index},`)}\n}`,
    ].map((content, index) => ({ target: `file-${index}.ts`, content }))
    const script = `
      const { findUndeclaredPackages } = await import(process.argv[1])
      console.log(JSON.stringify(findUndeclaredPackages({
        files: JSON.parse(process.argv[2]),
      })))`
    const output = execFileSync(
      process.execPath,
      [
        "--input-type=module",
        "-e",
        script,
        new URL("./registry-imports.mjs", import.meta.url).href,
        JSON.stringify(files),
      ],
      { encoding: "utf8", timeout: 5_000 }
    )
    expect(JSON.parse(output)).toEqual([])
  }, 10_000)

  // What only a parse can tell is left to `findDependencyProblems`.
  it.each([
    ["a dynamic import", `const Lazy = lazy(() => import("pkg"))`],
    ["an import type", `type A = import("pkg").A`],
  ])("does not see %s, which the parse finds", (_, content) => {
    expect(undeclared(content)).toEqual([])
    expect(
      findDependencyProblems({
        files: [{ target: "file.tsx", content }],
      })
    ).toEqual(["npm package pkg is imported but not declared"])
  })

  // CI builds the registry before anything is installed.
  it("runs where no package is installed", () => {
    const bare = mkdtempSync(join(tmpdir(), "registry-imports-"))
    try {
      const copy = join(bare, "registry-imports.mjs")
      copyFileSync(
        fileURLToPath(new URL("./registry-imports.mjs", import.meta.url)),
        copy
      )
      const script = `
        const { findUndeclaredPackages } = await import(process.argv[1])
        console.log(JSON.stringify(findUndeclaredPackages({
          files: [{ target: "file.tsx", content: 'import a from "pkg"' }],
        })))`
      const output = execFileSync(
        process.execPath,
        ["--input-type=module", "-e", script, pathToFileURL(copy).href],
        { cwd: bare, encoding: "utf8" }
      )
      expect(JSON.parse(output)).toEqual(["pkg"])
    } finally {
      rmSync(bare, { recursive: true, force: true })
    }
  })
})
