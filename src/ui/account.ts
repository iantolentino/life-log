import { account, accounts, addAccount, changeAccount, openAccount, storageName } from '../accounts.js'
import { clock, dayKey, longDay } from '../dates.js'
import { countEntries, getSettings, giveSettings } from '../db.js'
import { h } from '../dom.js'
import { sceneFor } from '../doodle/acts.js'
import { doodle } from '../doodle/draw.js'
import { betterEmail, isEmail } from '../email.js'
import { canVouch, changePassword, inWords, OnlineError, onSync, removeOnline, signIn, signOut, sync, syncStatus, type SignIn } from '../sync.js'
import { actionButton, confirmSheet, icon, openSheet, rowLink, toast } from './kit.js'
import { look } from './theme.js'
import { safariHint, type View } from './views.js'

const HOME = { href: '#/settings', label: 'Settings' }
const ONLINE = { href: '#/settings/online', label: 'Online copy' }
const note = (text: string) => h('p', { class: 'under' }, text)

/** Also draws the page again when it is already open. */
const goTo = (href: string) => (location.hash === href ? dispatchEvent(new HashChangeEvent('hashchange')) : (location.hash = href))

const askName = (title: string, start: string, button: string, use: (name: string) => Promise<void>) => {
  const input = h('input', { type: 'text', value: start, maxlength: 40, autocomplete: 'off' })
  const error = h('p', { class: 'error', role: 'alert' })
  openSheet(title, () => [h('label', { class: 'field' }, h('span', {}, 'Name'), input), error], {
    action: (me) => actionButton(button, 'Saving…', async () => {
      const name = input.value.replace(/\s+/g, ' ').trim()
      const used = accounts().some((a) => a.name.toLowerCase() === name.toLowerCase() && a.id !== (start ? account().id : null))
      error.textContent = !name ? 'Type a name first.' : used ? 'That name is already on this phone.' : ''
      if (error.textContent) return input.focus()
      await use(name)
      me.close()
    }, 'pill save'),
  })
  input.focus()
}

export function accountsView(): View {
  const now = account()
  const list = h('div', { class: 'group', role: 'radiogroup', 'aria-label': 'Accounts' }, ...accounts().map((a) =>
    h('label', { class: 'item tick' }, h('input', { type: 'radio', name: 'account', checked: a.id === now.id, 'aria-label': a.name, onChange: () => openAccount(a.id) }), h('span', {}, a.name), icon('check'))))
  const add = () => askName('Add account', '', 'Add', async (name) => {
    const settings = await getSettings()
    const added = addAccount(name)
    // The same phone, so the same AI keys and language work. Entries never carry over.
    await giveSettings(storageName(added.id), { groqKey: settings.groqKey, googleKey: settings.googleKey, nvidiaKey: settings.nvidiaKey, language: settings.language })
    openAccount(added.id)
  })
  const rename = () => askName('Rename account', now.name, 'Save', async (name) => {
    changeAccount({ name })
    list.querySelector('.tick:has(:checked) span')!.textContent = name
    toast('Name changed.')
  })
  return {
    title: 'Accounts', tab: 'settings', back: HOME,
    nodes: [
      list,
      h('div', { class: 'group' }, h('button', { class: 'item', type: 'button', onClick: add }, 'Add account'), h('button', { class: 'item', type: 'button', onClick: rename }, `Rename ${now.name}`)),
      note('Each account has its own email, password, diary, design and backup. Tap a name to open it.'),
      note('Anyone who can unlock this phone can open the accounts that are logged in on it.'),
    ],
  }
}

export async function askSignOut() {
  // The last changes go online first, so signing in on another phone shows everything.
  if (navigator.onLine && (await syncStatus()).waiting) await sync()
  const [{ waiting }, count] = await Promise.all([syncStatus(), countEntries()])
  const sleepy = doodle(sceneFor('sleep', 'calm', { sky: 'night', weather: 'clear', place: 'home', things: [], mood: 'calm' }), 'bye', { who: look().character, alone: true })
  const yes = await confirmSheet('Log out?', [
    `You are logged in as ${account().email}.`,
    count ? `Your ${count === 1 ? 'entry stays' : `${count} entries stay`} safe on this phone, but the diary is locked until you log in again with your password.` : 'You need your password to open the diary again.',
    ...(waiting ? ['Some changes are not copied online yet. They are copied after you log in again.'] : []),
  ], 'Log out', 'Stay logged in', 'delete', sleepy)
  if (!yes) return
  await signOut()
  toast('You are logged out.')
  goTo('#/')
}

