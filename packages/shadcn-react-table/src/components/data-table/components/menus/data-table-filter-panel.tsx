"use client"
"use no memo"

import type { RowData } from "@tanstack/react-table"
import * as React from "react"

import { Button } from "@workspace/ui/components/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@workspace/ui/components/dialog"
import { Input } from "@workspace/ui/components/input"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@workspace/ui/components/select"

import type {
  AdvancedFilterGroup,
  AdvancedFilterOperator,
  AdvancedFilterRule,
  DataTableInstance,
  FilterVariant,
} from "../../core/types"
import {
  getOperatorsForVariant,
  isValuelessOperator,
} from "../../fns/advanced-filter"
import { getColumnLabel } from "../../helpers/column-label"
import type { DataTableColumn } from "../../core/table-types"
import { dt } from "../../core/internal"
import { SELECT_LIST_PROPS } from "../../helpers/select-list-props"
import { ownLayoutPart } from "../region"
import { ReturnFocus } from "../return-focus"

// Stands in for the All/Any picker when splitting the localized sentence.
const LOGIC_SLOT = "\u0000"

// Ids for new rules, counted per page load. Rules saved by an earlier page load
// may already have the next ones, so those are skipped.
let ruleSeq = 0
function nextRuleId(rules: AdvancedFilterRule[]): string {
  let id: string
  do id = `cn-adv-rule-${++ruleSeq}`
  while (rules.some((rule) => rule.id === id))
  return id
}

function columnVariant<TData extends RowData>(
  column: DataTableColumn<TData, unknown> | undefined
): FilterVariant {
  return column?.columnDef.meta?.filterVariant ?? "text"
}

function valueInputType(
  variant: FilterVariant
): "text" | "number" | "date" | "datetime-local" | "time" {
  if (variant === "range" || variant === "range-slider") return "number"
  if (variant === "date" || variant === "date-range") return "date"
  if (variant === "datetime" || variant === "datetime-range")
    return "datetime-local"
  if (variant === "time" || variant === "time-range") return "time"
  return "text"
}

type Localization<TData extends RowData> =
  DataTableInstance<TData>["dataTable"]["localization"]

/**
 * Modal dialog for building compound AND/OR filter rules. Edits accumulate in a
 * local draft and are only committed when "Apply" is clicked — closing or
 * cancelling discards them. The body is mounted only while open, so the draft
 * is freshly seeded from the active filter each time the dialog opens.
 */
export function DataTableFilterPanelContent<TData extends RowData>({
  table,
}: {
  table: DataTableInstance<TData>
}) {
  const { showAdvancedFilterPanel, setShowAdvancedFilterPanel } = dt(table)
  return (
    <Dialog
      open={showAdvancedFilterPanel}
      onOpenChange={setShowAdvancedFilterPanel}
    >
      {showAdvancedFilterPanel && (
        <>
          <ReturnFocus />
          <FilterPanelBody table={table} />
        </>
      )}
    </Dialog>
  )
}

/** The advanced filter dialog for your own layout. It follows the table state
 *  by itself (see `ownLayoutPart`). */
export const DataTableFilterPanel = ownLayoutPart(DataTableFilterPanelContent)

