import type { Audio, Problem, Settings, Word } from '../types.js'
import { SCHEMA, SYSTEM } from './prompt.js'

export class AiError extends Error {
  constructor(readonly problem: Problem, detail: string) {
    super(detail)
  }
}

export type Heard = { text: string; words: Word[]; seconds: number | null }

const GROQ = 'https://api.groq.com/openai/v1'
const GOOGLE = 'https://generativelanguage.googleapis.com/v1beta'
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
  // Google answers 400, not 401, for a wrong key.
  if (response.status === 401 || response.status === 403 || body.includes('API_KEY_INVALID')) throw new AiError('bad-key', body)
  if (response.status === 429) throw new AiError('limit', body)
  throw new AiError('failed', `${response.status} ${body}`)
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
  const answer = (await call(`${GROQ}/audio/transcriptions`, { method: 'POST', headers: { Authorization: `Bearer ${key}` }, body: form }, 120)) as {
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
  const answer = (await call(`${GOOGLE}/interactions`, {
    method: 'POST',
    headers: { 'x-goog-api-key': key, 'Content-Type': 'application/json' },
    // store: false asks Google not to keep the diary text for later retrieval.
    body: JSON.stringify({ model: GOOGLE_MODEL, store: false, ...body }),
  }, seconds)) as GoogleAnswer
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

export async function describeWithGroq(key: string, text: string) {
  const answer = (await call(`${GROQ}/chat/completions`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: 'openai/gpt-oss-20b',
      reasoning_effort: 'low',
      max_completion_tokens: 1600,
      messages: [{ role: 'system', content: SYSTEM }, { role: 'user', content: text }],
      response_format: { type: 'json_schema', json_schema: { name: 'diary_picture', strict: true, schema: SCHEMA } },
    }),
  }, 40)) as { choices?: { message?: { content?: string } }[] }
  return answer.choices?.[0]?.message?.content ?? ''
}

export const describeWithGoogle = (key: string, text: string) =>
  askGoogle(key, { input: `${SYSTEM}\n\n${text}`, response_format: { type: 'text', mime_type: 'application/json', schema: SCHEMA } }, 40)

/** NVIDIA blocks calls from web pages, so this one goes through api/nvidia.ts. */
const nvidia = (key: string, body: object) =>
  call('/api/nvidia', { method: 'POST', headers: { 'x-nvidia-key': key, 'Content-Type': 'application/json' }, body: JSON.stringify(body) }, 55) as Promise<{ content?: string }>

export const describeWithNvidia = async (key: string, text: string) => (await nvidia(key, { text })).content ?? ''

export async function checkKey(which: 'groqKey' | 'googleKey' | 'nvidiaKey', key: string) {
  if (which === 'groqKey') await call(`${GROQ}/models`, { headers: { Authorization: `Bearer ${key}` } }, 20)
  else if (which === 'googleKey') await call(`${GOOGLE}/models?pageSize=1`, { headers: { 'x-goog-api-key': key } }, 20)
  else await nvidia(key, { check: true })
}
