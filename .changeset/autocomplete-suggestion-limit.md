---
"@monabbir/shadcn-react-table": patch
---

**Changed:** An `autocomplete` column filter suggests up to 100 values at a time, so a column with thousands of different values no longer slows the table down. Typing brings up matching values beyond the first 100, and the filter still accepts any text.
