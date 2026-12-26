import { account, accounts, addAccount, changeAccount, openAccount, storageName } from '../accounts.js'
import { clock, dayKey, longDay } from '../dates.js'
import { countEntries, getSettings, giveSettings } from '../db.js'
import { h } from '../dom.js'
import { canVouch, changePassword, inWords, OnlineError, onSync, removeOnline, signIn, signOut, sync, syncStatus, type SignIn } from '../sync.js'
import { actionButton, confirmSheet, icon, openSheet, rowLink, toast } from './kit.js'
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
    }, 'text strong'),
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
      note('Anyone who can unlock this phone can open the accounts that are signed in on it.'),
    ],
  }
}

export async function onlineView(): Promise<View> {
  const box = h('div', { class: 'stack' })
  const show = async () => {
    const now = await syncStatus()
    const fact = (label: string, value: string) => h('p', { class: 'item' }, h('span', {}, label), h('span', { class: 'value' }, value))
    const when = now.copiedAt ? `${dayKey(new Date(now.copiedAt)) === dayKey() ? 'Today' : longDay(dayKey(new Date(now.copiedAt)))}, ${clock(now.copiedAt)}` : 'Not yet'
    box.replaceChildren(
      h('p', { role: 'status' }, now.long),
      h('div', { class: 'group' }, fact('Signed in as', account().email ?? ''), fact('Last copied', when), fact('Changes waiting', String(now.waiting))),
      actionButton('Copy now', 'Copying…', async () => {
        if (!navigator.onLine) return toast('You are offline. Copying starts again by itself.')
        await sync()
      }))
  }
  await show()
  const stop = onSync(() => (box.isConnected || !location.hash.endsWith('/online') ? void (box.isConnected ? show() : stop()) : undefined))
  const leave = async () => {
    const waiting = (await syncStatus()).waiting
    if (!(await confirmSheet('Sign out?', `You need the internet, your email and your password to open the diary again.${waiting ? ' Some changes are not copied yet. They stay on this phone.' : ''}`, 'Sign out', 'Stay'))) return
    await signOut()
    toast('Signed out.')
    goTo('#/')
  }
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
    nodes: [box, note('Only words, moods and doodles are copied. Recordings and AI keys stay on this phone.'),
      h('div', { class: 'group' }, rowLink('Change password', '', '#/settings/password'), h('button', { class: 'item', type: 'button', onClick: leave }, 'Sign out'), h('button', { class: 'item danger', type: 'button', onClick: remove }, 'Delete the online copy'))],
  }
}

const field = (label: string, input: HTMLElement, hint?: string) => h('label', { class: 'field' }, h('span', {}, label), input, hint ? h('small', {}, hint) : null)
const MIN = 10
const TOO_SHORT = `Use at least ${MIN} characters. A short sentence works well.`

const FORMS = {
  create: { title: 'Create an account', button: 'Create account', busy: 'Creating…' },
  signin: { title: 'Sign in', button: 'Sign in', busy: 'Signing in…' },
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
    error.textContent = !wanted ? 'Type your email.' : !password.value ? 'Type your password.' : kind !== 'signin' && password.value.length < MIN ? TOO_SHORT : needsCode && !code.value.trim() ? 'Type the setup code.' : ''
    if (error.textContent) return
    // Two people's diaries must never be mixed, so another email gets a diary of its own on this phone.
    const mine = account().email
    let apart = mine ? mine !== wanted : accounts().some((a) => a.email === wanted)
    if (!mine && !apart && count && kind !== 'create') {
      apart = !(await confirmSheet(`Add this diary to ${wanted}?`, `The ${count === 1 ? 'entry' : `${count} entries`} on this phone can join the diary of ${wanted}, or stay in a diary of their own.`, 'Join them', 'Keep apart'))
    }
    try {
      await signIn({ do: kind, email: wanted, password: password.value, ...(needsCode && { code: code.value }) }, apart)
      if (apart) return
      toast('You are signed in.')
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
  const form = h('form', { class: 'stack' }, field('Email', email),
    field(kind === 'signin' ? 'Password' : 'New password', password, kind === 'signin' ? undefined : TOO_SHORT),
    codeField, error, submit)
  form.addEventListener('submit', (event) => event.preventDefault())
  const others = door ? accounts().filter((a) => a.online && a.id !== account().id) : []
  const link = (label: string, href: string) => h('a', { class: 'quiet button', href }, label)
  return {
    title: words.title, tab: 'settings', door, back: !door ? ONLINE : kind === 'signin' ? undefined : { href: '#/', label: 'Sign in' },
    nodes: [
      door && kind === 'signin' && safariHint(),
      door && kind === 'signin' && h('p', {}, count ? `Your ${count === 1 ? 'entry is' : `${count} entries are`} safe on this phone. Sign in to open your diary.` : 'Lifelog is a private voice diary. Sign in to open yours.'),
      form,
      kind === 'signin' && h('div', { class: 'center' }, link('Create an account', '#/settings/create'), link('I forgot my password', '#/settings/reset')),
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
      toast('Password changed. Other phones are signed out.')
      goTo(ONLINE.href)
    } catch (problem) {
      error.textContent = inWords(problem)
    }
  })
  save.setAttribute('type', 'submit')
  const form = h('form', { class: 'stack' }, h('input', { type: 'email', class: 'hidden', autocomplete: 'username', value: account().email ?? '' }), field('Current password', old), field('New password', fresh, TOO_SHORT), error, save)
  form.addEventListener('submit', (event) => event.preventDefault())
  return { title: 'Change password', tab: 'settings', back: ONLINE, nodes: [form, h('div', { class: 'center' }, h('a', { class: 'quiet button', href: '#/settings/reset' }, 'I forgot my password'))] }
}
