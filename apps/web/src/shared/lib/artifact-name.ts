const ARTIFACT_NAME_PREFIX_PATTERN = /^(?:\[[^[\]]*\]\s*)+/

export function artifactDisplayName(name: string | null): string | null {
  if (name === null) {
    return null
  }

  return name.replace(ARTIFACT_NAME_PREFIX_PATTERN, '')
}
