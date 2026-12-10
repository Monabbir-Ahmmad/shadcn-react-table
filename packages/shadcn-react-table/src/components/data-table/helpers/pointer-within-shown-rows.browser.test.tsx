import type { Collision } from "@dnd-kit/core"
import { afterEach, describe, expect, it } from "vitest"

import { pointerWithinShownRows } from "./pointer-within-shown-rows"

type Args = Parameters<typeof pointerWithinShownRows>[0]

const hosts: HTMLElement[] = []
afterEach(() => {
  hosts.forEach((host) => host.remove())
  hosts.length = 0
})

/** The collisions for a pointer in the middle of a row of a table drawn in
 *  `parent` (the page, or a shadow root). */
function collisionsOfRow(parent: ParentNode): Collision[] {
  const table = document.createElement("table")
  table.innerHTML = '<tbody><tr><td style="height:30px">Cell</td></tr></tbody>'
  parent.append(table)
  const row = table.querySelector("tr")!
  const rect = row.getBoundingClientRect()
  const container = {
    id: "row-1",
    node: { current: row },
    data: { current: { type: "row" } },
  }
  return pointerWithinShownRows({
    droppableContainers: [container],
    droppableRects: new Map([["row-1", rect]]),
    pointerCoordinates: {
      x: rect.left + rect.width / 2,
      y: rect.top + rect.height / 2,
    },
  } as unknown as Args)
}

describe("pointerWithinShownRows", () => {
  it.each([
    { name: "the page", parentOf: (host: HTMLElement) => host },
    {
      name: "a shadow root",
      parentOf: (host: HTMLElement) => host.attachShadow({ mode: "open" }),
    },
  ])("keeps a row that is under the pointer in $name", ({ parentOf }) => {
    const host = document.createElement("div")
    document.body.append(host)
    hosts.push(host)

    expect(collisionsOfRow(parentOf(host)).map((hit) => hit.id)).toEqual([
      "row-1",
    ])
  })
})