function FilterPanelBody<TData extends RowData>({
  table,
}: {
  table: DataTableInstance<TData>
}) {
  const {
    localization,
    icons,
    advancedFilter,
    setAdvancedFilter,
    setShowAdvancedFilterPanel,
  } = dt(table)

  // Seeded once on mount (the dialog body remounts each open).
  const [draft, setDraft] = React.useState<AdvancedFilterGroup>(advancedFilter)

  const { logic, rules } = draft
  const columns = table.getAllLeafColumns().filter((c) => c.getCanFilter())

  const updateRule = (id: string, patch: Partial<AdvancedFilterRule>) =>
    setDraft((group) => ({
      ...group,
      rules: group.rules.map((r) => (r.id === id ? { ...r, ...patch } : r)),
    }))

  const addRule = () => {
    const column = columns[0]
    if (!column) return
    const operator =
      getOperatorsForVariant(columnVariant(column))[0] ?? "contains"
    const id = nextRuleId(rules)
    setDraft((group) => ({
      ...group,
      rules: [
        ...group.rules,
        { id, columnId: column.id, operator, value: undefined },
      ],
    }))
  }

  const removeRule = (id: string) =>
    setDraft((group) => ({
      ...group,
      rules: group.rules.filter((r) => r.id !== id),
    }))

  const clearAll = () => setDraft((group) => ({ ...group, rules: [] }))

  const apply = () => {
    setAdvancedFilter(draft)
    setShowAdvancedFilterPanel(false)
  }

  // Changing the column may invalidate the operator/value, so reconcile both.
  const changeColumn = (rule: AdvancedFilterRule, columnId: string) => {
    const operators = getOperatorsForVariant(
      columnVariant(table.getColumn(columnId))
    )
    const operator = operators.includes(rule.operator)
      ? rule.operator
      : (operators[0] ?? "contains")
    updateRule(rule.id, {
      columnId,
      operator,
      value: undefined,
      value2: undefined,
    })
  }

  const changeOperator = (
    rule: AdvancedFilterRule,
    operator: AdvancedFilterOperator
  ) =>
    updateRule(
      rule.id,
      isValuelessOperator(operator)
        ? { operator, value: undefined, value2: undefined }
        : { operator }
    )

  // The localized sentence around the All/Any picker, split where the
  // language puts it.
  const [matchBefore = "", matchAfter = ""] = localization
    .advancedFiltersMatch(LOGIC_SLOT)
    .split(LOGIC_SLOT)
    .map((part) => part.trim())

  return (
    <DialogContent className="sm:max-w-lg">
      <DialogHeader>
        <DialogTitle>{localization.advancedFilters}</DialogTitle>
        <DialogDescription className="sr-only">
          {localization.advancedFilters}
        </DialogDescription>
      </DialogHeader>

      <div className="flex max-h-[50vh] flex-col gap-2 overflow-y-auto">
        <div className="flex flex-wrap items-center gap-2 text-sm">
          {matchBefore && (
            <span className="text-muted-foreground">{matchBefore}</span>
          )}
          <Select
            value={logic === "or" ? "any" : "all"}
            onValueChange={(v) =>
              setDraft((group) => ({
                ...group,
                logic: v === "any" ? "or" : "and",
              }))
            }
          >
            <SelectTrigger className="w-auto min-w-20">
              <SelectValue />
            </SelectTrigger>
            <SelectContent {...SELECT_LIST_PROPS}>
              <SelectItem value="all">
                {localization.advancedFiltersMatchAll}
              </SelectItem>
              <SelectItem value="any">
                {localization.advancedFiltersMatchAny}
              </SelectItem>
            </SelectContent>
          </Select>
          {matchAfter && (
            <span className="text-muted-foreground">{matchAfter}</span>
          )}
        </div>

        {rules.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            {localization.advancedFiltersEmpty}
          </p>
        ) : (
          <div className="flex flex-col gap-2">
            {rules.map((rule) => {
              const column = table.getColumn(rule.columnId)
              const variant = columnVariant(column)
              const operators = getOperatorsForVariant(variant)
              return (
                <div
                  key={rule.id}
                  className="flex flex-col gap-2 rounded-md border p-2"
                >
                  <div className="flex items-center gap-2">
                    <Select
                      value={rule.columnId}
                      // Base UI's Select can emit null (cleared value); Radix
                      // never does. Guard so both flavors type-check.
                      onValueChange={(v) => {
                        if (v != null) changeColumn(rule, v)
                      }}
                    >
                      <SelectTrigger className="flex-1">
                        <SelectValue
                          placeholder={localization.advancedFiltersColumn}
                        />
                      </SelectTrigger>
                      <SelectContent {...SELECT_LIST_PROPS}>
                        {columns.map((c) => (
                          <SelectItem key={c.id} value={c.id}>
                            {getColumnLabel(c)}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      className="shrink-0"
                      aria-label={localization.removeFilterRule}
                      onClick={() => removeRule(rule.id)}
                    >
                      <icons.clear />
                    </Button>
                  </div>
                  <div className="flex items-center gap-2">
                    <Select
                      value={rule.operator}
                      onValueChange={(v) =>
                        changeOperator(rule, v as AdvancedFilterOperator)
                      }
                    >
                      <SelectTrigger
                        className="w-40 shrink-0"
                        aria-label={localization.advancedFiltersOperator}
                      >
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent {...SELECT_LIST_PROPS}>
                        {operators.map((op) => (
                          <SelectItem key={op} value={op}>
                            {localization.advancedFilterOperators[op] ?? op}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <RuleValueInput
                      rule={rule}
                      variant={variant}
                      column={column}
                      localization={localization}
                      onChange={(patch) => updateRule(rule.id, patch)}
                    />
                  </div>
                </div>
              )
            })}
          </div>
        )}

        <Button
          variant="outline"
          size="sm"
          className="self-start"
          onClick={addRule}
          disabled={columns.length === 0}
        >
          {localization.advancedFiltersAddRule}
        </Button>
      </div>

      <DialogFooter className="sm:justify-between">
        <Button
          variant="ghost"
          size="sm"
          onClick={clearAll}
          disabled={rules.length === 0}
        >
          {localization.advancedFiltersClearAll}
        </Button>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setShowAdvancedFilterPanel(false)}
          >
            {localization.cancel}
          </Button>
          <Button size="sm" onClick={apply}>
            {localization.advancedFiltersApply}
          </Button>
        </div>
      </DialogFooter>
    </DialogContent>
  )
}

function RuleValueInput<TData extends RowData>({
  rule,
  variant,
  column,
  localization,
  onChange,
}: {
  rule: AdvancedFilterRule
  variant: FilterVariant
  column: DataTableColumn<TData, unknown> | undefined
  localization: Localization<TData>
  onChange: (patch: Partial<AdvancedFilterRule>) => void
}) {
  if (isValuelessOperator(rule.operator)) return null

  const options = column?.columnDef.meta?.filterSelectOptions
  if ((variant === "select" || variant === "multi-select") && options?.length) {
    return (
      <Select
        value={(rule.value as string | undefined) ?? ""}
        onValueChange={(v) => onChange({ value: v })}
      >
        <SelectTrigger className="flex-1">
          <SelectValue placeholder={localization.advancedFiltersValue} />
        </SelectTrigger>
        <SelectContent {...SELECT_LIST_PROPS}>
          {options.map((o) => (
            <SelectItem key={o.value} value={o.value}>
              {o.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    )
  }

  if (variant === "checkbox") {
    return (
      <Select
        value={rule.value === undefined ? "" : String(rule.value)}
        onValueChange={(v) => onChange({ value: v === "true" })}
      >
        <SelectTrigger className="flex-1">
          <SelectValue placeholder={localization.advancedFiltersValue} />
        </SelectTrigger>
        <SelectContent {...SELECT_LIST_PROPS}>
          <SelectItem value="true">{localization.true}</SelectItem>
          <SelectItem value="false">{localization.false}</SelectItem>
        </SelectContent>
      </Select>
    )
  }

  const type = valueInputType(variant)
  if (rule.operator === "between") {
    return (
      <div className="flex flex-1 items-center gap-1">
        <Input
          type={type}
          value={(rule.value as string | undefined) ?? ""}
          onChange={(e) => onChange({ value: e.target.value })}
          placeholder={localization.min}
        />
        <span className="text-muted-foreground">–</span>
        <Input
          type={type}
          value={(rule.value2 as string | undefined) ?? ""}
          onChange={(e) => onChange({ value2: e.target.value })}
          placeholder={localization.max}
        />
      </div>
    )
  }

  return (
    <Input
      type={type}
      className="flex-1"
      value={(rule.value as string | undefined) ?? ""}
      onChange={(e) => onChange({ value: e.target.value })}
      placeholder={localization.advancedFiltersValue}
    />
  )
}
