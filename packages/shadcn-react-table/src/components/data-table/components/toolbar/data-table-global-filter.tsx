"use client"

import type { RowData } from "@tanstack/react-table"
import * as React from "react"

import { Button } from "@workspace/ui/components/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@workspace/ui/components/dropdown-menu"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@workspace/ui/components/input-group"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@workspace/ui/components/tooltip"
import type { DataTableInstance } from "../../core/types"
import type { GlobalFilterMode } from "../../fns/filter-fns"
import { dt } from "../../core/internal"
import { getSlotProps, mergeProps } from "../../helpers/slot-props"
import {
  MANUAL_FILTER_DELAY,
  useFilterDraft,
} from "../../hooks/use-filter-draft"
import { useTableStateListener } from "../../hooks/use-table-state"
import { cn } from "@workspace/ui/lib/utils"
import {
  canAnimate,
  isEditingOrCreating,
  readMotionTokens,
  useAnimationsActive,
} from "../../core/motion"
import { ownLayoutPart } from "../region"

/**
 * Expandable global search (MRT order: first in the toolbar icon cluster). The
 * search button toggles an input group beside it, which slides out from the
 * button and back into it: the leading search icon (the search-mode menu's
 * trigger when modes are on), the input, and a clear button. Input is
 * debounced in manual (server) mode so each keystroke doesn't fire a request.
 */
