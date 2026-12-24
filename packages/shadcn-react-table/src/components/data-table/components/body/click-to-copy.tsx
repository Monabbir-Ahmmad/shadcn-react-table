"use client"
"use no memo"

import * as React from "react"

import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@workspace/ui/components/tooltip"
import { cn } from "@workspace/ui/lib/utils"

import { stopPropagation } from "../../helpers/stop-propagation"

/**
 * Wraps cell content in a click-to-copy affordance with a transient "Copied"
 * tooltip. Uses `navigator.clipboard` (secure-context only) with a
 * `document.execCommand` fallback, both guarded for SSR.
 */
export function ClickToCopy({
  value,
  copyLabel,
  copiedLabel,
  children,
}: {
  value: string
  copyLabel: string
  copiedLabel: string
  children: React.ReactNode
}) {
  const [copied, setCopied] = React.useState(false)
  // Always controlled (switching between the two warns): open on hover or
  // focus as usual, and held open while "Copied" shows.
  const [open, setOpen] = React.useState(false)
  // The button is named by its content and then by its own label, so a screen
  // reader hears the value and what the button does.
  const id = React.useId()
  const timer = React.useRef<ReturnType<typeof setTimeout> | undefined>(
    undefined
  )

  React.useEffect(() => () => clearTimeout(timer.current), [])

  const copy = async () => {
    const ok = await copyText(value)
    if (!ok) return
    setCopied(true)
    clearTimeout(timer.current)
    timer.current = setTimeout(() => setCopied(false), 1200)
  }

  return (
    <Tooltip open={copied || open} onOpenChange={setOpen}>
      <TooltipTrigger asChild>
        <button
          type="button"
          onClick={(event) => {
            stopPropagation(event)
            void copy()
          }}
          onDoubleClick={stopPropagation}
          id={`${id}-copy`}
          aria-label={copyLabel}
          aria-labelledby={`${id}-value ${id}-copy`}
          className={cn(
            "-mx-1 rounded-sm px-1 text-start transition-colors outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring/40"
          )}
        >
          <span id={`${id}-value`} className="contents">
            {children}
          </span>
        </button>
      </TooltipTrigger>
      <TooltipContent>{copied ? copiedLabel : copyLabel}</TooltipContent>
    </Tooltip>
  )
}

/** Copies text to the clipboard; resolves whether it worked. */
export async function copyText(text: string): Promise<boolean> {
  if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text)
      return true
    } catch {
      // fall through to legacy path
    }
  }
  if (typeof document === "undefined") return false
  // Selected text of the page, not a field: a field takes the focus from the
  // cell, and an open dialog or the full-screen table takes it back before the
  // copy.
  const el = document.createElement("span")
  el.textContent = text
  el.style.cssText =
    "position:fixed;opacity:0;white-space:pre;-webkit-user-select:text;user-select:text"
  // The plain text, without the page's fonts and colors.
  el.addEventListener("copy", (event) => {
    event.stopPropagation()
    if (!event.clipboardData) return
    event.preventDefault()
    event.clipboardData.setData("text/plain", text)
  })
  document.body.appendChild(el)
  try {
    const selection = document.getSelection()
    selection?.selectAllChildren(el)
    const ok = document.execCommand("copy")
    selection?.removeAllRanges()
    return ok
  } catch {
    return false
  } finally {
    el.remove()
  }
}
