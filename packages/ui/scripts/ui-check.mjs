#!/usr/bin/env node
// Part of `pnpm lint`: every primitive must stay in hook class form, so the
// docs site's style switch reaches it. `shadcn add` bakes one style's classes
// into a file; this check reports that, and a hook a style sheet lacks.
import { existsSync, promises as fs } from "node:fs"
import path from "node:path"
import process from "node:process"
import { fileURLToPath } from "node:url"

import { hookClasses, sheetRules } from "./ui-transforms.mjs"

const APP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")
const UI_DIR = path.join(APP, "src", "components")
const STYLES_DIR = path.join(APP, "src", "styles")
const rel = (file) => path.relative(APP, file).replaceAll("\\", "/")

const source = JSON.parse(
  await fs.readFile(path.join(APP, "ui-source.json"), "utf8")
)
const components = source.components ?? {}
const unstyled = source.unstyled ?? {}

const sheets = {}
for (const style of source.styles) {
  const file = path.join(STYLES_DIR, `style-${style}.css`)
  sheets[style] = existsSync(file)
    ? sheetRules(await fs.readFile(file, "utf8"))
    : null
}

const files = existsSync(UI_DIR)
  ? (await fs.readdir(UI_DIR)).filter((file) => file.endsWith(".tsx")).sort()
  : []
const findings = []

for (const [style, rules] of Object.entries(sheets)) {
  if (!rules) {
    findings.push(
      `src/styles/style-${style}.css is missing; run \`pnpm --filter @workspace/ui ui:add --all\``
    )
  }
}

for (const file of files) {
  const name = file.slice(0, -4)
  const full = path.join(UI_DIR, file)
  const entry = components[name]
  if (!entry) {
    findings.push(
      `${rel(full)}: not added by ui:add; run \`pnpm --filter @workspace/ui ui:add ${name}\``
    )
    continue
  }
  const present = new Set(hookClasses(await fs.readFile(full, "utf8")))
  const lost = entry.hooks.filter((hook) => !present.has(hook))
  if (lost.length) {
    findings.push(
      `${rel(full)}: missing hook classes ${lost.join(", ")}; run \`pnpm --filter @workspace/ui ui:add ${name}\``
    )
  }
  for (const [style, rules] of Object.entries(sheets)) {
    if (!rules) continue
    const allowed = new Set(unstyled[style] ?? [])
    for (const hook of present) {
      if (!rules.has(hook) && !allowed.has(hook)) {
        findings.push(
          `${rel(full)}: ${hook} has no rule in src/styles/style-${style}.css`
        )
      }
    }
  }
}

for (const name of Object.keys(components).sort()) {
  if (!files.includes(`${name}.tsx`)) {
    findings.push(
      `${name}: listed in ui-source.json, src/components/${name}.tsx is gone`
    )
  }
}

if (findings.length) {
  for (const finding of findings) console.error(`ui:check: ${finding}`)
  process.exit(1)
}
console.log(
  `ui:check: ${files.length} components in hook class form, ${source.styles.length} style sheets`
)
