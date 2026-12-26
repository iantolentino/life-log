import { length } from '../dates.js'
import { h } from '../dom.js'
import { doodle } from '../doodle/draw.js'
import { saveRecording } from '../entries.js'
import { pickScene } from '../scene/pick.js'
import { MAX_SECONDS, startRecording } from '../recorder.js'
import { confirmSheet, icon, openSheet, toast } from './kit.js'
import { look } from './theme.js'

let open = false

function whyNoMic(error: unknown) {
  const name = error instanceof DOMException ? error.name : ''
  if (name === 'NotAllowedError') return 'The microphone is blocked. Allow it when your phone asks, or turn it on in your iPhone Settings, then try again.'
  if (name === 'NotFoundError') return 'No microphone was found on this device.'
  return 'The microphone could not start. Close the app fully, open it again, and try once more.'
}

export async function recordSheet(onSaved: () => void) {
  if (open) return
  open = true
  if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
    open = false
    toast('This browser cannot record. You can write your entry instead.')
    return
  }

  const time = h('p', { class: 'timer', role: 'timer' }, '0:00')
  const note = h('p', { class: 'hint', 'aria-live': 'polite' }, 'Keep the app open while you talk.')
  const strips = Array.from({ length: 24 }, () => h('i'))
  const meter = h('div', { class: 'strips', 'aria-hidden': 'true' }, ...strips)
  let shown = 0
  let warned = false

  let recorder: Awaited<ReturnType<typeof startRecording>>
  try {
    recorder = await startRecording({
      onTick: (seconds, level) => {
        time.textContent = length(Math.min(seconds, MAX_SECONDS))
        strips[shown++ % strips.length].style.height = `${8 + level * 88}%`
        if (!warned && seconds > MAX_SECONDS - 30) {
          warned = true
          note.textContent = 'About 30 seconds left. It saves by itself at 5 minutes.'
        }
      },
      onDone: async (recording, cut) => {
        try {
          if (!recording || recording.seconds < 1) {
            toast('That was too short to save. Tap the button and talk for a moment.')
          } else {
            await saveRecording(recording)
            toast(cut ? 'The recording was interrupted. Everything up to then is saved.' : 'Saved on this phone.')
            onSaved()
          }
        } catch (error) {
          console.error('Recording could not be saved', error)
          toast('The recording could not be saved yet. Free some space, then open the app again and it will be recovered.')
        } finally {
          open = false
          sheet.close()
        }
      },
    })
  } catch (error) {
    console.error('Recording could not start', error)
    open = false
    toast(whyNoMic(error))
    return
  }

  const finish = h('button', { class: 'main save', type: 'button' }, icon('stop'), 'Stop and save')
  finish.addEventListener('click', () => {
    finish.disabled = true
    note.textContent = 'Saving…'
    recorder.stop()
  })
  const throwAway = async () => {
    if (!(await confirmSheet('Throw this recording away?', 'It will be gone for good.', 'Throw away', 'Keep talking'))) return
    if (!open) return
    recorder.throwAway()
    open = false
    sheet.close()
  }
  const sheet = openSheet('Listening', () => [h('div', { class: 'listener' }, doodle(pickScene('', new Date()), 'listening', { who: look().character, size: 'm', moving: true, alone: true })), meter, time, note, finish, h('button', { class: 'pill delete', type: 'button', onClick: throwAway }, 'Throw away')], {
    kind: 'recording',
    canClose: () => (void throwAway(), false),
  })
  finish.focus()
}
