import { addDraft, clearDrafts, getDrafts } from './db.js'

export const MAX_SECONDS = 300
const BARS = 60
const LOCK = 'kwento-recording'

export type Recording = { type: string; data: ArrayBuffer; seconds: number; levels: number[]; startedAt: Date }

export type RecorderEvents = {
  onTick: (seconds: number, level: number) => void
  /** Called once with everything recorded, whatever ended it. `cut` means the phone ended it, not the user. */
  onDone: (recording: Recording | null, cut: boolean) => void
}

const pickType = () =>
  ['audio/mp4', 'audio/webm;codecs=opus', 'audio/webm'].find((t) => MediaRecorder.isTypeSupported(t)) ?? ''

async function join(pieces: ArrayBuffer[], type: string) {
  return new Blob(pieces, { type }).arrayBuffer()
}

export const squeeze = (levels: number[]) => {
  if (levels.length <= BARS) return levels
  return Array.from({ length: BARS }, (_, i) => {
    const part = levels.slice(Math.floor((i * levels.length) / BARS), Math.floor(((i + 1) * levels.length) / BARS))
    return Math.max(...part)
  })
}

export async function startRecording(events: RecorderEvents) {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } })
  const type = pickType()
  // 64 kbps keeps five minutes of speech at about 2.4 MB.
  const recorder = new MediaRecorder(stream, { ...(type && { mimeType: type }), audioBitsPerSecond: 64_000 })
  const realType = recorder.mimeType || type
  const startedAt = new Date()
  const began = performance.now()
  const pieces: ArrayBuffer[] = []
  const levels: number[] = []
  let saving: Promise<void> = Promise.resolve()
  let cut = false
  let thrownAway = false
  let endedAt = 0
  let release = () => {}

  const sound = new AudioContext()
  const meter = sound.createAnalyser()
  meter.fftSize = 512
  sound.createMediaStreamSource(stream).connect(meter)
  const samples = new Float32Array(meter.fftSize)

  const seconds = () => ((endedAt || performance.now()) - began) / 1000

  let wakeLock: WakeLockSentinel | undefined
  // Not every phone allows this. Recording still works without it, the screen may just dim.
  navigator.wakeLock?.request('screen').then((lock) => (endedAt ? void lock.release() : (wakeLock = lock)), () => undefined)

  const timer = setInterval(() => {
    meter.getFloatTimeDomainData(samples)
    const level = Math.min(1, Math.sqrt(samples.reduce((sum, v) => sum + v * v, 0) / samples.length) * 5)
    levels.push(Math.round(level * 100) / 100)
    events.onTick(seconds(), level)
    if (seconds() >= MAX_SECONDS) stop()
  }, 150)

  const stop = () => {
    if (recorder.state === 'inactive') return
    endedAt = performance.now()
    recorder.stop()
  }
  const interrupted = () => {
    if (recorder.state !== 'inactive') cut = true
    stop()
  }
  // iPhones take the microphone away when the app is hidden or a call comes in. End neatly and keep what we have.
  const hidden = () => document.visibilityState === 'hidden' && interrupted()
  document.addEventListener('visibilitychange', hidden)
  for (const track of stream.getAudioTracks()) {
    track.addEventListener('ended', interrupted)
    track.addEventListener('mute', interrupted)
  }

  recorder.addEventListener('dataavailable', (event) => {
    if (!event.data.size) return
    const at = seconds()
    saving = saving.then(async () => {
      const data = await event.data.arrayBuffer()
      pieces.push(data)
      if (thrownAway) return
      try {
        await addDraft({ startedAt: startedAt.toISOString(), type: realType, seconds: at, data })
      } catch (error) {
        // The recording is still in memory and gets saved whole at the end.
        console.error('Safety copy failed', error)
      }
    })
  })

  recorder.addEventListener('stop', async () => {
    clearInterval(timer)
    document.removeEventListener('visibilitychange', hidden)
    stream.getTracks().forEach((track) => track.stop())
    void sound.close()
    void wakeLock?.release()
    await saving
    if (thrownAway) {
      await clearDrafts()
      release()
      return
    }
    const data = await join(pieces, realType)
    events.onDone(data.byteLength ? { type: realType, data, seconds: seconds(), levels: squeeze(levels), startedAt } : null, cut)
    release()
  })

  await clearDrafts()
  // Held while recording, so another open tab doesn't mistake these pieces for a crashed recording.
  void navigator.locks?.request(LOCK, () => new Promise<void>((done) => (release = done)))
  recorder.start(2000)

  return {
    stop,
    throwAway: () => {
      thrownAway = true
      stop()
    },
  }
}

/** Puts together a recording that was cut off by a crash or a closed app. */
export async function unfinishedRecording(): Promise<Recording | null> {
  const held = (await navigator.locks?.query())?.held ?? []
  if (held.some((l) => l.name === LOCK)) return null
  const drafts = await getDrafts()
  if (!drafts.length) return null
  const startedAt = drafts[0].startedAt
  const mine = drafts.filter((d) => d.startedAt === startedAt)
  return {
    type: mine[0].type,
    data: await join(mine.map((d) => d.data), mine[0].type),
    seconds: mine.at(-1)!.seconds,
    levels: [],
    startedAt: new Date(startedAt),
  }
}
