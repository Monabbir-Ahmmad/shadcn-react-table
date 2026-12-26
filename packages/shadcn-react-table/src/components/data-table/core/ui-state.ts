import {
  functionalUpdate,
  makeStateUpdater,
  type TableFeature,
  type Updater,
} from "@tanstack/react-table"

import type { FilterMode, GlobalFilterMode } from "../fns/filter-fns"
import type { AdvancedFilterGroup, Density, EditingCell } from "./types"

/**
 * The table's own UI state, kept in TanStack's store next to sorting,
 * filtering and the rest, so it has the same `initialState` / controlled
 * `state` / change-handler forms and parts of the table can subscribe to it.
 */
export interface DataTableUiState {
  density: Density
  isFullscreen: boolean
  showColumnFilters: boolean
  /** Whether the global search box is open. */
  showGlobalFilter: boolean
  /** Active filter mode per column id (columns not listed use their default). */
  columnFilterModes: Record<string, FilterMode>
  globalFilterMode: GlobalFilterMode
  advancedFilter: AdvancedFilterGroup
  showAdvancedFilterPanel: boolean
  /** The cell being edited in cell mode, or `null`. */
  editingCell: EditingCell | null
  /** The row being edited in row or modal mode, or `null`. */
  editingRowId: string | null
  /** Whether the new-row editor is open. */
  isCreating: boolean
  /** Draft values of the row being edited or created, by column id. */
  rowDraft: Record<string, unknown>
  /** Text direction the table renders in, read from the page (`dir="rtl"` on
   *  the table or an ancestor). Drives column resizing, arrow keys and column
   *  virtualization. */
  direction: "ltr" | "rtl"
}

export type DataTableUiStateKey = keyof DataTableUiState

/** Called with the new value of a UI slice when it changes. */
export type UiStateCallbacks = {
  [K in DataTableUiStateKey as `on${Capitalize<K>}Change`]?: (
    value: DataTableUiState[K]
  ) => void
}

export const EMPTY_ADVANCED_FILTER: AdvancedFilterGroup = {
  logic: "and",
  rules: [],
}

/** What the UI state starts from, under any `initialState`. */
export const UI_STATE_DEFAULTS: DataTableUiState = {
  density: "comfortable",
  isFullscreen: false,
  showColumnFilters: false,
  showGlobalFilter: false,
  columnFilterModes: {},
  globalFilterMode: "fuzzy",
  advancedFilter: EMPTY_ADVANCED_FILTER,
  showAdvancedFilterPanel: false,
  editingCell: null,
  editingRowId: null,
  isCreating: false,
  rowDraft: {},
  direction: "ltr",
}

export const UI_STATE_KEYS = Object.keys(
  UI_STATE_DEFAULTS
) as DataTableUiStateKey[]

/** `density` → `onDensityChange`: TanStack's change-handler naming. */
export const changeHandlerKey = (key: DataTableUiStateKey) =>
  `on${key[0]!.toUpperCase()}${key.slice(1)}Change` as keyof UiStateCallbacks

/** Minimal view of the table the UI-state helpers need. */
interface StoreTable {
  store: { state: object }
  baseAtoms: object
}

type WritableAtoms = Record<
  string,
  { set: (updater: (old: unknown) => unknown) => void } | undefined
>

/** The UI slices of the current state. */
export function getUiState(table: { store: { state: object } }) {
  return table.store.state as DataTableUiState
}

/** Registers the UI slices as table state. */
export const uiStateFeature: TableFeature = {
  getInitialState: (initialState) => ({
    ...UI_STATE_DEFAULTS,
    ...initialState,
  }),
  getDefaultTableOptions: (table) =>
    Object.fromEntries(
      UI_STATE_KEYS.map((key) => [
        changeHandlerKey(key),
        makeStateUpdater(key as never, table as never),
      ])
    ),
}

/**
 * A change handler for one UI slice: stores the next value unless the slice is
 * controlled (then the owner's next `state` brings it in), and reports the
 * value to the consumer's callback either way.
 *
 * The owner gets a value, not an updater, and the store only has it after the
 * owner's next render. Until then a second update of the same event starts
 * from the value just reported, as it would from the pending state of a
 * `useState` setter; starting from the store, it would drop the first one.
 * The owner may refuse or change what it is given, without a render to tell,
 * so the reported value is forgotten as soon as the running code ends. A
 * render makes new handlers, which start from the store too.
 */
export function makeUiStateHandler<K extends DataTableUiStateKey>(
  getTable: () => StoreTable | null,
  key: K,
  isControlled: boolean,
  onChange?: (value: DataTableUiState[K]) => void
) {
  let reported: { value: DataTableUiState[K] } | null = null
  return (updater: Updater<DataTableUiState[K]>) => {
    const table = getTable()
    if (!table) return
    const current = reported ? reported.value : getUiState(table)[key]
    const next = functionalUpdate(updater, current)
    if (Object.is(next, current)) return
    if (isControlled) {
      reported = { value: next }
      queueMicrotask(() => {
        reported = null
      })
    } else {
      ;(table.baseAtoms as WritableAtoms)[key]?.set(() => next)
    }
    onChange?.(next)
  }
}

/** The table store, as far as reading its current state needs it. */
interface ReadableStore {
  state: object
  subscribe: (listener: () => void) => unknown
}

// The latest state per store, kept by one listener. Reading `store.state`
// costs a few microseconds (it resolves the derived atom); cells read UI
// values thousands of times per render, so they read this copy instead. Only
// for reads during render and in event handlers: inside another store
// listener the copy can lag behind a nested update, so code there reads
// `store.state` (or `getState()`) directly.
const latestStates = new WeakMap<ReadableStore, { state: object }>()

function latestState(store: ReadableStore): { state: object } {
  let latest = latestStates.get(store)
  if (!latest) {
    const entry = { state: store.state }
    // Lives as long as the store (the table): no unsubscribe needed.
    store.subscribe(() => {
      entry.state = store.state
    })
    latestStates.set(store, entry)
    latest = entry
  }
  return latest
}

/**
 * Adds the UI state to `config` as getters on the table store, so reading a
 * slice gives the current value whenever it is read, not the value from the
 * render that built `config`.
 */
export function withLiveUiState<T extends object>(
  config: T,
  store: ReadableStore
): T & DataTableUiState {
  const latest = latestState(store)
  // Controlled values from `state` reach the store during the holder's
  // render, before any store notification; refresh the copy now so the parts
  // rendering in this pass read them.
  latest.state = store.state
  for (const key of UI_STATE_KEYS) {
    Object.defineProperty(config, key, {
      get: () => (latest.state as DataTableUiState)[key],
      enumerable: true,
      configurable: true,
    })
  }
  return config as T & DataTableUiState
}
