---
"@monabbir/shadcn-react-table": patch
---

**Changed:** The `range-slider` filter follows its mode. The modes that compare with one number (Equals, Less than…) show a number box instead of two thumbs that could not match, and Empty and Not empty no longer show "NaN". A thumb at the end of the slider sets no limit, so rows that appear past it later are not hidden (the filter value has `""` for that side). Your own filter functions, and servers under `manualFiltering`, still get two numbers. Blank cells no longer pull the slider's minimum to 0.
