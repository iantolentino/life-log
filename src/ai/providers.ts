import { account } from '../accounts.js'
import type { Audio, KeyName, Problem, Settings, Word } from '../types.js'
import { DRAW_SCHEMA, DRAW_SYSTEM, GOOGLE, GROQ, SCHEMA, SYSTEM } from './prompt.js'

export class AiError extends Error {
  constructor(readonly problem: Problem, detail: string) {
    super(detail)
  }
}

export type Heard = { text: string; words: Word[]; seconds: number | null }

/** Given instead of a key: the server then uses the one another account shares. */
export const SHARED = 'shared'
/** Vercel takes requests up to 4.5 MB. */
const MAX_SHARED = 4_300_000

const GOOGLE_MODEL = 'gemini-3.6-flash'

async function call(url: string, init: RequestInit, seconds: number): Promise<unknown> {
  let response: Response
  try {
    response = await fetch(url, { ...init, signal: AbortSignal.timeout(seconds * 1000), referrerPolicy: 'no-referrer' })
  } catch (error) {
    throw new AiError(navigator.onLine ? 'failed' : 'offline', String(error))
  }
  if (response.ok) return response.json()
  const body = (await response.text()).slice(0, 500)
  if (url === '/api/ai') {
    if (response.status === 404 || body.includes('signed-out')) throw new AiError('no-key', body)
    if (response.status === 413) throw new AiError('too-long', body)
  }
  // Google answers 400, not 401, for a wrong key.
  if (response.status === 401 || response.status === 403 || body.includes('API_KEY_INVALID')) throw new AiError('bad-key', body)
  if (response.status === 429) throw new AiError('limit', body)
  throw new AiError('failed', `${response.status} ${body}`)
}

/** Straight to the service with a key of one's own, or through the server with the shared one. */
function send(key: string, job: string, url: string, auth: Record<string, string>, body: FormData | object, seconds: number) {
  const form = body instanceof FormData
  const sent = form ? body : JSON.stringify(body)
  const type: Record<string, string> = form ? {} : { 'Content-Type': 'application/json' }
  if (key !== SHARED) return call(url, { method: 'POST', headers: { ...type, ...auth }, body: sent }, seconds)
  const size = typeof sent === 'string' ? sent.length : (sent.get('file') as Blob).size
  if (size > MAX_SHARED) throw new AiError('too-long', 'Too long for the shared key')
  return call('/api/ai', { method: 'POST', headers: { ...type, 'x-job': job, 'x-account': account().online ?? '' }, body: sent }, seconds)
}

const audioFile = (audio: Audio) => {
  const mp4 = audio.type.includes('mp4')
  return { blob: new Blob([audio.data], { type: audio.type }), name: mp4 ? 'entry.m4a' : 'entry.webm', mime: mp4 ? 'audio/m4a' : 'audio/webm' }
}

async function toBase64(blob: Blob): Promise<string> {
  const reader = new FileReader()
  await new Promise((ok, no) => {
    reader.onload = ok
    reader.onerror = () => no(reader.error)
    reader.readAsDataURL(blob)
  })
  return String(reader.result).split(',')[1]
}

export async function hearWithGroq(key: string, audio: Audio, language: Settings['language']): Promise<Heard> {
  const file = audioFile(audio)
  const form = new FormData()
  form.append('file', file.blob, file.name)
  form.append('model', 'whisper-large-v3')
  form.append('response_format', 'verbose_json')
  form.append('timestamp_granularities[]', 'word')
  form.append('timestamp_granularities[]', 'segment')
  if (language !== 'auto') form.append('language', language)
  const answer = (await send(key, 'groq-hear', `${GROQ}/audio/transcriptions`, { Authorization: `Bearer ${key}` }, form, 120)) as {
    text?: string; duration?: number; words?: { word: string; start: number; end: number }[]
  }
  return {
    text: (answer.text ?? '').trim(),
    words: (answer.words ?? []).map((w) => ({ w: String(w.word).trim(), s: Number(w.start), e: Number(w.end) })),
    seconds: typeof answer.duration === 'number' ? answer.duration : null,
  }
}

type GoogleAnswer = { steps?: { type?: string; content?: { type?: string; text?: string }[] }[] }

