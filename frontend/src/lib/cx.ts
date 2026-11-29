/** Une nombres de clases CSS ignorando los valores vacíos o falsos. */
export function cx(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(' ')
}