export async function onlineView(): Promise<View> {
  const box = h('div', { class: 'stack' })
  const show = async () => {
    const now = await syncStatus()
    const fact = (label: string, value: string) => h('p', { class: 'item' }, h('span', {}, label), h('span', { class: 'value' }, value))
    const when = now.copiedAt ? `${dayKey(new Date(now.copiedAt)) === dayKey() ? 'Today' : longDay(dayKey(new Date(now.copiedAt)))}, ${clock(now.copiedAt)}` : 'Not yet'
    box.replaceChildren(
      h('p', { role: 'status' }, now.long),
      h('div', { class: 'group' }, fact('Logged in as', account().email ?? ''), fact('Last copied', when), fact('Changes waiting', String(now.waiting))),
      actionButton('Copy now', 'Copying…', async () => {
        if (!navigator.onLine) return toast('You are offline. Copying starts again by itself.')
        await sync()
      }))
  }
  await show()
  // The page may still be sliding in when copying ends, so it listens before it is on the screen too.
  const stop = onSync(() => void (box.isConnected || location.hash.endsWith('/online') ? show() : stop()))
  const remove = async () => {
    if (!(await confirmSheet('Delete the online copy?', 'The online account and all its words are erased for good. The diary stays on this phone, but it only opens after you create a new account. That needs the setup code.', 'Delete copy'))) return
    try {
      await removeOnline()
      toast('The online copy is deleted.')
      goTo('#/')
    } catch (error) {
      toast(inWords(error))
    }
  }
  return {
    title: 'Online copy', tab: 'settings', back: HOME,
    nodes: [box, note('Only words, moods and doodles are copied. Recordings stay on this phone. AI keys do too, unless you share one.'),
      h('div', { class: 'group' }, rowLink('Change password', '', '#/settings/password'), h('button', { class: 'item danger', type: 'button', onClick: remove }, 'Delete the online copy'))],
  }
}

const field = (label: string, input: HTMLElement, hint?: string) => h('label', { class: 'field' }, h('span', {}, label), input, hint ? h('small', {}, hint) : null)

let fields = 0
/** A password with one eye: closed while it is hidden, open while it shows. */
function secretField(label: string, input: HTMLInputElement, hint?: string) {
  input.id = `secret-${++fields}`
  const eye = h('button', { class: 'round', type: 'button', 'aria-label': 'Show password', 'aria-pressed': 'false' }, icon('closed'))
  eye.addEventListener('click', () => {
    const show = input.type === 'password'
    input.type = show ? 'text' : 'password'
    eye.setAttribute('aria-pressed', String(show))
    eye.replaceChildren(icon(show ? 'eye' : 'closed'))
    input.focus()
  })
  if (hint) input.setAttribute('aria-describedby', `${input.id}-hint`)
  return h('div', { class: 'field' }, h('label', { for: input.id }, label), h('div', { class: 'inside' }, input, eye), hint ? h('small', { id: `${input.id}-hint` }, hint) : null)
}

/** An email that says so when it is not finished, and spots the usual slips. */
function emailField(input: HTMLInputElement) {
  input.id = `email-${++fields}`
  const says = h('small', { role: 'status' })
  const tick = h('span', { class: 'ok', hidden: true }, icon('check'))
  let shown = ''
  const check = (finished: boolean) => {
    const email = input.value.trim()
    const better = betterEmail(email)
    // Drawn again only when it changes. A button replaced under a finger would miss the tap.
    if (better && shown === better) return
    shown = better ?? ''
    tick.hidden = !isEmail(email) || better !== null
    says.replaceChildren(...(better ? ['Did you mean ', h('button', { class: 'link', type: 'button', onClick: () => ((input.value = better), check(true)) }, better), '?']
      : finished && email && !isEmail(email) ? ['This email is not complete. It should look like name@gmail.com.'] : []))
  }
  input.addEventListener('input', () => check(false))
  input.addEventListener('blur', () => check(true))
  check(false)
  return h('div', { class: 'field' }, h('label', { for: input.id }, 'Email'), h('div', { class: 'inside' }, input, tick), says)
}

const MIN = 10
const TOO_SHORT = `Use at least ${MIN} characters. A short sentence works well.`

const FORMS = {
  create: { title: 'Register', button: 'Register', busy: 'Registering…' },
  signin: { title: 'Log in', button: 'Log in', busy: 'Logging in…' },
  reset: { title: 'New password', button: 'Save new password', busy: 'Saving…' },
}

