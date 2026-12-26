---
"@monabbir/shadcn-react-table": patch
---

**Fixed:** Editing and creating rows:

- A number editor keeps what you type: `1.05` was saved as `15`, and `-0.5` lost its minus sign.
- With `editDisplayMode: "table"`, cells show new data after a refresh, and leaving a field no longer writes the old value over it or saves again what Enter has just saved.
- A late `exit()` closes only the form it was made for, and Save is off while `isSaving` is true.
- A `select` cell editor can be left without saving. Clicking another cell or a button while an editor is open now works at the first click.
- The inline create row lines up with pinned columns, shows without `enableEditing`, and takes Enter and Escape. A hidden column's `validate` no longer turns Save off there or in an inline row edit.
- A `validate` that returns an empty string counts as no error.
- Enter and Escape that belong to an input method (Japanese, Chinese, Korean…) no longer save or cancel.
