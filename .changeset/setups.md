---
"@monabbir/shadcn-react-table": patch
---

**Fixed:** The table works in more projects:

- In an app that builds with React Compiler, rows, editors and the search box no longer keep showing old state.
- It compiles in Vite apps again (`tsc -b` failed with TS1294).
- With Base UI components, `DataTableFacetFilter` no longer crashes, a partly selected group shows as partly checked, and a press outside the edit dialog keeps unsaved changes.
