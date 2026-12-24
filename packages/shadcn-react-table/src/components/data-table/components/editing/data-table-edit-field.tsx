"use client"
"use no memo"

import * as React from "react"

import { Input } from "@workspace/ui/components/input"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@workspace/ui/components/select"

import type { DataTableFilterOption, EditVariant } from "../../core/types"
import {
  getOpenChangeKey,
  isComposingKey,
  type OpenChangeDetails,
} from "../../helpers/key-press"
import { stopPropagation } from "../../helpers/stop-propagation"
import { mergeProps } from "../../helpers/slot-props"
import { SELECT_LIST_PROPS } from "../../helpers/select-list-props"

/** The number in a number input's text, "" when it is empty. */
const toNumber = (text: string): number | "" =>
  text === "" ? "" : Number(text)

/**
 * A controlled inline edit field (text / number / select). The parent owns the
 * draft value; this renders the input, surfaces validation errors, and wires
 * Enter (commit) / Escape (cancel) / blur (leave) for text inputs; select
 * commits on pick with the picked value. A field among several (a row or a
 * dialog) takes `onSubmit` instead of `onCommit`: Enter submits them all,
 * while moving between them or picking an option does not.
 */
export function DataTableEditField({
  value,
  onChange,
  onCommit,
  onSubmit,
  onLeave,
  onCancel,
  variant = "text",
  options,
  error,
  ariaLabel,
  id,
  autoFocus,
  fieldProps,
}: {
  /** Extra props for the input (or the select's trigger): `slotProps.editField`. */
  fieldProps?: Record<string, unknown>
  value: unknown
  onChange: (value: unknown) => void
  onCommit?: (value?: unknown) => void
  /** Enter in a text field: saves the row or dialog this field is one of. */
  onSubmit?: () => void
  /** The focus left the field. For a select also: its list closed with
   *  nothing picked, or Escape was pressed while it was closed. */
  onLeave?: () => void
  onCancel?: () => void
  variant?: EditVariant
  options?: DataTableFilterOption[]
  error?: string
  ariaLabel: string
  /** For a `<label htmlFor>` naming the field. */
  id?: string
  autoFocus?: boolean
}) {
  // The draft of a number is a number, which cannot tell "1.0" from "1": the
  // text is kept while it is typed, so that the next digit lands after it. It
  // is shown for as long as it stands for the parent's value.
  const [typed, setTyped] = React.useState<string | null>(null)
  const text =
    typed !== null && Object.is(toNumber(typed), value)
      ? typed
      : value == null
        ? ""
        : String(value)

  // The list's open state is controlled so that Radix, too, reports a change
  // while its event is being handled (see `getOpenChangeKey`).
  const [listOpen, setListOpen] = React.useState(false)
  const pickedRef = React.useRef(false)

  if (variant === "select") {
    const selected = value == null ? "" : String(value)
    const onListOpenChange = (open: boolean, details?: OpenChangeDetails) => {
      setListOpen(open)
      if (open) pickedRef.current = false
      // Escape closes the list only: the focus goes back to the trigger, where
      // a second Escape leaves the field.
      else if (
        !pickedRef.current &&
        getOpenChangeKey(details)?.key !== "Escape"
      ) {
        onLeave?.()
      }
    }
    return (
      <div
        className="flex flex-col gap-0.5"
        onClick={stopPropagation}
        onDoubleClick={stopPropagation}
      >
        <Select
          // Always controlled: "" shows the placeholder in both Radix and
          // Base UI, while `undefined` would flip to uncontrolled.
          value={selected}
          open={listOpen}
          onOpenChange={onListOpenChange}
          onValueChange={(picked) => {
            // Picking the current value again changes nothing. Radix does not
            // report it, Base UI does.
            if (picked === selected) return
            pickedRef.current = true
            // Options carry strings; a numeric value stays a number.
            const next =
              typeof value === "number" &&
              typeof picked === "string" &&
              picked.trim() !== "" &&
              !Number.isNaN(Number(picked))
                ? Number(picked)
                : picked
            onChange(next)
            // Select commits on pick. Pass the value: the parent's draft
            // state has not updated yet in this tick.
            onCommit?.(next)
          }}
        >
          <SelectTrigger
            {...mergeProps(
              {
                className: "w-full",
                id,
                "aria-label": ariaLabel,
                "aria-invalid": !!error,
                autoFocus,
                // The focus moves into the list while it is open.
                onBlur: () => {
                  if (!listOpen) onLeave?.()
                },
                onKeyDown: (e: React.KeyboardEvent) => {
                  // Prevented: this key press has just closed the list.
                  if (e.key !== "Escape" || listOpen || e.defaultPrevented)
                    return
                  if (!onLeave) return
                  e.preventDefault()
                  // Not also an Escape for the table around it (full screen).
                  e.stopPropagation()
                  onLeave()
                },
              } as React.ComponentProps<typeof SelectTrigger>,
              fieldProps
            )}
          >
            <SelectValue placeholder="—" />
          </SelectTrigger>
          <SelectContent {...SELECT_LIST_PROPS}>
            {(options ?? []).map((option) => (
              <SelectItem key={option.value} value={option.value}>
                {option.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {error && <FieldError>{error}</FieldError>}
      </div>
    )
  }

  return (
    <div
      className="flex flex-col gap-0.5"
      onClick={stopPropagation}
      onDoubleClick={stopPropagation}
    >
      <Input
        {...mergeProps(
          {
            autoFocus,
            type: variant === "number" ? "number" : "text",
            inputMode: variant === "number" ? "decimal" : undefined,
            value: variant === "number" ? text : String(value ?? ""),
            id,
            "aria-label": ariaLabel,
            "aria-invalid": !!error,
            onChange: (e: React.ChangeEvent<HTMLInputElement>) => {
              if (variant !== "number") return onChange(e.target.value)
              setTyped(e.target.value)
              onChange(toNumber(e.target.value))
            },
            onKeyDown: (e: React.KeyboardEvent<HTMLInputElement>) => {
              if (isComposingKey(e.nativeEvent)) return
              if (e.key === "Enter") {
                e.preventDefault()
                onCommit?.()
                onSubmit?.()
              } else if (e.key === "Escape") {
                e.preventDefault()
                onCancel?.()
              }
            },
            onBlur: () => {
              setTyped(null)
              onLeave?.()
            },
          } as React.ComponentProps<"input">,
          fieldProps
        )}
      />
      {error && <FieldError>{error}</FieldError>}
    </div>
  )
}

function FieldError({ children }: { children: React.ReactNode }) {
  return <span className="text-[10px] text-destructive">{children}</span>
}