async function askGoogle(key: string, body: object, seconds: number) {
  const answer = (await send(key, 'google', `${GOOGLE}/interactions`, { 'x-goog-api-key': key },
    // store: false asks Google not to keep the diary text for later retrieval.
    { model: GOOGLE_MODEL, store: false, ...body }, seconds)) as GoogleAnswer
  const text = (answer.steps ?? []).filter((x) => x.type === 'model_output').flatMap((x) => x.content ?? []).map((c) => c.text ?? '').join('')
  if (!text) throw new AiError('failed', 'Google sent an empty answer')
  return text
}

export async function hearWithGoogle(key: string, audio: Audio, language: Settings['language']): Promise<Heard> {
  const file = audioFile(audio)
  const spoken = { auto: 'The speaker may mix languages, such as Tagalog and English.', tl: 'The speaker uses Tagalog.', en: 'The speaker uses English.' }[language]
  const answer = await askGoogle(key, {
    input: [
      { type: 'text', text: `Write down exactly what is said in this recording, in the language spoken. Do not translate, shorten or add anything. ${spoken} If nobody speaks, return an empty text.` },
      { type: 'audio', data: await toBase64(file.blob), mime_type: file.mime },
    ],
    response_format: { type: 'text', mime_type: 'application/json', schema: { type: 'object', properties: { text: { type: 'string' } }, required: ['text'] } },
  }, 120)
  return { text: String((JSON.parse(answer) as { text?: string }).text ?? '').trim(), words: [], seconds: null }
}

async function askGroq(key: string, body: object, seconds: number) {
  const answer = (await send(key, 'groq-describe', `${GROQ}/chat/completions`, { Authorization: `Bearer ${key}` }, body, seconds)) as { choices?: { message?: { content?: string } }[] }
  return answer.choices?.[0]?.message?.content ?? ''
}

export const describeWithGroq = (key: string, text: string) => askGroq(key, {
  model: 'openai/gpt-oss-20b',
  reasoning_effort: 'low',
  max_completion_tokens: 1600,
  messages: [{ role: 'system', content: SYSTEM }, { role: 'user', content: text }],
  response_format: { type: 'json_schema', json_schema: { name: 'diary_picture', strict: true, schema: SCHEMA } },
}, 40)

/** The larger model draws better, and it has a free limit of its own. */
export const drawWithGroq = (key: string, name: string) => askGroq(key, {
  model: 'openai/gpt-oss-120b',
  reasoning_effort: 'medium',
  max_completion_tokens: 5000,
  messages: [{ role: 'system', content: DRAW_SYSTEM }, { role: 'user', content: name }],
  response_format: { type: 'json_schema', json_schema: { name: 'doodle', strict: true, schema: DRAW_SCHEMA } },
}, 60)

export const describeWithGoogle = (key: string, text: string) =>
  askGoogle(key, { input: `${SYSTEM}\n\n${text}`, response_format: { type: 'text', mime_type: 'application/json', schema: SCHEMA } }, 40)

export const drawWithGoogle = (key: string, name: string) =>
  askGoogle(key, { input: `${DRAW_SYSTEM}\n\nThe object: ${name}`, response_format: { type: 'text', mime_type: 'application/json', schema: DRAW_SCHEMA } }, 60)

/** NVIDIA blocks calls from web pages, so this one goes through api/nvidia.ts. */
const nvidia = (key: string, body: object) =>
  send(key, 'nvidia', '/api/nvidia', { 'x-nvidia-key': key }, body, 55) as Promise<{ content?: string }>

export const describeWithNvidia = async (key: string, text: string) => (await nvidia(key, { text })).content ?? ''
export const drawWithNvidia = async (key: string, name: string) => (await nvidia(key, { draw: name })).content ?? ''

export async function checkKey(which: KeyName, key: string) {
  if (which === 'groqKey') await call(`${GROQ}/models`, { headers: { Authorization: `Bearer ${key}` } }, 20)
  else if (which === 'googleKey') await call(`${GOOGLE}/models?pageSize=1`, { headers: { 'x-goog-api-key': key } }, 20)
  else await nvidia(key, { check: true })
}
