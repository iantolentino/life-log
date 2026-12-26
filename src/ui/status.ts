import { processEntry, working } from '../ai/process.js'
import { patchEntry } from '../db.js'
import { h } from '../dom.js'
import type { Entry, Problem } from '../types.js'

const WORDS: Record<Problem, string> = {
  'no-key': 'Your recording is saved. Add a free key in Settings to turn it into words.',
  'bad-key': 'Your recording is saved, but the key was not accepted. Check it in Settings.',
  limit: 'Saved. The free limit is used up for now, so this will try again later.',
  offline: 'Saved on this phone. It will finish when you are online.',
  failed: 'Your recording is saved, but it could not be written down.',
  'too-long': 'Your recording is saved, but it is too long for a shared key. Add your own free key in Settings to turn it into words.',
  silent: 'Saved, but no words were heard in this recording.',
}

export function statusLine(entry: Entry): Node | null {
  if (working.has(entry.id) && !entry.problem) return h('p', { class: 'status busy' }, entry.todo === 'text' ? 'Writing down what you said…' : 'Choosing a title and doodle…')
  if (working.has(entry.id)) return h('p', { class: 'status busy' }, 'Trying again…')
  if (!entry.problem) return null
  const keyProblem = entry.problem === 'no-key' || entry.problem === 'bad-key' || entry.problem === 'too-long'
  const retry = async () => {
    if (entry.problem === 'silent') await patchEntry(entry.id, () => ({ todo: 'text', problem: null }))
    await processEntry(entry.id)
  }
  return h('p', { class: 'status' }, WORDS[entry.problem], ' ',
    keyProblem ? h('a', { href: '#/settings/keys' }, 'Open Settings') : h('button', { class: 'link', type: 'button', onClick: retry }, 'Try again'))
}
