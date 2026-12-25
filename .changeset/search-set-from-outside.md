---
"@monabbir/shadcn-react-table": patch
---

**Fixed:** React no longer logs "Cannot update a component while rendering a different component" when a global search is set from outside (`table.setGlobalFilter`, controlled state) while the search box is closed. The box still opens together with the filtered rows. After `table.setGlobalFilter`, the toolbar is now drawn once instead of twice, unless your app controls `globalFilter` or `showGlobalFilter`.
