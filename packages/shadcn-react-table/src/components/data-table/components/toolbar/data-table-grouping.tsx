"use client"
"use no memo"

import * as React from "react"

import { useDndMonitor, useDroppable } from "@dnd-kit/core"
import type { RowData } from "@tanstack/react-table"

import { Badge } from "@workspace/ui/components/badge"
import { cn } from "@workspace/ui/lib/utils"

import type { DataTableInstance } from "../../core/types"
import { getColumnLabel } from "../../helpers/column-label"
import { dt } from "../../core/internal"
import { DndKeyContext, useDndId } from "../../core/dnd-scope"
import { mergeProps } from "../../helpers/slot-props"
import { toStableInstance } from "../../helpers/stable-instance"
import { ownLayoutPart } from "../region"

/** The kind of thing that a group zone is, in its drag id. The drag handlers
 *  find a zone by its `data.type`, not by its id. */
export const GROUP_DROPZONE_ID = "cn-group-dropzone"

interface DropToGroupZoneProps<TData extends RowData> {
  table: DataTableInstance<TData>
  /** Receives the zone's element as well, for its enter and exit motion
   *  (see `usePresence`). */
  presenceRef?: React.Ref<HTMLDivElement>
  /** It is fading out: it no longer takes a drop. */
  leaving?: boolean
  /** The top toolbar or pagination sits above it: its padding already spaces
   *  them, so the zone drops its own top margin. */
  flushTop?: boolean
  /** The bottom toolbar sits below it: the same, for its bottom margin. */
  flushBottom?: boolean
}

/**
 * The MRT "drop to group by" zone: a dashed strip below the toolbar showing
 * chips for the active grouping columns (each removable). `dropRef` makes its
 * element a drop target for column drags; `isOver` is true while a column that
 * it takes is over it.
 */
function GroupZone<TData extends RowData>({
  table,
  dropRef,
  isOver,
  presenceRef,
  flushTop = false,
  flushBottom = false,
}: Omit<DropToGroupZoneProps<TData>, "leaving"> & {
  dropRef: React.Ref<HTMLDivElement>
  isOver: boolean
}) {
  const { localization, icons } = dt(table)
  const grouping = table.getState().grouping

  return (
    <div
      {...mergeProps({ ref: dropRef } as React.ComponentProps<"div">, {
        ref: presenceRef,
      })}
      data-slot="data-table-group-zone"
      className={cn(
        // The toolbars' padding all round (set by the density). The margin
        // moves with the table's motion timing, as the toolbars' padding does.
        "m-(--dt-toolbar-p) flex min-h-10 flex-wrap items-center gap-2 rounded-md border border-dashed px-3 py-2 text-xs text-muted-foreground [transition:color_150ms,background-color_150ms,border-color_150ms,margin_var(--dt-ctl-duration,0ms)_var(--dt-ctl-ease,ease)]",
        // A selection banner shown right next to it has no padding of its own.
        flushTop &&
          "mt-0 [[data-slot=data-table-alert-banner]+&]:mt-(--dt-toolbar-p)",
        flushBottom &&
          "mb-0 has-[+[data-slot=data-table-alert-banner]]:mb-(--dt-toolbar-p)",
        isOver && "border-primary bg-muted text-foreground"
      )}
    >
      <icons.group className="size-3.5 shrink-0" />
      {grouping.length === 0 ? (
        <span>{localization.dropToGroupBy}</span>
      ) : (
        grouping.map((columnId) => {
          const column = table.getColumn(columnId)
          if (!column) return null
          return (
            <Badge key={columnId} variant="secondary">
              {getColumnLabel(column)}
              <button
                type="button"
                aria-label={localization.ungroupByColumn(
                  getColumnLabel(column)
                )}
                onClick={() => column.toggleGrouping()}
                className="rounded-sm text-muted-foreground transition-colors hover:text-foreground"
              >
                <icons.clear className="size-3" />
              </button>
            </Badge>
          )
        })
      )}
    </div>
  )
}

/**
 * The zone that `DataTable` draws, inside its drag context: a drop target for
 * column drags by itself (handled by the column DnD context in `<DataTable>`).
 */
export function DataTableDropToGroupZoneContent<TData extends RowData>({
  leaving = false,
  ...props
}: DropToGroupZoneProps<TData>) {
  const tableKey = React.useContext(DndKeyContext)
  const dndId = useDndId()
  // A table can show two zones (`positionToolbarDropZone: "both"`), and the
  // drag context keeps one drop target per id.
  const zoneId = React.useId()
  const { setNodeRef, isOver } = useDroppable({
    id: dndId(GROUP_DROPZONE_ID, zoneId),
    data: { type: "group-zone", tableKey },
    disabled: leaving,
  })
  return <GroupZone {...props} dropRef={setNodeRef} isOver={isOver} />
}

/** A zone in an app's own layout: its element, and whether it takes a drop. */
interface PlacedZone {
  id: string
  element: HTMLElement
  disabled: boolean
}

