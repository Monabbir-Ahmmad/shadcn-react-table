import type * as React from "react"

import type { SelectContent } from "@workspace/ui/components/select"

/**
 * Props for every `SelectContent` of the table: the list opens beside its
 * trigger, on the side that has room (below it, or above it near the bottom
 * of the viewport), with its start edge on the trigger's.
 *
 * Radix's default lays the list over the trigger and never flips, so near an
 * edge of the viewport it covers the trigger or is cut off. `position` is
 * Radix's prop: Base UI already moves the list when it lacks room, and types
 * only its own props, hence the assertion (as for `TooltipProvider`).
 */
export const SELECT_LIST_PROPS = {
  position: "popper",
  align: "start",
} as Partial<React.ComponentProps<typeof SelectContent>>
