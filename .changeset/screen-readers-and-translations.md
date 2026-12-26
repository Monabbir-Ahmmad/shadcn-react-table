---
"@monabbir/shadcn-react-table": patch
---

**Fixed:** Screen readers and translations:

- Dragging announces names, not internal ids. The operator picker of the advanced filter and the right-click menu of a cell have names.
- The labels of a column with several aggregations ("Sum", "Mean"…) are translated in every bundled language. Czech and Slovak no longer list two filter modes under one name.
- Nine localization keys that the table never shows are optional and deprecated: `sortedAscending`, `sortedDescending`, `groupedBy`, `expand`, `collapse`, `toggleColumnVisibility`, `delete`, `create` and `required`.
