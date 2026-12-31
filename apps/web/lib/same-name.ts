/** A name as it is saved: no spaces around it, and one between words */
export const oneSpace = (name: string) => name.trim().replace(/\s+/g, ' ');

/** True for the same name typed with other capitals or spaces. */
export function sameName(a: string, b: string): boolean {
  return oneSpace(a).toLowerCase() === oneSpace(b).toLowerCase();
}
