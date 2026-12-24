---
"@monabbir/shadcn-react-table": patch
---

**Fixed:** The table works in an app that builds with React Compiler. Its files are copied into your app, so the compiler processed them too, and rows, editors, selection marks and the search box kept showing old state. They now opt out of the compiler with `"use no memo"`; your own components are still compiled.
