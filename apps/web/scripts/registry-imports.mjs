// Compares what a registry item declares with what its files import. The
// repo's own node_modules hold packages that a consumer's app does not, so
// typechecking the files here cannot tell.
//
// verify-registry.mjs gets every problem, from a parse of the files.
// build-registry.mjs gets the packages that are imported and not declared,
// from a scan that needs Node alone: CI also runs it before anything is
// installed, so ts-morph is loaded only where the parse runs.
import { createRequire } from "node:module"

// Every React app has these.
const PROVIDED_BY_CONSUMER = new Set(["react", "react-dom"])

/** The npm package an import is of, or null when the item need not declare
 *  it. */
function packageOf(spec) {
  // Relative files, and `@/lib/utils`, which every shadcn app has.
  if (/^(\.|@\/)/.test(spec)) return null
  const name = /^(@[^/]+\/)?[^/]+/.exec(spec)[0]
  return PROVIDED_BY_CONSUMER.has(name) ? null : name
}

/** The npm packages an item declares, by their names without the ranges. */
const declaredPackages = (item) =>
  new Set((item.dependencies ?? []).map((dep) => dep.replace(/(?<=.)@.*/, "")))

/** The npm packages and shadcn primitives the files import, in any form. */
function collectImports(files) {
  const { Project } = createRequire(import.meta.url)("ts-morph")
  const project = new Project({
    useInMemoryFileSystem: true,
    skipLoadingLibFiles: true,
  })
  const packages = new Set()
  const primitives = new Set()
  const sources = files.map((file) =>
    project.createSourceFile(file.target, file.content)
  )
  for (const source of sources) {
    for (const literal of source.getImportStringLiterals()) {
      const spec = literal.getLiteralValue()
      const primitive = /^@\/components\/ui\/([\w-]+)$/.exec(spec)
      if (primitive) primitives.add(primitive[1])
      const name = packageOf(spec)
      if (name) packages.add(name)
    }
  }
  return { packages, primitives }
}

/** What an item imports without declaring it, and declares without importing
 *  it, one message for each. */
export function findDependencyProblems(item) {
  const { packages, primitives } = collectImports(item.files)
  const compare = (kind, imported, declared) => [
    ...[...imported]
      .filter((name) => !declared.has(name))
      .map((name) => `${kind} ${name} is imported but not declared`),
    ...[...declared]
      .filter((name) => !imported.has(name))
      .map((name) => `${kind} ${name} is declared but not imported`),
  ]
  return [
    ...compare("npm package", packages, declaredPackages(item)),
    ...compare(
      "shadcn primitive",
      primitives,
      new Set(item.registryDependencies ?? [])
    ),
  ]
}

// An import or a re-export that starts a line: what it names (which may hold
// comments) up to `from`, or nothing for a side-effect import, then the
// module. One that starts a line inside a block comment or a template string
// is counted too, and fails the build with the name of its package when that
// is not declared. A comment can end in one place only, the end of its line
// or its first `*/`: with more places to try, a block that holds a few
// comments and imports nothing takes hours.
const STATIC_IMPORT =
  /^[ \t]*(?:import|export)\b(?:(?:[\w$\s{},*]|\/\/.*$|\/\*(?:[^*]|\*(?!\/))*\*\/)*?\bfrom)?\s*["']([^"']+)["']/gm

/**
 * The npm packages that the files import with `import … from`, `export … from`
 * or `import "…"` and that the item does not declare, sorted. An item with one
 * installs and then fails to resolve it, so build-registry.mjs writes none.
 * Found without a parser: what only a parse can tell (`import()`,
 * `import("…")` types, `import x = require()`, an import that does not start
 * its line) is left to `findDependencyProblems`.
 */
export function findUndeclaredPackages(item) {
  const declared = declaredPackages(item)
  const undeclared = new Set()
  for (const { content } of item.files) {
    for (const [, spec] of content.matchAll(STATIC_IMPORT)) {
      const name = packageOf(spec)
      if (name && !declared.has(name)) undeclared.add(name)
    }
  }
  return [...undeclared].sort()
}
