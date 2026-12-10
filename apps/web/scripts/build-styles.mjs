// Compiles each shadcn style sheet of packages/ui (style-<name>.css, rules
// scoped `.style-<name> .cn-*`) into public/styles/style-<name>.css, which the
// docs site links when a visitor picks that style. Offline; runs before dev
// and build. Vega, the default, is also bundled into globals.css; its file here serves the
// home page's style frames like any other.
import { Buffer } from "node:buffer"
import { mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import { compile, optimize } from "@tailwindcss/node"

import { declaredVars, undefinedVars } from "./css-vars.mjs"

const WEB = join(dirname(fileURLToPath(import.meta.url)), "..")
const ROOT = join(WEB, "../..")
const STYLES = join(ROOT, "packages/ui/src/styles")
const GLOBALS = join(STYLES, "globals.css")
const OUT = join(WEB, "public/styles")

const names = readdirSync(STYLES)
  .map((file) => /^style-([a-z]+)\.css$/.exec(file)?.[1])
  .filter(Boolean)
  .sort()

const css = (path) => JSON.stringify(path.replaceAll("\\", "/"))

// Bare var() reads a sheet may leave undeclared: `--tw` only appears in
// Tailwind's `@supports` probes, and `--available-height` is set at runtime
// on popups (Maia reads it too).
const RUNTIME_VARS = ["--tw", "--available-height"]

// What the page always declares: globals.css with no utilities, a subset of
// the site's own CSS. A linked sheet compiles with `@reference`, which emits
// no theme variables, so a variable it reads must be declared there (or by
// the sheet itself), else its declaration silently resets.
const page = await compile(`@import ${css(GLOBALS)};\n`, {
  base: ROOT,
  onDependency() {},
})
const pageVars = declaredVars(optimize(page.build([])).code)
const missing = []

rmSync(OUT, { recursive: true, force: true })
mkdirSync(OUT, { recursive: true })
for (const name of names) {
  // The layer order repeats globals.css's, so a linked sheet cannot move
  // `base` ahead of `theme`. `@reference` brings the theme, variants and
  // utilities of globals.css without emitting any of them.
  const entry =
    "@layer theme, base, components, utilities;\n" +
    `@reference ${css(GLOBALS)};\n` +
    `@import ${css(join(STYLES, `style-${name}.css`))} layer(base);\n`
  let code
  try {
    const compiler = await compile(entry, { base: ROOT, onDependency() {} })
    code = optimize(compiler.build([]), { minify: true }).code
  } catch (error) {
    console.error(`build-styles: style-${name}.css failed to compile`)
    throw error
  }
  const unset = undefinedVars(code, pageVars, RUNTIME_VARS)
  if (unset.length) missing.push(`style-${name}.css: ${unset.join(", ")}`)
  writeFileSync(join(OUT, `style-${name}.css`), code)
  console.log(
    `build-styles: public/styles/style-${name}.css ${Buffer.byteLength(code)} B`
  )
}

if (missing.length) {
  throw new Error(
    "build-styles: sheets read variables that no stylesheet declares " +
      "(declare them in globals.css, e.g. in its `@theme inline static` " +
      "block):\n  " +
      missing.join("\n  ")
  )
}
