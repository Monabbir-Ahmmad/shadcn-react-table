"use client"

import {
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  useSensor,
  useSensors,
  type KeyboardCoordinateGetter,
  type SensorDescriptor,
} from "@dnd-kit/core"
import { sortableKeyboardCoordinates } from "@dnd-kit/sortable"
import type * as React from "react"

/** Marks a row dragged by itself (`rowDragMode: "row"`), see the sensors. */
export const DRAG_FROM_ROW = "data-drag-from-row"

// A drag starts once the pointer has moved this far, so a click stays a
// click.
const DRAG_DISTANCE_PX = 5
// A touch on a row dragged by itself starts a drag after a press this long
// that moved less than the tolerance, so a swipe still scrolls the table.
const TOUCH_HOLD_MS = 250
const TOUCH_TOLERANCE_PX = 5

// The sensor options are constants, so the sensors and the listeners they
// give each row keep their identity from one render to the next.
const POINTER_OPTIONS = { activationConstraint: { distance: DRAG_DISTANCE_PX } }
// The drop targets a row picked up with the keyboard can move to: the ones
// the collision detections return for a row (see `useTableDnd` and
// `DataTableDndProvider`). The column headers, the group zone and the tables
// are drop targets of the same context. The keyboard moves the narrow row
// preview to the nearest one by its corners, which can be a header cell.
const ROW_TARGET_TYPES = new Set(["row", "zone"])
const VERTICAL_KEYS = new Set(["ArrowUp", "ArrowDown"])

const rowKeyboardCoordinates: KeyboardCoordinateGetter = (event, args) => {
  const { active, droppableContainers } = args.context
  const isRow = active?.data.current?.type === "row"
  // The getter reads the targets with `getEnabled` and `get` only.
  const targets = {
    get: (id) => droppableContainers.get(id),
    getEnabled: () =>
      droppableContainers.getEnabled().filter(({ data }) =>
        isRow
          ? ROW_TARGET_TYPES.has(data.current?.type)
          : // Left and right move a column along the headers. A group zone
            // that an app drew in a toolbar can be nearer than the next one.
            VERTICAL_KEYS.has(event.code) || !data.current?.isPlaced
      ),
  } as typeof droppableContainers
  const next = sortableKeyboardCoordinates(event, {
    ...args,
    context: { ...args.context, droppableContainers: targets },
  })
  if (!isRow) return next
  // Up and down keep the preview in its column. The sortable getter aligns
  // the narrow preview by the width difference when the row is as high as the
  // preview, which would throw it to the right edge of the row. Left and
  // right still reach the rows of a table placed beside this one.
  return next && VERTICAL_KEYS.has(event.code)
    ? { x: args.currentCoordinates.x, y: next.y }
    : next
}

const KEYBOARD_OPTIONS = { coordinateGetter: rowKeyboardCoordinates }
const TOUCH_OPTIONS = {
  activationConstraint: { delay: TOUCH_HOLD_MS, tolerance: TOUCH_TOLERANCE_PX },
}

const isDragFromRow = (event: React.SyntheticEvent) =>
  event.currentTarget instanceof Element &&
  event.currentTarget.hasAttribute(DRAG_FROM_ROW)

/** The pointer sensor, which leaves the touches of a row dragged by itself to
 *  {@link RowTouchSensor}: the browser would take them as a scroll. */
class TablePointerSensor extends PointerSensor {
  static activators: typeof PointerSensor.activators = [
    {
      eventName: "onPointerDown",
      handler: (event, ...rest) =>
        !(
          (event.nativeEvent as PointerEvent).pointerType === "touch" &&
          isDragFromRow(event)
        ) && PointerSensor.activators[0]!.handler(event, ...rest),
    },
  ]
}

/** A press and hold on a row dragged by itself, on a touch screen. */
class RowTouchSensor extends TouchSensor {
  static activators: typeof TouchSensor.activators = [
    {
      eventName: "onTouchStart",
      handler: (event, ...rest) =>
        isDragFromRow(event) &&
        TouchSensor.activators[0]!.handler(event, ...rest),
    },
  ]
}

/** Holds the place of the touch sensor while no row is dragged by itself:
 *  dnd-kit expects the same number of sensors on every render, and this one
 *  adds no page listener and starts no drag. */
class NoTouchSensor {
  static activators: typeof TouchSensor.activators = []
  autoScrollEnabled = false
}

/**
 * The drag sensors of a table, or of the tables of a `DataTableDndProvider`:
 * the pointer (after a short move), the keyboard, and with `withTouchHold` a
 * press and hold for the touches on a row dragged by itself. The touch sensor
 * listens to every touch move of the page (dnd-kit needs it on iOS), so it is
 * there only when a row can be dragged by itself.
 */
export function useTableSensors(
  withTouchHold: boolean
): SensorDescriptor<object>[] {
  const pointer = useSensor(TablePointerSensor, POINTER_OPTIONS)
  const keyboard = useSensor(KeyboardSensor, KEYBOARD_OPTIONS)
  const touch = useSensor(
    withTouchHold ? RowTouchSensor : NoTouchSensor,
    TOUCH_OPTIONS
  )
  return useSensors(pointer, keyboard, touch)
}
