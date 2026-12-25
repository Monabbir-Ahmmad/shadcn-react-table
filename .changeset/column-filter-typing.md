---
"@monabbir/shadcn-react-table": patch
---

**Changed:** Typing in a text, autocomplete or number column filter no longer loses keystrokes when the filter state is stored late (a router, async state). Under `manualFiltering` these fields now wait for a pause of 300 ms in typing before they change `columnFilters`, as the search box does, so each keystroke does not send a request: `onColumnFiltersChange` is called 300 ms after the last key, where it was called at once. The length of the pause is fixed. Text is still sent when its field closes before the pause is over. A reset made while the text is on its way empties the field, and the search box.
