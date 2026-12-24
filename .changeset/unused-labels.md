---
"@monabbir/shadcn-react-table": patch
---

**Fixed:** Screen readers now name the operator picker of the advanced filter dialog (`advancedFiltersOperator`) and the right-click menu of a cell (`cellActions`). Nine localization keys that the table never shows are now optional and marked as deprecated, so a full translation can leave them out: `sortedAscending`, `sortedDescending`, `groupedBy`, `expand`, `collapse`, `toggleColumnVisibility`, `delete`, `create` and `required`. Nothing changes for a translation that has them.
