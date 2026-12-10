#!/usr/bin/env node
// Adds or re-syncs shadcn primitives in their hook class form: shadcn's
// radix-base registry source at the ref pinned in ui-source.json, with the
// `cn-*` classes kept so the docs site can switch styles live. Needs network.
//   pnpm --filter @workspace/ui ui:add <name...>   add components (+ deps)
//   pnpm --filter @workspace/ui ui:add --all       re-sync every component
//                                                  and the style sheets
import { existsSync, promises as fs } from "node:fs"
import { builtinModules } from "node:module"
import path from "node:path"
import process from "node:process"
import { fileURLToPath } from "node:url"
import * as prettier from "prettier"

import { fitComponent, hookClasses, sheetRules } from "./ui-transforms.mjs"

const APP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")
const SOURCE_FILE = path.join(APP, "ui-source.json")
const UI_DIR = path.join(APP, "src", "components")
const STYLES_DIR = path.join(APP, "src", "styles")
const NAME = /^[a-z0-9]+(?:-[a-z0-9]+)*$/
const CONCURRENCY = 8

const componentFile = (name) => `apps/v4/registry/bases/radix/ui/${name}.tsx`
const sheetFile = (style) => `apps/v4/registry/styles/style-${style}.css`

function fail(message) {
  console.error(`ui:add: ${message}`)
  process.exit(1)
}

async function readSource() {
  const data = JSON.parse(await fs.readFile(SOURCE_FILE, "utf8"))
  if (!data.repo || !data.ref || !Array.isArray(data.styles)) {
    throw new Error("ui-source.json: `repo`, `ref` and `styles` are required")
  }
  return { components: {}, unstyled: {}, ...data }
}

// Sorted keys: a rerun changes nothing.
async function writeSource(data) {
  const sorted = (object) =>
    Object.fromEntries(
      Object.keys(object)
        .sort()
        .map((key) => [key, object[key]])
    )
  const out = {
    repo: data.repo,
    ref: data.ref,
    styles: data.styles,
    components: sorted(data.components),
    unstyled: sorted(data.unstyled),
  }
  await fs.writeFile(
    SOURCE_FILE,
    await format(SOURCE_FILE, JSON.stringify(out, null, 2))
  )
}

const ATTEMPTS = 3

// Network errors are retried; an HTTP error (a missing file) is not.
async function download(source, file) {
  const url = `https://raw.githubusercontent.com/${source.repo}/${encodeURIComponent(source.ref)}/${file}`
  let failure
  for (let attempt = 1; attempt <= ATTEMPTS; attempt++) {
    let response
    try {
      response = await fetch(url)
    } catch (error) {
      failure = error.cause?.code ?? error.message
      continue
    }
    if (!response.ok) {
      throw new Error(
        `download failed: ${file} at ${source.ref} (HTTP ${response.status})`
      )
    }
    return (await response.text()).replaceAll("\r\n", "\n")
  }
  throw new Error(
    `download failed: ${file} at ${source.ref} (${failure}, ${ATTEMPTS} attempts)`
  )
}

/** Runs `task` over `items`, at most CONCURRENCY at a time, keeping order. */
async function mapLimit(items, task) {
  const results = new Array(items.length)
  let next = 0
  const worker = async () => {
    while (next < items.length) {
      const index = next++
      results[index] = await task(items[index])
    }
  }
  await Promise.all(Array.from({ length: CONCURRENCY }, worker))
  return results
}

function packageOf(specifier) {
  if (specifier.startsWith(".") || specifier.startsWith("node:")) return null
  const parts = specifier.split("/")
  const name = specifier.startsWith("@")
    ? parts.slice(0, 2).join("/")
    : parts[0]
  if (name === "@workspace/ui" || builtinModules.includes(name)) return null
  return name
}

function importedPackages(text) {
  const found = new Set()
  for (const match of text.matchAll(/\sfrom\s+["']([^"']+)["']/g)) {
    const name = packageOf(match[1])
    if (name) found.add(name)
  }
  return found
}

// With the repo's Prettier config a second run changes nothing.
async function format(file, text) {
  const options = (await prettier.resolveConfig(file)) ?? {}
  return prettier.format(text, { ...options, filepath: file })
}

