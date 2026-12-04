import { pointerWithin, type CollisionDetection } from "@dnd-kit/core"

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
  // Without a pointer, or without a layout to ask (a test page with no
  // `elementsFromPoint`), every hit counts.
  if (!point || hits.length === 0 || !document.elementsFromPoint) return hits
  // Find the topmost cell under the pointer (the browser lists cells, not
  // their rows). It can sit in a table nested in a cell of the row, and the
  // row still holds it.
  const shown = document
    .elementsFromPoint(point.x, point.y)
    .find((element) => element.matches("td, th"))
  const byId = new Map(args.droppableContainers.map((c) => [c.id, c]))
  return hits.filter((hit) => {
    const container = byId.get(hit.id)
    return (
      container?.data.current?.type !== "row" ||
      (!!shown && !!container.node.current?.contains(shown))
    )
  })
}
