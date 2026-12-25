import { cleanup, render } from "@testing-library/react"
import { afterEach, describe, expect, it } from "vitest"

import { DataTable } from "../../core/data-table"
import type { DataTableColumnDef } from "../../core/table-types"
import { useDataTable } from "../../core/use-data-table"

afterEach(cleanup)

type City = { id: string; name: string }

// An "n" at the end of a word, inside one, and twice in a row.
const cities: City[] = [
  { id: "1", name: "Turin" },
  { id: "2", name: "Bonn" },
  { id: "3", name: "Johnson" },
]

const columns: DataTableColumnDef<City>[] = [
  { accessorKey: "name", header: "Name" },
]

function Table() {
  const table = useDataTable<City>({
    columns,
    data: cities,
    getRowId: (row) => row.id,
    initialState: { globalFilter: "n" },
  })
  return <DataTable table={table} />
}

/** Where the letter in front of a mark is drawn, if the cell has one. */
function letterBefore(mark: Element) {
  const texts = document.createTreeWalker(
    mark.closest("td")!,
    NodeFilter.SHOW_TEXT
  )
  let last: Text | null = null
  for (let node = texts.nextNode(); node; node = texts.nextNode()) {
    if (mark.contains(node)) break
    if (node.nodeValue) last = node as Text
  }
  if (!last) return null
  const letter = new Range()
  letter.setStart(last, last.length - 1)
  letter.setEnd(last, last.length)
  return letter.getBoundingClientRect()
}

describe("the mark on a search match", () => {
  it("leaves the letter in front of it uncovered", () => {
    render(<Table />)
    const marks = Array.from(document.querySelectorAll("tbody mark"))
    expect(marks.map((mark) => mark.textContent)).toEqual([
      "n",
      "n",
      "n",
      "n",
      "n",
    ])
    for (const mark of marks) {
      const letter = letterBefore(mark)!
      expect(letter.width).toBeGreaterThan(0)
      // The mark is drawn after that letter, so any part of its box that
      // reaches back over the letter paints its background on top of it.
      const covered = letter.right - mark.getBoundingClientRect().left
      expect(covered).toBeLessThan(0.5)
    }
  })
})
