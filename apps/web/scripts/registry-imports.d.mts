export function findDependencyProblems(item: {
  files: { target: string; content: string }[]
  dependencies?: string[]
  registryDependencies?: string[]
}): string[]
