import { processWaiting } from '../ai/process.js'
import { AiError, checkKey } from '../ai/providers.js'
import { BackupError, giveFile, makeBackup, makeText, openBackup } from '../backup.js'
import { dayKey, longDay } from '../dates.js'
import { countEntries, deleteEverything, getSettings, saveSettings } from '../db.js'
import { h } from '../dom.js'
import type { Settings } from '../types.js'
import { actionButton, confirmSheet, openSheet, toast } from './kit.js'
import type { View } from './views.js'

type KeyName = 'groqKey' | 'googleKey' | 'nvidiaKey'

const SERVICES: { name: KeyName; label: string; does: string; link: string; where: string }[] = [
  { name: 'groqKey', label: 'Groq', does: 'Start with this one. It writes down your voice, names the entry and picks the picture.', link: 'https://console.groq.com/keys', where: 'console.groq.com' },
  { name: 'googleKey', label: 'Google Gemini', does: 'A backup that can do the same jobs. On the free plan, Google may use what you send to improve its products.', link: 'https://aistudio.google.com/apikey', where: 'aistudio.google.com' },
  { name: 'nvidiaKey', label: 'NVIDIA', does: 'Names entries and picks pictures. It cannot write down your voice, so pair it with Groq or Google.', link: 'https://build.nvidia.com', where: 'build.nvidia.com' },
]

function keyBlock(service: (typeof SERVICES)[number], settings: Settings) {
  const box = h('div', { class: 'key' })
  const top = () => [h('h3', {}, service.label), h('p', { class: 'hint' }, service.does)]

  const saved = (key: string) => box.replaceChildren(...top(),
    h('div', { class: 'row between' }, h('span', {}, `Key saved, ends in ${key.slice(-4)}`), h('button', {
      class: 'quiet', type: 'button', 'aria-label': `Remove ${service.label} key`,
      onClick: async () => {
        if (!(await confirmSheet(`Remove the ${service.label} key?`, 'Your entries stay. You can add the key again later.', 'Remove key'))) return
        await saveSettings({ [service.name]: '' })
        empty()
        toast('Key removed.')
      },
    }, 'Remove')))

  const empty = () => {
    const input = h('input', { type: 'password', autocomplete: 'off', autocapitalize: 'none', spellcheck: 'false' })
    const error = h('p', { class: 'error', role: 'alert' })
    const store = async (key: string, message: string) => {
      await saveSettings({ [service.name]: key })
      saved(key)
      toast(message)
      void processWaiting(true)
    }
    box.replaceChildren(...top(),
      h('label', { class: 'field' }, h('span', {}, `${service.label} key`), input), error,
      h('div', { class: 'row between' },
        actionButton('Check and save', 'Checking…', async () => {
          const key = input.value.trim()
          error.textContent = key.length < 10 ? 'Paste the whole key first.' : ''
          if (error.textContent) return
          try {
            await checkKey(service.name, key)
          } catch (problem) {
            const why = problem instanceof AiError ? problem.problem : 'failed'
            if (why === 'limit') return store(key, 'Key saved. Its free limit is used up for now.')
            console.warn('Key check failed', problem)
            error.textContent = why === 'bad-key' ? `${service.label} did not accept this key. Copy it again and paste it here.`
              : why === 'offline' ? 'You are offline. Connect to the internet to check the key.' : `${service.label} did not answer. Try again in a minute.`
            return
          }
          await store(key, `Your ${service.label} key works.`)
        }, 'plain'),
        h('a', { href: service.link, target: '_blank', rel: 'noopener noreferrer' }, `Get a free key at ${service.where}`)))
  }
  if (settings[service.name]) saved(settings[service.name])
  else empty()
  return box
}

const megabytes = (bytes: number) => (bytes < 1e6 ? 'less than 1 MB' : `about ${Math.round(bytes / 1e6)} MB`)

