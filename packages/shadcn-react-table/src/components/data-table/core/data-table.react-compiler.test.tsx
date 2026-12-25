import { transformAsync } from "@babel/core"
import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import reactCompiler from "babel-plugin-react-compiler"
import { readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { afterEach, describe, expect, it } from "vitest"

import { FullscreenTable } from "../../../../test/react-compiler/fullscreen-table"
import { UserTable } from "../../../../test/react-compiler/user-table"

// Vitest globals are off, so Testing Library does not auto-unmount.
afterEach(cleanup)

describe("DataTable — under React Compiler", () => {
  it("runs the compiled component", () => {
    // Guards the setup: the fixture must go through the compiler, which
    // caches the `<DataTable>` element on `table`, or the tests below prove
    // nothing.
    expect(UserTable.toString()).toMatch(/\$\[\d+\] !== table/)
  })

  it("shows new data passed to a compiled component", () => {
    const { rerender } = render(
      <UserTable users={[{ id: "1", name: "Mason" }]} />
    )
    expect(screen.getByText("Mason")).toBeTruthy()

    rerender(<UserTable users={[{ id: "1", name: "Lily" }]} />)
    expect(screen.queryByText("Mason")).toBeNull()
    expect(screen.getByText("Lily")).toBeTruthy()
  })

  it("redraws rows whose functions use the component's own state", () => {
    expect(FullscreenTable.toString()).toMatch(/\$\[\d+\] !== isFullscreen/)
    render(<FullscreenTable />)
    const row = () => screen.getByText("Mason").closest("tr")!
    expect(row().className).not.toContain("text-base")
    fireEvent.click(screen.getByRole("button", { name: "Enter full screen" }))
    expect(row().className).toContain("text-base")
    expect(screen.queryByText("large")).not.toBeNull()
  })

  // The table's source is copied into the app, so the app's compiler sees it
  // too. The parts read one long-lived `table`, which the compiler would take
  // for unchanged and show old rows, so each file that it would compile opts
  // out with "use no memo".
  it("leaves the table's own files alone", async () => {
    const root = join(__dirname, "..")
    const files = readdirSync(root, { recursive: true, encoding: "utf8" })
      .filter((file) => /\.tsx?$/.test(file) && !file.includes(".test."))
      .map((file) => join(root, file))
    expect(files.length).toBeGreaterThan(100)
    const compiled = await Promise.all(
      files.map(async (filename) => {
        const result = await transformAsync(readFileSync(filename, "utf8"), {
          filename,
          babelrc: false,
          configFile: false,
          parserOpts: { plugins: ["jsx", "typescript"] },
          plugins: [reactCompiler],
        })
        return result?.code?.includes("react/compiler-runtime")
      })
    )
    expect(files.filter((_, i) => compiled[i])).toEqual([])
  }, 60_000)
})
