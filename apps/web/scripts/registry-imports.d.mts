interface RegistryItem {
  files: { target: string; content: string }[]
  dependencies?: string[]
  registryDependencies?: string[]
}

export function findDependencyProblems(item: RegistryItem): string[]

export function findUndeclaredPackages(item: RegistryItem): string[]
