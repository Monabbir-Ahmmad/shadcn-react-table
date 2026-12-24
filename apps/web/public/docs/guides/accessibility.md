# Accessibility & keyboard

The table is built to be used without a mouse and with a screen reader. Its parts are checked with [axe](https://github.com/dequelabs/axe-core) in a real browser in CI.

## The grid

With `enableKeyboardNavigation` (on by default) the table is an ARIA grid: one Tab stop for the whole body, `aria-rowcount` / `aria-colcount` for the full data (also when rows or columns are virtualized), and `aria-rowindex` / `aria-colindex` on every row and cell. Turn it off and the table is a plain `<table>`.

| Keys                                                    | What they do                                                                                                                                                         |
| ------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Arrow keys                                              | Move between cells (left and right are mirrored in right-to-left tables)                                                                                             |
| Right / Left arrow (on the tree cell of an inline tree) | Open a closed row, or close an open one, when the key can do so; otherwise they move the focus (mirrored in right-to-left tables)                                    |
| Home / End                                              | First / last cell in the row                                                                                                                                         |
| Ctrl + Home / Ctrl + End                                | First / last cell in the table                                                                                                                                       |
| Page Up / Page Down                                     | Up / down a screenful of rows                                                                                                                                        |
| Enter or F2                                             | Activate the cell: open its editor, toggle its checkbox, follow its link. Moves into the cell instead when it holds a menu button, a drag handle or several controls |
| Tab / Shift + Tab (inside a cell)                       | Next / previous control of the cell                                                                                                                                  |
| Ctrl + C (Cmd + C)                                      | Copy the focused cell's text                                                                                                                                         |
| Escape                                                  | Cancel an edit; go back from a control to its cell; leave full screen                                                                                                |

Rows and columns that aren't rendered (virtualization) are scrolled into view as you reach them. Focus comes back to the same cell after an edit is saved or cancelled, and to the nearest cell when its row is deleted.

A cell with one plain control (a checkbox, a link, an edit button) is activated straight from the cell. A cell with a menu button (the row actions menu), a drag handle or several controls takes two steps: Enter or F2 moves focus onto the first control, where its own keys work (Enter or the down arrow opens a menu, Space picks a row up). Tab and Shift + Tab move between the controls of the cell, and Escape, or Shift + Tab on the first control, goes back to the cell. A key that a control uses itself does not move the grid.

A cell that spans columns (a column's `spanColumns`, TanStack's cell spanning) is drawn as one cell and is one stop: Left and Right step over the columns it covers, and Up and Down keep the column you came from.

## Headers and controls

- Sort buttons report `aria-sort`; menus, filters and toggles are real buttons with names from `localization`.
- **Resize a column** from the keyboard: Tab to its handle (a separator that announces the width), then the arrow keys (10px, or 50px with Shift), Home / End for the limits, Enter to fit.
- **Reorder** columns and rows from the keyboard: focus the drag handle (for a row, Enter or F2 on its cell), Space to pick it up, the arrow keys to move, Space to drop, Escape to cancel. Each step is announced in the table's language, naming columns by their label and rows by their position.
- The columns the table adds itself (selection, actions, expand, row pin, drag) have names for screen readers even when they show no header text.

## State changes

- Selecting rows updates a polite status banner; loading is announced the same way.
- Full screen is a modal dialog: focus stays inside, the page doesn't scroll behind it, and Escape leaves it. Opened from outside the table (`table.setIsFullscreen(true)` in your own button), it takes the focus and gives it back when it closes; opened from the table, focus stays in the table. A table that starts in full screen leaves the focus of the loading page alone.
- Selection uses checkboxes, with a mixed state on select-all for "some selected". With single selection, checking a row unchecks the one before it.

## Motion and language

- The progress bar and the column-drag slide respect "reduce motion".
- 38 languages, right-to-left included (see [Localization](/docs/guides/localization) and [Right-to-left](/docs/guides/rtl)); numbers and dates follow the language.

## What you can do

- Give each table a name with `slotProps: { table: { "aria-label": "People" } }` (a `title` shows above the table but doesn't name the grid).
- Keep custom `cell` renderers keyboard-friendly: Enter activates the first focusable control in a cell.
- Check your own colors: contrast comes from your theme, so it isn't part of the table's checks.

## Related

- [Row selection](https://monabbir-ahmmad.github.io/shadcn-react-table/docs/guides/row-selection): Set enableRowSelection: true to add a leading checkbox column.
- [Column resizing](https://monabbir-ahmmad.github.io/shadcn-react-table/docs/guides/column-resizing): Set enableColumnResizing: true to add a drag handle on each column's edge.
- [Column ordering](https://monabbir-ahmmad.github.io/shadcn-react-table/docs/guides/column-ordering): Set enableColumnOrdering: true to add a drag grip to each header.