export function DataTableGlobalFilterContent<TData extends RowData>({
  table,
  searchInputRef,
}: {
  table: DataTableInstance<TData>
  /** Optional ref forwarded to the search input. Defaults to the instance's
   *  `searchInputRef` when rendered by `DataTable`. */
  searchInputRef?: React.RefObject<HTMLInputElement | null>
}) {
  const {
    localization,
    icons,
    enableGlobalFilter,
    enableGlobalFilterModes,
    globalFilterMode,
    setGlobalFilterMode,
    renderGlobalFilterModeMenuItems,
    globalFilterModeOptions: modes,
    showGlobalFilter: isShown,
    setShowGlobalFilter: setExpanded,
    enableAnimations,
    positionGlobalFilter,
  } = dt(table)
  // Still while a cell or row is edited or created, as the toolbar is.
  const animates =
    useAnimationsActive(enableAnimations) &&
    !isEditingOrCreating(table.getState()) &&
    canAnimate()

  const external = (table.getState().globalFilter ?? "") as string
  // A search the table starts with (`initialState`) opens the box. One set from
  // outside later does too, but not one typed here: the box can be closed
  // while it holds that.
  //
  // A render that finds one doesn't write the table state: the state is told
  // once that render is committed, before the browser paints. Until then
  // `isOpening` draws the box open, unless the app controls it: it then opens
  // when the app says so.
  const [isOpening, setIsOpening] = React.useState(
    external.length > 0 && !isShown
  )
  React.useLayoutEffect(() => {
    if (!isOpening) return
    // Drawn together with the parts that follow the state.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setIsOpening(false)
    setExpanded(true)
  }, [isOpening, setExpanded])
  const isBoxControlled = table.options.state?.showGlobalFilter !== undefined
  const expanded = isShown || (isOpening && !isBoxControlled)

  // A search that other code stores (`table.setGlobalFilter`) is seen as it is
  // stored: the box opens in the same change, and everything is drawn once for
  // both. Controlled state is left to the render, which can tell a search from
  // outside from text typed here that comes back late.
  const lastSearch = React.useRef("")
  // Opened for a search that is not drawn yet.
  const openedUndrawn = React.useRef(false)
  React.useLayoutEffect(() => {
    openedUndrawn.current = false
  })
  useTableStateListener(table, () => {
    const state = table.getState()
    const search = (state.globalFilter ?? "") as string
    if (search === lastSearch.current) return
    lastSearch.current = search
    const controlled = table.options.state
    if (
      controlled?.globalFilter !== undefined ||
      controlled?.showGlobalFilter !== undefined
    ) {
      return
    }
    if (search.length > 0) {
      if (state.showGlobalFilter) return
      openedUndrawn.current = true
      setExpanded(true)
    } else if (openedUndrawn.current) {
      // Taken back in the same event: there is nothing to open for.
      openedUndrawn.current = false
      setExpanded(false)
    }
  })
  React.useEffect(() => {
    lastSearch.current = (table.getState().globalFilter ?? "") as string
  }, [table])

  const {
    draft: value,
    change,
    commitNow,
  } = useFilterDraft({
    table,
    value: external,
    read: ({ globalFilter }) => (globalFilter ?? "") as string,
    write: (state, next) => ({ ...state, globalFilter: next }),
    commit: (next) => {
      // Typed here: not news to the listener above.
      lastSearch.current = next
      table.setGlobalFilter(next || undefined)
    },
    delay: table.options.manualFiltering ? MANUAL_FILTER_DELAY : 0,
    onExternalChange: (next, isRequest) => {
      if (next.length === 0) return
      // No render is running: the box opens in the same change.
      if (isRequest) setExpanded(true)
      else if (!isShown) setIsOpening(true)
    },
  })

  // Drive focus-on-expand and let consumers focus the box. Use the forwarded
  // ref when provided (so `DataTable` shares its `searchInputRef`), else a
  // local one. React assigns it directly — no manual `.current` mutation.
  const localRef = React.useRef<HTMLInputElement>(null)
  const inputRef = searchInputRef ?? localRef

  // The box stays mounted while it slides back into the button. Derived
  // during render: it shows at once, and without motion it goes at once.
  const [present, setPresent] = React.useState(expanded)
  if (expanded && !present) setPresent(true)
  if (!expanded && present && !animates) setPresent(false)
  const leaving = present && !expanded
  const boxRef = React.useRef<HTMLDivElement>(null)
  const lastExpanded = React.useRef<boolean | null>(null)
  const slides = React.useRef(new Set<Animation>())

  // Slides the box out of the button (its width grows from 0, pushing the
  // items before it aside) and back in.
  React.useLayoutEffect(() => {
    const was = lastExpanded.current
    lastExpanded.current = expanded
    const box = boxRef.current
    if (was === null || was === expanded || !animates || !box) return
    // Mid-slide, it turns around from the width it shows.
    const turning = slides.current.size > 0
    const shown = `${box.getBoundingClientRect().width}px`
    const shownGap =
      getComputedStyle(box)[
        positionGlobalFilter === "left"
          ? "marginInlineStart"
          : "marginInlineEnd"
      ]
    for (const animation of slides.current) animation.cancel()
    slides.current.clear()
    const { duration, ease } = readMotionTokens(box)
    // The gap to the button opens with the box, so nothing jumps by it.
    const gap = box.parentElement
      ? parseFloat(getComputedStyle(box.parentElement).columnGap) || 0
      : 0
    const side =
      positionGlobalFilter === "left" ? "marginInlineStart" : "marginInlineEnd"
    const closed = `${-gap}px`
    const play = (
      keyframes: PropertyIndexedKeyframes,
      options: KeyframeAnimationOptions
    ) => {
      const animation = box.animate(keyframes, { easing: ease, ...options })
      slides.current.add(animation)
      const done = () => slides.current.delete(animation)
      animation.finished.then(done, done)
      return animation
    }
    if (expanded) {
      const full = `${box.getBoundingClientRect().width}px`
      play(
        {
          width: [turning ? shown : "0px", full],
          [side]: [turning ? shownGap : closed, "0px"],
        },
        { duration }
      )
      if (!turning) play({ opacity: [0, 1] }, { duration: duration / 2 })
      return
    }
    play(
      { width: [shown, "0px"], [side]: [shownGap, closed], opacity: [1, 0] },
      { duration, fill: "forwards" }
    ).finished.then(
      () => {
        // Unless it was asked back meanwhile.
        if (lastExpanded.current === false) setPresent(false)
      },
      // Cancelled: it came back, or the table stopped animating.
      () => {}
    )
  }, [expanded, animates, positionGlobalFilter])

  React.useEffect(() => {
    const live = slides.current
    return () => {
      for (const animation of live) animation.cancel()
      live.clear()
    }
  }, [])

  if (!enableGlobalFilter) return null

  const clear = () => {
    commitNow("")
    inputRef.current?.focus()
  }

  const toggle = () => {
    if (expanded) {
      // Hiding the box drops its search too, so no filter hides out of sight.
      commitNow("")
      setExpanded(false)
      return
    }
    setExpanded(true)
    requestAnimationFrame(() => inputRef.current?.focus())
  }

  const box = present && (
    <div
      ref={boxRef}
      data-slot="data-table-search"
      // Leaving: out of reach while it slides back into the button.
      inert={leaving || undefined}
      // Pinned to the button's side, so it slides out of the button.
      className={cn(
        "flex shrink-0 overflow-hidden",
        positionGlobalFilter === "left" ? "justify-start" : "justify-end"
      )}
    >
      {renderBox()}
    </div>
  )
  const button = (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          // Open: the button's secondary variant.
          variant={expanded ? "secondary" : "outline"}
          size="icon"
          aria-label={localization.search}
          aria-expanded={expanded}
          onClick={toggle}
        >
          <icons.search />
        </Button>
      </TooltipTrigger>
      <TooltipContent>{localization.search}</TooltipContent>
    </Tooltip>
  )

  // It opens away from the toolbar's edge: leftward from the actions on the
  // right, rightward from the start of the toolbar.
  return positionGlobalFilter === "left" ? (
    <>
      {button}
      {box}
    </>
  ) : (
    <>
      {box}
      {button}
    </>
  )

  function renderBox() {
    return (
      <InputGroup className="w-auto shrink-0">
        <InputGroupAddon align="inline-start">
          {enableGlobalFilterModes ? (
            <DropdownMenu>
              <Tooltip>
                <TooltipTrigger asChild>
                  <DropdownMenuTrigger asChild>
                    <InputGroupButton
                      size="icon-xs"
                      aria-label={localization.globalFilterMode}
                    >
                      <icons.search />
                    </InputGroupButton>
                  </DropdownMenuTrigger>
                </TooltipTrigger>
                <TooltipContent>{localization.globalFilterMode}</TooltipContent>
              </Tooltip>
              <DropdownMenuContent align="start" className="w-48">
                {/* Base UI's GroupLabel requires a Group ancestor; Radix renders
                  the group as an inert wrapper. */}
                <DropdownMenuGroup>
                  <DropdownMenuLabel>
                    {localization.globalFilterMode}
                  </DropdownMenuLabel>
                </DropdownMenuGroup>
                <DropdownMenuSeparator />
                {renderGlobalFilterModeMenuItems ? (
                  renderGlobalFilterModeMenuItems({
                    modes,
                    currentMode: globalFilterMode,
                    onSelect: setGlobalFilterMode,
                    table,
                  })
                ) : (
                  <DropdownMenuRadioGroup
                    value={globalFilterMode}
                    onValueChange={(mode) =>
                      setGlobalFilterMode(mode as GlobalFilterMode)
                    }
                  >
                    {modes.map((mode) => (
                      <DropdownMenuRadioItem key={mode} value={mode}>
                        {localization.filterModes[mode] ?? mode}
                      </DropdownMenuRadioItem>
                    ))}
                  </DropdownMenuRadioGroup>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          ) : (
            <icons.search />
          )}
        </InputGroupAddon>
        <InputGroupInput
          {...mergeProps(
            // The ref is forwarded to the input, not read during render.
            {
              ref: inputRef,
              value,
              onChange: (e: React.ChangeEvent<HTMLInputElement>) =>
                change(e.target.value),
              placeholder: localization.searchPlaceholder,
              "aria-label": localization.search,
              className: "w-40 flex-none sm:w-56",
            } as React.ComponentProps<"input">,
            getSlotProps(table, "searchInput", {})
          )}
        />
        {value && (
          <InputGroupAddon align="inline-end">
            <InputGroupButton
              size="icon-xs"
              aria-label={localization.clearSearch}
              onClick={clear}
            >
              <icons.clear />
            </InputGroupButton>
          </InputGroupAddon>
        )}
      </InputGroup>
    )
  }
}

/** The global search for your own layout. It follows the table state by itself
 *  (see `ownLayoutPart`). */
export const DataTableGlobalFilter = ownLayoutPart(DataTableGlobalFilterContent)