export async function settingsView(): Promise<View> {
  const [settings, count, space, safe] = await Promise.all([
    getSettings(), countEntries(), navigator.storage?.estimate?.(), navigator.storage?.persisted?.(),
  ])
  const languages: [Settings['language'], string][] = [['auto', 'Detect it (best for Taglish)'], ['tl', 'Tagalog'], ['en', 'English']]
  const last = h('p', { class: 'hint' }, settings.lastBackupAt ? `Last backup: ${longDay(dayKey(new Date(settings.lastBackupAt)))}` : 'No backup saved yet.')

  const file = h('input', { type: 'file', class: 'hidden', tabindex: -1, 'aria-hidden': 'true' })
  file.addEventListener('change', async () => {
    const chosen = file.files?.[0]
    file.value = ''
    if (!chosen) return
    toast('Opening the backup…')
    try {
      const added = await openBackup(chosen)
      toast(added ? `${added} ${added === 1 ? 'entry' : 'entries'} brought back.` : 'Everything in that backup is already here.')
      void processWaiting(true)
    } catch (error) {
      console.error('Backup could not be opened', error)
      toast(error instanceof BackupError ? error.message : 'The backup could not be opened. Your diary was not changed.')
    }
  })

  const saveCopy = actionButton('Save a backup', 'Getting it ready…', async () => {
    const blob = await makeBackup()
    // iPhones only open the share sheet right after a tap, and a big diary takes time to pack, so ask for one more tap.
    openSheet('Your backup is ready', (sheet) => [
      h('p', {}, `${count} ${count === 1 ? 'entry' : 'entries'}, ${megabytes(blob.size)}. Choose “Save to Files” and keep it somewhere safe, such as iCloud Drive. Anyone with the file can read it.`),
      actionButton('Save the file', 'Saving…', async () => {
        if (!(await giveFile(blob, `kwento-${dayKey()}.kwento`))) return
        await saveSettings({ lastBackupAt: new Date().toISOString() })
        last.textContent = `Last backup: ${longDay(dayKey())}`
        sheet.close()
      }),
    ], { kind: 'small' })
  })

  const wipe = async () => {
    if (!(await confirmSheet('Delete your whole diary?', `${count} ${count === 1 ? 'entry' : 'entries'}, every recording and your keys will be gone from this phone. Only a backup can bring them back.`, 'Delete everything'))) return
    await deleteEverything()
    toast('Everything is deleted from this phone.')
    location.hash = '#/'
  }

  return {
    title: 'Settings', tab: 'settings',
    nodes: [
      h('section', {}, h('h2', { class: 'section' }, 'Free AI keys'),
        h('p', {}, 'One key is enough. If you add more, the next one takes over when the first is busy or used up.'),
        ...SERVICES.map((x) => keyBlock(x, settings))),
      h('section', {}, h('fieldset', {}, h('legend', {}, 'Language you speak'), h('div', { class: 'choices' }, ...languages.map(([value, label]) =>
        h('label', { class: 'choice' }, h('input', { type: 'radio', name: 'language', value, checked: settings.language === value, onChange: () => saveSettings({ language: value }).then(() => toast('Language saved.')) }), h('span', {}, label)))))),
      h('section', {}, h('h2', { class: 'section' }, 'Backup'),
        h('p', {}, 'Your diary lives only on this phone. A backup holds every entry, recording and picture, but not your keys.'), last,
        h('div', { class: 'row' }, saveCopy, h('button', { class: 'plain', type: 'button', onClick: () => file.click() }, 'Open a backup')), file,
        actionButton('Save only the words as a text file', 'Getting it ready…', async () => void (await giveFile(await makeText(), `kwento-${dayKey()}.txt`)), 'quiet')),
      h('section', {}, h('h2', { class: 'section' }, 'Privacy and storage'),
        h('p', {}, 'Entries, recordings and keys stay on this phone. To write down a recording, the app sends it to the service whose key you added. Titles and pictures need only the words. NVIDIA requests pass through this app’s own web address, which does not keep them.'),
        h('p', { class: 'hint' }, `${count} ${count === 1 ? 'entry' : 'entries'}, using ${megabytes(space?.usage ?? 0)}. ${safe ? 'Your phone has agreed to keep this diary when space runs low.' : 'Your phone has not promised to keep this diary when space runs low, so back it up often.'}`),
        h('button', { class: 'danger', type: 'button', onClick: wipe }, 'Delete everything')),
    ],
  }
}
