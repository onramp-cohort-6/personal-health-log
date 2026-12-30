/** Makes `%`, `_` and `\` plain text in a case-insensitive match. */
export function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, '\\$&');
}
