import { cleanup, render, screen } from "@testing-library/react"
import * as React from "react"
import { afterEach, expect, it, vi } from "vitest"

import { SelectionCheckbox } from "./selection-checkbox"

// Stands in for shadcn's Base UI checkbox: a <span> that is partly checked
// through its own `indeterminate` prop only.
vi.mock("@workspace/ui/components/checkbox", () => ({
  Checkbox: ({
    checked,
    indeterminate,
    ...props
  }: React.ComponentProps<"span"> & {
    checked?: unknown
    indeterminate?: boolean
  }) => (
    <span
      role="checkbox"
      aria-checked={indeterminate ? "mixed" : !!checked}
      {...props}
    />
  ),
}))

// Vitest globals are off, so Testing Library does not auto-unmount.
afterEach(cleanup)

it("draws every checkbox of the first render as partly checked on Base UI", () => {
  render(
    <>
      <SelectionCheckbox indeterminate aria-label="Select all" />
      <SelectionCheckbox indeterminate aria-label="Group A" />
      <SelectionCheckbox checked aria-label="Group B" />
    </>
  )
  expect(
    screen
      .getAllByRole("checkbox")
      .map((box) => box.getAttribute("aria-checked"))
  ).toEqual(["mixed", "mixed", "true"])
})