async function installedNames() {
  if (!existsSync(UI_DIR)) return []
  return (await fs.readdir(UI_DIR))
    .filter((file) => file.endsWith(".tsx"))
    .map((file) => file.slice(0, -4))
}

async function main() {
  const args = process.argv.slice(2)
  const all = args.includes("--all")
  const named = args.filter((arg) => arg !== "--all")
  if (!all && !named.length) {
    fail("name a component (ui:add dialog) or pass --all")
  }
  for (const name of named) {
    if (!NAME.test(name)) fail(`not a component name: "${name}"`)
  }

  const source = await readSource()
  const onDisk = await installedNames()
  const installed = new Set([...Object.keys(source.components), ...onDisk])

  // Everything is downloaded and fitted before the first write: a fault
  // writes nothing.
  const fitted = new Map()
  let wave = [...new Set(all ? [...installed, ...named] : named)]
  while (wave.length) {
    const texts = await mapLimit(wave, (name) =>
      download(source, componentFile(name))
    )
    const next = new Set()
    wave.forEach((name, index) => {
      const result = fitComponent(texts[index], componentFile(name))
      fitted.set(name, result)
      for (const dependency of result.components) {
        if (!installed.has(dependency) && !fitted.has(dependency)) {
          next.add(dependency)
        }
      }
    })
    wave = [...next].filter((name) => !fitted.has(name))
  }

  const sheets = new Map()
  if (all) {
    const texts = await mapLimit(source.styles, (style) =>
      download(source, sheetFile(style))
    )
    source.styles.forEach((style, index) => sheets.set(style, texts[index]))
  } else {
    for (const style of source.styles) {
      const file = path.join(STYLES_DIR, `style-${style}.css`)
      if (existsSync(file)) sheets.set(style, await fs.readFile(file, "utf8"))
    }
  }

  const writes = new Map()
  const finalTexts = new Map()
  for (const [name, result] of fitted) {
    const file = path.join(UI_DIR, `${name}.tsx`)
    const text = await format(file, result.text)
    writes.set(file, text)
    finalTexts.set(name, text)
  }
  if (all) {
    for (const [style, text] of sheets) {
      writes.set(path.join(STYLES_DIR, `style-${style}.css`), text)
    }
  }

  // The manifest: the hook classes of each component, and per style the
  // hooks its sheet has no rule for (upstream facts, not mistakes).
  for (const [name, text] of finalTexts) {
    source.components[name] = { hooks: hookClasses(text) }
  }
  const allHooks = new Set()
  for (const name of Object.keys(source.components)) {
    const text =
      finalTexts.get(name) ??
      (await fs.readFile(path.join(UI_DIR, `${name}.tsx`), "utf8"))
    for (const hook of hookClasses(text)) allHooks.add(hook)
  }
  source.unstyled = {}
  for (const [style, css] of sheets) {
    const rules = sheetRules(css)
    const missing = [...allHooks].filter((hook) => !rules.has(hook)).sort()
    if (missing.length) source.unstyled[style] = missing
  }

  const manifest = JSON.parse(
    await fs.readFile(path.join(APP, "package.json"), "utf8")
  )
  const known = new Set(
    Object.keys({
      ...manifest.dependencies,
      ...manifest.devDependencies,
      ...manifest.peerDependencies,
    })
  )
  const missingPackages = new Set()
  for (const text of finalTexts.values()) {
    for (const name of importedPackages(text)) {
      if (!known.has(name)) missingPackages.add(name)
    }
  }

  await fs.mkdir(UI_DIR, { recursive: true })
  await fs.mkdir(STYLES_DIR, { recursive: true })
  for (const [file, text] of writes) await fs.writeFile(file, text)
  await writeSource(source)

  console.log(
    `ui:add: ${finalTexts.size} components${all ? `, ${sheets.size} style sheets` : ""} at ${source.ref}`
  )
  if (missingPackages.size) {
    console.warn(
      `ui:add: not in packages/ui/package.json: ${[...missingPackages].sort().join(", ")}`
    )
  }
}

main().catch((error) => fail(error.message))
