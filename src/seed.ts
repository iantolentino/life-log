/** A number from any text, for picking a shake or a tilt. */
export function seedOf(text: string) {
  let a = 2166136261
  for (const c of text) a = Math.imul(a ^ c.charCodeAt(0), 16777619)
  return (a >>> 0) % 997
}