const NO_ZONES: readonly PlacedZone[] = []
const getNoZones = () => NO_ZONES
const getNotOver = () => false

/** The zones that an app drew for one table, and the one a column is over. */
function createPlacedZones() {
  let zones = NO_ZONES
  let overId: string | null = null
  const listeners = new Set<() => void>()
  const notify = () => listeners.forEach((listener) => listener())
  return {
    subscribe(listener: () => void) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    getZones: () => zones,
    getOverId: () => overId,
    /** Returns what takes the zone out again. */
    add(zone: PlacedZone) {
      zones = [...zones, zone]
      notify()
      return () => {
        zones = zones.filter((other) => other !== zone)
        notify()
      }
    },
    setOver(id: string, isOver: boolean) {
      const next = isOver ? id : overId === id ? null : overId
      if (next === overId) return
      overId = next
      notify()
    },
  }
}

// By table: a zone and the table that takes its drops find each other
// wherever the app draws them.
const placedZones = new WeakMap<object, ReturnType<typeof createPlacedZones>>()

function getPlacedZones(table: object) {
  const instance = toStableInstance(table)
  const zones = placedZones.get(instance) ?? createPlacedZones()
  placedZones.set(instance, zones)
  return zones
}

/** One zone of an app's layout as a drop target of the table's drag context:
 *  the context measures the zone's element where the app drew it. */
function PlacedGroupZoneTarget<TData extends RowData>({
  table,
  zone,
  setOver,
}: {
  table: DataTableInstance<TData>
  zone: PlacedZone
  setOver: (id: string, isOver: boolean) => void
}) {
  const tableKey = React.useContext(DndKeyContext)
  const dndId = useDndId()
  const { setNodeRef, isOver } = useDroppable({
    id: dndId(GROUP_DROPZONE_ID, zone.id),
    data: { type: "group-zone", tableKey, isPlaced: true },
    disabled: zone.disabled,
  })
  React.useLayoutEffect(() => {
    setNodeRef(zone.element)
    return () => setNodeRef(null)
  }, [setNodeRef, zone.element])
  // A zone that is not shown takes no drop, and the keyboard does not move a
  // column to it: one that the app hides with `display: none`, and in full
  // screen one outside the table, which covers the page. Read when a drag
  // starts, before the context measures its targets: one without an element
  // has no place.
  useDndMonitor({
    onDragStart() {
      const { width, height } = zone.element.getBoundingClientRect()
      const { isFullscreen, refs } = dt(table)
      const isCovered =
        isFullscreen && !refs.tablePaperRef.current?.contains(zone.element)
      setNodeRef(width > 0 && height > 0 && !isCovered ? zone.element : null)
    },
  })
  // Before the browser paints: the zone that a column leaves and the one it
  // enters then change in the same frame.
  React.useLayoutEffect(() => {
    if (!isOver) return
    setOver(zone.id, true)
    return () => setOver(zone.id, false)
  }, [setOver, zone.id, isOver])
  return null
}

/**
 * Makes the zones that an app drew for this table (`DataTableDropToGroupZone`)
 * drop targets for its columns. `DataTable` draws it inside its drag context.
 * An app's zone is outside that context, next to the table or in a toolbar,
 * and inside a `DataTableDndProvider` it has no table key, so it cannot be a
 * drop target by itself.
 */
export const PlacedGroupZoneTargets = React.memo(
  function PlacedGroupZoneTargets<TData extends RowData>({
    table,
  }: {
    table: DataTableInstance<TData>
  }) {
    const store = getPlacedZones(table)
    const zones = React.useSyncExternalStore(
      store.subscribe,
      store.getZones,
      getNoZones
    )
    return zones.map((zone) => (
      <PlacedGroupZoneTarget
        key={zone.id}
        table={table}
        zone={zone}
        setOver={store.setOver}
      />
    ))
  }
  // The same props, with the type of the rows.
) as <TData extends RowData>(props: {
  table: DataTableInstance<TData>
}) => React.ReactNode

/**
 * The "drop to group by" zone for your own layout. It follows the table state
 * by itself (see `ownLayoutPart`), and takes a dragged column through the
 * `DataTable` of its table (see `PlacedGroupZoneTargets`).
 */
export const DataTableDropToGroupZone = ownLayoutPart(
  function DataTableDropToGroupZone<TData extends RowData>({
    leaving = false,
    ...props
  }: DropToGroupZoneProps<TData>) {
    const store = getPlacedZones(props.table)
    const zoneId = React.useId()
    const ref = React.useRef<HTMLDivElement>(null)
    React.useLayoutEffect(() => {
      const element = ref.current
      if (!element) return
      return store.add({ id: zoneId, element, disabled: leaving })
    }, [store, zoneId, leaving])
    const isOver = React.useSyncExternalStore(
      store.subscribe,
      () => store.getOverId() === zoneId,
      getNotOver
    )
    return <GroupZone {...props} dropRef={ref} isOver={isOver} />
  }
)
