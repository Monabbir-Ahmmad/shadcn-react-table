import { spawnSync } from "node:child_process"
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import process from "node:process"
import { fileURLToPath } from "node:url"
import { describe, expect, it } from "vitest"

/**
 * Runs a copy of the script in a repo whose block is one file, and where no
 * package is installed, as in CI's install smoke job.
 */
function build(source: string, dependencies: Record<string, string>) {
  const repo = mkdtempSync(join(tmpdir(), "build-registry-"))
  try {
    const scripts = join(repo, "apps/web/scripts")
    const block = join(repo, "packages/shadcn-react-table")
    mkdirSync(scripts, { recursive: true })
    mkdirSync(join(block, "src/components/data-table"), { recursive: true })
    for (const name of ["build-registry.mjs", "registry-imports.mjs"]) {
      copyFileSync(
        fileURLToPath(new URL(name, import.meta.url)),
        join(scripts, name)
      )
    }
    writeFileSync(
      join(block, "package.json"),
      JSON.stringify({ version: "1.0.0", dependencies })
    )
    writeFileSync(join(block, "src/components/data-table/index.ts"), source)
    const { status, stderr } = spawnSync(
      process.execPath,
      [join(scripts, "build-registry.mjs")],
      { cwd: repo, encoding: "utf8" }
    )
    const written = join(repo, "apps/web/public/r/data-table.json")
    const item = existsSync(written)
      ? (JSON.parse(readFileSync(written, "utf8")) as {
          dependencies: string[]
          registryDependencies: string[]
        })
      : null
    return { status, stderr, item }
  } finally {
    rmSync(repo, { recursive: true, force: true })
  }
}

const source = `
import { a } from "a"
import { Button } from "@workspace/ui/components/button"
export const b = [a, Button]
`
const dependencies = { a: "^1.2.0", "@workspace/ui": "workspace:*" }

describe("build-registry", () => {
  it("writes the item with what the block declares", () => {
    const { status, item } = build(source, dependencies)
    expect(status).toBe(0)
    expect(item?.dependencies).toEqual(["a@^1.2.0"])
    expect(item?.registryDependencies).toEqual(["button"])
  })

  it("writes nothing when a file imports a package that is not declared", () => {
    const { status, stderr, item } = build(
      `${source}export { c } from "@scope/c/sub"\n`,
      dependencies
    )
    expect(status).toBe(1)
    expect(stderr).toContain("@scope/c")
    expect(item).toBeNull()
  })
})
