import { DRAW_SYSTEM, SYSTEM } from '../src/ai/prompt.js'

// NVIDIA does not allow calls from a web page, so this passes two fixed kinds of request along.
// The key comes with each request. It is never saved and never logged.

const BASE = 'https://integrate.api.nvidia.com/v1'
const MAX_BODY = 40_000
// NVIDIA retires free models every few months, so these are only preferences among the live ones.
const PREFERRED = ['qwen/qwen4-35b-a3b', 'google/gemma-3-12b-it', 'z-ai/glm-5.3-flash', 'nvidia/nemotron-3.5-lightning-30b-a3b']
const LOOKS_RIGHT = /instruct|-it$|flash|mini$|nemotron/
const WRONG_KIND = /embed|rerank|guard|safety|reward|omni|vision|vl|coder|decision|translate/

const reply = (status: number, body: object) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } })

export async function pickModels(): Promise<string[]> {
  try {
    const response = await fetch(`${BASE}/models`, { signal: AbortSignal.timeout(6000) })
    const list = (await response.json()) as { data?: { id: string }[] }
    const live = (list.data ?? []).map((m) => String(m.id))
    const good = PREFERRED.filter((m) => live.includes(m))
    const others = live.filter((m) => LOOKS_RIGHT.test(m) && !WRONG_KIND.test(m) && !good.includes(m))
    if (good.length + others.length) return [...good, ...others].slice(0, 4)
  } catch (error) {
    console.error('NVIDIA model list failed', error instanceof Error ? error.name : 'unknown')
  }
  return PREFERRED
}

export async function POST(request: Request): Promise<Response> {
  if (request.headers.get('sec-fetch-site') !== 'same-origin') return reply(403, { error: 'Only this app can use this.' })
  const key = request.headers.get('x-nvidia-key') ?? ''
  if (!/^[\x21-\x7e]{10,300}$/.test(key)) return reply(401, { error: 'That key does not look right.' })

  const raw = await request.text()
  if (raw.length > MAX_BODY) return reply(413, { error: 'That entry is too long.' })
  let body: { text?: unknown; draw?: unknown; check?: unknown }
  try {
    body = JSON.parse(raw) as typeof body
  } catch {
    return reply(400, { error: 'The request could not be read.' })
  }
  const check = body?.check === true
  const drawing = typeof body?.draw === 'string'
  const text = drawing ? body.draw : body?.text
  if (!check && (typeof text !== 'string' || !text.trim())) return reply(400, { error: 'There is no text to describe.' })

  const until = Date.now() + 48_000
  for (const model of await pickModels()) {
    const left = until - Date.now()
    if (left < 3000) break
    let response: Response
    try {
      response = await fetch(`${BASE}/chat/completions`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model,
          max_tokens: check ? 1 : drawing ? 4000 : 2000,
          temperature: 0.3,
          messages: check ? [{ role: 'user', content: 'Hi' }] : [{ role: 'system', content: drawing ? DRAW_SYSTEM : SYSTEM }, { role: 'user', content: text }],
        }),
        signal: AbortSignal.timeout(Math.min(left, drawing ? 40_000 : 25_000)),
      })
    } catch (error) {
      console.error('NVIDIA call failed', model, error instanceof Error ? error.name : 'unknown')
      continue
    }
    if (response.status === 401 || response.status === 403) return reply(401, { error: 'NVIDIA did not accept the key.' })
    if (response.status === 429) return reply(429, { error: 'The free limit is used up for now.' })
    if (!response.ok) {
      console.error('NVIDIA refused', model, response.status)
      continue
    }
    if (check) return reply(200, { ok: true })
    const answer = (await response.json()) as { choices?: { message?: { content?: string } }[] }
    const content = answer.choices?.[0]?.message?.content
    if (content) return reply(200, { content })
  }
  return reply(502, { error: 'NVIDIA did not answer.' })
}
