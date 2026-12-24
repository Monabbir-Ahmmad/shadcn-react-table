// Compares what a registry item declares with what its files import, for
// verify-registry.mjs. The repo's own node_modules hold packages that a
// consumer's app does not, so typechecking the files here cannot tell.
import { Project } from "ts-morph"

// Every React app has these.
const PROVIDED_BY_CONSUMER = new Set(["react", "react-dom"])

/** The npm packages and shadcn primitives the files import, in any form. */
function collectImports(files) {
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
      // Relative files, and `@/lib/utils`, which every shadcn app has.
      if (/^(\.|@\/)/.test(spec)) continue
      const name = /^(@[^/]+\/)?[^/]+/.exec(spec)[0]
      if (!PROVIDED_BY_CONSUMER.has(name)) packages.add(name)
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
    ...compare(
      "npm package",
      packages,
      new Set(
        (item.dependencies ?? []).map((dep) => dep.replace(/(?<=.)@.*/, ""))
      )
    ),
    ...compare(
      "shadcn primitive",
      primitives,
      new Set(item.registryDependencies ?? [])
    ),
  ]
}
