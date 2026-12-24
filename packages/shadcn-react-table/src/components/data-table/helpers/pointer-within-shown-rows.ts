import {
  pointerWithin,
  type CollisionDetection,
  type DroppableContainer,
} from "@dnd-kit/core"

/** The scroll container of a table. */
const SURFACE = '[data-slot="data-table-surface"]'

/**
 * dnd-kit's `pointerWithin`, without the rows that are under the pointer but
 * hidden there: a row scrolled under the sticky header, the footer or the
 * pinned rows. A row counts only when it holds the topmost cell found under
 * the pointer (the drag preview is not a cell, so it does not hide anything).
 * The other drop targets (zones, tables) are kept.
 */
export const pointerWithinShownRows: CollisionDetection = (args) => {
  const hits = pointerWithin(args)
  const point = args.pointerCoordinates
  if (!point || hits.length === 0) return hits
  // The topmost cell under the pointer in each document or shadow root that
  // holds a hit (the browser lists cells, not their rows). It can sit in a
  // table nested in a cell of the row, and the row still holds it. Without a
  // layout to ask (a test page with no `elementsFromPoint`), every hit
  // counts.
  const shownIn = new Map<Node, Element | undefined>()
  const shownCell = (node: Node) => {
    const root = node.getRootNode() as Document | ShadowRoot
    if (!root.elementsFromPoint) return null
    if (!shownIn.has(root)) {
      shownIn.set(
        root,
        root
          .elementsFromPoint(point.x, point.y)
          .find((element) => element.matches("td, th"))
      )
    }
    return shownIn.get(root)
  }
  return hits.filter((hit) => {
    const container = hit.data?.droppableContainer as
      DroppableContainer | undefined
    const node = container?.node.current
    if (container?.data.current?.type !== "row") return true
    if (!node) return false
    const shown = shownCell(node)
    return shown === null || (!!shown && node.contains(shown))
  })
}

/**
 * dnd-kit's `pointerWithin`, without the rows of a scrolling table that are
 * scrolled past its edge: they keep their place on the page, over what is
 * drawn there. Unlike `pointerWithinShownRows` it does not look at what covers
 * a row inside the table, so it also works while the rows slide.
 */
export const pointerWithinTableBounds: CollisionDetection = (args) => {
  const hits = pointerWithin(args)
  const point = args.pointerCoordinates
  if (!point) return hits
  return hits.filter((hit) => {
    const container = hit.data?.droppableContainer as
      DroppableContainer | undefined
    if (container?.data.current?.type !== "row") return true
    // A table can sit in a detail panel of another one: each clips the row.
    let surface = container.node.current?.closest(SURFACE)
    while (surface) {
      const box = surface.getBoundingClientRect()
      if (
        point.x < box.left ||
        point.x > box.right ||
        point.y < box.top ||
        point.y > box.bottom
      ) {
        return false
      }
      surface = surface.parentElement?.closest(SURFACE)
    }
    return true
  })
}
