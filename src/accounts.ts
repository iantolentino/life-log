// The accounts on this phone. Each has its own diary, kept in its own storage, so they can never mix.
export type Account = { id: string; name: string; /** Its id in the online database, once signed in. */ online?: string; /** The email last used to sign in, kept so signing in again is quick. */ email?: string }

const KEY = 'kwento-accounts'
const FIRST: Account = { id: '', name: 'My diary' }

type Saved = { current: string; list: Account[] }
function read(): Saved {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? '') as Saved
    if (Array.isArray(saved.list) && saved.list.some((a) => a.id === saved.current)) return saved
  } catch {
    // Nothing saved yet.
  }
  return { current: '', list: [FIRST] }
}
const write = (saved: Saved) => localStorage.setItem(KEY, JSON.stringify(saved))

// Read once. Switching reloads the page, so nothing still running can write into the other diary.
const opened = typeof localStorage === 'undefined' ? '' : read().current

export const accounts = () => read().list
export const account = () => read().list.find((a) => a.id === opened) ?? FIRST
/** The first diary keeps the name it had before there were accounts, so old entries stay where they are. */
export const storageName = (id = opened) => (id ? `kwento-${id}` : 'kwento')

export function changeAccount(change: Partial<Omit<Account, 'id'>>, id = opened) {
  const saved = read()
  write({ ...saved, list: saved.list.map((a) => (a.id === id ? { ...a, ...change } : a)) })
}
export function addAccount(name: string): Account {
  const saved = read()
  const added = { id: crypto.randomUUID(), name }
  write({ ...saved, list: [...saved.list, added] })
  return added
}
export function openAccount(id: string) {
  write({ ...read(), current: id })
  location.hash = '#/'
  location.reload()
}
/** Takes the open account off the list. The first one always stays, with a fresh name. */
export function forgetAccount() {
  const saved = read()
  write({ current: '', list: opened ? saved.list.filter((a) => a.id !== opened) : saved.list.map((a) => (a.id === '' ? FIRST : a)) })
}
