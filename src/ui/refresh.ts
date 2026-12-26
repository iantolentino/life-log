import { toast } from './kit.js'

const DONE = 'lifelog-refreshed'

/** Throws away the saved copy of the app itself and loads the live one. The diary, keys and login are kept elsewhere and stay. */
export async function refreshApp() {
  // Checked first: without the internet the saved copy is the only one there is.
  const live = await fetch(`/manifest.webmanifest?${Date.now()}`, { cache: 'no-store' }).then((r) => r.ok, () => false)
  if (!live) return toast('You need the internet to get the latest version.')
  if ('serviceWorker' in navigator) await Promise.all((await navigator.serviceWorker.getRegistrations()).map((r) => r.unregister()))
  await Promise.all((await caches.keys()).map((name) => caches.delete(name)))
  sessionStorage.setItem(DONE, '1')
  location.reload()
  // Keeps the button busy until the page is gone.
  await new Promise(() => {})
}

export function sayRefreshed() {
  if (!sessionStorage.getItem(DONE)) return
  sessionStorage.removeItem(DONE)
  toast('You have the latest version.')
}