/** The first page for anyone who is not signed in, and the only way in. `door` is false for a signed-in user who forgot the password. */
export async function signInView(kind: SignIn['do'], door = true): Promise<View> {
  const count = await countEntries()
  const words = FORMS[kind]
  let needsCode = kind === 'reset' || (kind === 'create' && !canVouch())
  const email = h('input', { type: 'email', value: account().email ?? '', maxlength: 254, autocomplete: 'username', autocapitalize: 'none', name: 'email' })
  const password = h('input', { type: 'password', maxlength: 200, autocomplete: kind === 'signin' ? 'current-password' : 'new-password', name: 'password' })
  const code = h('input', { type: 'text', maxlength: 60, autocomplete: 'one-time-code', autocapitalize: 'characters', spellcheck: 'false' })
  const error = h('p', { class: 'error', role: 'alert' })
  const codeField = field('Setup code', code, 'It is in the file setup-code.txt on your computer. It keeps strangers from making accounts.')
  codeField.hidden = !needsCode
  const submit = actionButton(words.button, words.busy, async () => {
    const wanted = email.value.trim().toLowerCase()
    error.textContent = !wanted ? 'Type your email.' : !isEmail(wanted) ? 'Check your email. It should look like name@gmail.com.' : !password.value ? 'Type your password.' : kind !== 'signin' && password.value.length < MIN ? TOO_SHORT : needsCode && !code.value.trim() ? 'Type the setup code.' : ''
    if (error.textContent) return
    // Two people's diaries must never be mixed, so another email gets a diary of its own on this phone.
    const mine = account().email
    let apart = mine ? mine !== wanted : accounts().some((a) => a.email === wanted)
    if (!mine && !apart && count && kind !== 'create') {
      apart = !(await confirmSheet(`Add this diary to ${wanted}?`, `The ${count === 1 ? 'entry' : `${count} entries`} on this phone can join the diary of ${wanted}, or stay in a diary of their own.`, 'Join them', 'Keep apart', 'save'))
    }
    try {
      await signIn({ do: kind, email: wanted, password: password.value, ...(needsCode && { code: code.value }) }, apart)
      if (apart) return
      toast('You are logged in.')
      goTo('#/')
    } catch (problem) {
      error.textContent = inWords(problem)
      // The other account on this phone could not vouch after all, so ask for the code.
      if (problem instanceof OnlineError && problem.message === 'wrong-code' && !needsCode) {
        needsCode = true
        codeField.hidden = false
        error.textContent = 'Type the setup code to create this account.'
      }
    }
  })
  submit.setAttribute('type', 'submit')
  const form = h('form', { class: 'stack', novalidate: '' }, emailField(email),
    secretField(kind === 'signin' ? 'Password' : 'New password', password, kind === 'signin' ? undefined : TOO_SHORT),
    codeField, error, submit)
  form.addEventListener('submit', (event) => event.preventDefault())
  const others = door ? accounts().filter((a) => a.online && a.id !== account().id) : []
  return {
    title: words.title, tab: 'settings', door, back: !door ? ONLINE : kind === 'signin' ? undefined : { href: '#/', label: 'Log in' },
    nodes: [
      door && kind === 'signin' && safariHint(),
      form,
      kind === 'signin' && h('div', { class: 'heading' }, h('a', { class: 'pill register button', href: '#/settings/create' }, 'Register'), h('a', { class: 'quiet button', href: '#/settings/reset' }, 'Forgot password')),
      ...others.map((a) => h('button', { class: 'plain', type: 'button', onClick: () => openAccount(a.id) }, `Open ${a.name}`)),
    ],
  }
}

export function passwordView(): View {
  const old = h('input', { type: 'password', maxlength: 200, autocomplete: 'current-password' })
  const fresh = h('input', { type: 'password', maxlength: 200, autocomplete: 'new-password' })
  const error = h('p', { class: 'error', role: 'alert' })
  const save = actionButton('Change password', 'Saving…', async () => {
    error.textContent = !old.value ? 'Type your current password.' : fresh.value.length < MIN ? TOO_SHORT : ''
    if (error.textContent) return
    try {
      await changePassword(old.value, fresh.value)
      toast('Password changed. Other phones are logged out.')
      goTo(ONLINE.href)
    } catch (problem) {
      error.textContent = inWords(problem)
    }
  })
  save.setAttribute('type', 'submit')
  const form = h('form', { class: 'stack' }, h('input', { type: 'email', class: 'hidden', autocomplete: 'username', value: account().email ?? '' }), secretField('Current password', old), secretField('New password', fresh, TOO_SHORT), error, save)
  form.addEventListener('submit', (event) => event.preventDefault())
  return { title: 'Change password', tab: 'settings', back: ONLINE, nodes: [form, h('div', { class: 'center' }, h('a', { class: 'quiet button', href: '#/settings/reset' }, 'Forgot password'))] }
}
