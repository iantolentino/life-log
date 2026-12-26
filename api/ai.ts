import { signedIn } from '../server/auth.js'
import { database } from '../server/db.js'
import { failed, fromThisApp, reply } from '../server/http.js'
import { keyFor } from '../server/keys.js'
import { GOOGLE, GROQ } from '../src/ai/prompt.js'
import type { KeyName } from '../src/types.js'
import { POST as nvidia } from './nvidia.js'

// Uses the shared key for a signed-in account. Recordings and words pass through. They are not saved or logged here.

const MAX_BODY = 4_400_000
const JOBS: Record<string, { service: KeyName; url: string }> = {
  'groq-hear': { service: 'groqKey', url: `${GROQ}/audio/transcriptions` },
  'groq-describe': { service: 'groqKey', url: `${GROQ}/chat/completions` },
  google: { service: 'googleKey', url: `${GOOGLE}/interactions` },
  nvidia: { service: 'nvidiaKey', url: '' },
}

export async function POST(request: Request): Promise<Response> {
  if (!fromThisApp(request)) return reply(403, { error: 'other-site' })
  const db = database()
  if (!db) return reply(503, { error: 'not-ready' })
  try {
    const me = await signedIn(db, request)
    if (!me) return reply(401, { error: 'signed-out' })
    const name = request.headers.get('x-job') ?? ''
    const job = Object.hasOwn(JOBS, name) ? JOBS[name] : null
    if (!job) return reply(400, { error: 'bad-request' })
    if (Number(request.headers.get('content-length') ?? 0) > MAX_BODY) return reply(413, { error: 'too-long' })
    const body = await request.arrayBuffer()
    if (body.byteLength > MAX_BODY) return reply(413, { error: 'too-long' })
    const key = await keyFor(db, job.service)
    if (!key) return reply(404, { error: 'no-key' })
    if (job.service === 'nvidiaKey') return await nvidia(new Request(request.url, { method: 'POST', headers: { 'sec-fetch-site': 'same-origin', 'x-nvidia-key': key }, body }))

    const response = await fetch(job.url, {
      method: 'POST', body, signal: AbortSignal.timeout(100_000),
      headers: { 'Content-Type': request.headers.get('content-type') ?? 'application/json', ...(job.service === 'googleKey' ? { 'x-goog-api-key': key } : { Authorization: `Bearer ${key}` }) },
    })
    const answer = await response.text()
    if (response.ok) return new Response(answer, { headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...me.headers } })
    // The service's own message could name the key, so only what went wrong is passed on.
    console.error(JSON.stringify({ where: 'ai', job: name, status: response.status }))
    if (response.status === 401 || response.status === 403 || answer.includes('API_KEY_INVALID')) return reply(401, { error: 'bad-key' })
    return response.status === 429 ? reply(429, { error: 'limit' }) : reply(502, { error: 'failed' })
  } catch (error) {
    return failed('ai', error)
  }
}
