"use client"
"use no memo"

import * as React from "react"

/** The control that the focus is on. In a menu, which closes as it opens
 *  something, that is the button of the menu. */
function getFocusedControl(): HTMLElement | null {
  if (typeof document === "undefined") return null
  let control = document.activeElement as HTMLElement | null
  for (;;) {
    const menu = control?.closest('[role="menu"]')
    const button = document.getElementById(
      menu?.getAttribute("aria-labelledby") ?? ""
    )
    if (!button || menu?.contains(button)) break
    control = button
  }
  return control
}

/**
 * Gives the focus back to the control that opened a dialog, once the dialog is
 * gone. For one that opens with the table state: it has no trigger of its own,
 * and Radix then leaves the focus nowhere. Draw it with the dialog's content,
 * and only while that is open. It leaves a focus that went somewhere else
 * alone.
 */
export function ReturnFocus() {
  // Read before the dialog takes the focus.
  const [control] = React.useState(getFocusedControl)
  React.useEffect(
    () => () => {
      // Once the dialog is out of the document, and has let go of the focus.
      setTimeout(() => {
        const active = document.activeElement
        if (active && active !== document.body) return
        if (control?.isConnected) control.focus()
      })
    },
    [control]
  )
  return null
}
