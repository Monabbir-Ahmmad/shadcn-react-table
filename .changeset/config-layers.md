---
"@monabbir/shadcn-react-table": patch
---

**Fixed:** A `DataTableConfigProvider` inside another one adds to the outer one's settings: an inner provider with only `icons` no longer resets the language to English. An icon or a localization key that is `undefined` (`icons={{ search: brand ? BrandSearch : undefined }}`) keeps the value from the provider or the default. It crashed the table or left a label blank.
