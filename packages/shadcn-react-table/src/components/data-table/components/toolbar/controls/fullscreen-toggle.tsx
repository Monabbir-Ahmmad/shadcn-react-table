"use client"
"use no memo"

import type { RowData } from "@tanstack/react-table"

import { Button } from "@workspace/ui/components/button"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@workspace/ui/components/tooltip"

import type { DataTableInstance } from "../../../core/types"
import { dt } from "../../../core/internal"
import { ownLayoutPart } from "../../region"

/** Full-screen toggle (state-driven; the surface fixes itself to the viewport). */
export function DataTableFullscreenToggleContent<TData extends RowData>({
  table,
}: {
  table: DataTableInstance<TData>
}) {
  const { localization, icons, isFullscreen, setIsFullscreen } = dt(table)
  const label = isFullscreen
    ? localization.exitFullscreen
    : localization.enterFullscreen
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          variant="outline"
          size="icon"
          aria-label={label}
          aria-pressed={isFullscreen}
          onClick={() => setIsFullscreen((prev) => !prev)}
        >
          {isFullscreen ? <icons.fullscreenExit /> : <icons.fullscreenEnter />}
        </Button>
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  )
}

/** The full-screen toggle for your own layout. It follows the table state by
 *  itself (see `ownLayoutPart`). */
export const DataTableFullscreenToggle = ownLayoutPart(
  DataTableFullscreenToggleContent
)
