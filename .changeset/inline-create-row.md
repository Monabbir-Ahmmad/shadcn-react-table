---
"@monabbir/shadcn-react-table": patch
---

**Fixed:** The inline create row (`createDisplayMode: "row"`) puts its fields under the right headers when columns are pinned, and keeps them there while the table scrolls sideways. It also shows without `enableEditing`, like the create dialog. A hidden column is not asked for in the inline create row or in `editDisplayMode: "row"`, so its `validate` no longer turns Save off there with no field to correct.
