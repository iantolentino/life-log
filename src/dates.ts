const pad = (n: number) => String(n).padStart(2, '0')

/** The day in the phone's own time zone, as YYYY-MM-DD. */
export const dayKey = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`

export function fromKey(key: string) {
  const [y, m, d] = key.split('-').map(Number)
  return new Date(y, m - 1, d ?? 1)
}

export function isDayKey(value: unknown): value is string {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && dayKey(fromKey(value)) === value
}

export const longDay = (key: string) =>
  fromKey(key).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })

export const shortDay = (key: string) =>
  fromKey(key).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })

export const monthName = (key: string) =>
  fromKey(`${key.slice(0, 7)}-01`).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })

export const clock = (iso: string) =>
  new Date(iso).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })

export const length = (seconds: number) => `${Math.floor(seconds / 60)}:${pad(Math.floor(seconds % 60))}`

export function addDays(key: string, by: number) {
  const d = fromKey(key)
  return dayKey(new Date(d.getFullYear(), d.getMonth(), d.getDate() + by))
}

/** The seven days, Monday to Sunday, of the week this day is in. */
export function weekOf(key: string) {
  const monday = addDays(key, -((fromKey(key).getDay() + 6) % 7))
  return Array.from({ length: 7 }, (_, i) => addDays(monday, i))
}

export function moveMonth(month: string, by: number) {
  const [y, m] = month.split('-').map(Number)
  return dayKey(new Date(y, m - 1 + by, 1)).slice(0, 7)
}
