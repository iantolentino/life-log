import { beforeEach, describe, expect, it, vi } from 'vitest'
import { POST } from '../api/nvidia.js'

const KEY = 'nvapi-test-key-123'
const ask = (body: unknown, headers: Record<string, string> = {}) =>
  POST(new Request('http://localhost/api/nvidia', { method: 'POST', body: typeof body === 'string' ? body : JSON.stringify(body), headers: { 'sec-fetch-site': 'same-origin', 'x-nvidia-key': KEY, ...headers } }))
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status })

let sent: { url: string; init?: RequestInit }[]
let chat: (model: string) => Response
let logged: string
beforeEach(() => {
  sent = []
  logged = ''
  chat = () => json({ choices: [{ message: { content: '{"title":"Hi"}' } }] })
  vi.spyOn(console, 'error').mockImplementation((...parts) => void (logged += parts.join(' ')))
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    sent.push({ url, init })
    if (url.endsWith('/models')) return json({ data: [{ id: 'google/gemma-3-12b-it' }, { id: 'new/model-instruct' }, { id: 'x/embed-instruct' }] })
    return chat(JSON.parse(String(init?.body)).model)
  })
})

describe('NVIDIA relay', () => {
  it('passes the diary text on and returns the answer', async () => {
    const response = await ask({ text: 'My day' })
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ content: '{"title":"Hi"}' })
    expect(sent.every((s) => s.url.startsWith('https://integrate.api.nvidia.com/v1/'))).toBe(true)
  })
  it('asks for a drawing with instructions of its own', async () => {
    await ask({ draw: 'giraffe' })
    const { messages } = JSON.parse(String(sent.at(-1)!.init!.body)) as { messages: { content: string }[] }
    expect(messages[0].content).toContain('You draw one simple object')
    expect(messages[1].content).toBe('giraffe')
    expect((await ask({ draw: ' ' })).status).toBe(400)
  })
  it('moves to the next live model when one is retired', async () => {
    chat = (model) => (model === 'new/model-instruct' ? json({ choices: [{ message: { content: 'ok' } }] }) : json({}, 410))
    expect(await (await ask({ text: 'My day' })).json()).toEqual({ content: 'ok' })
  })
  it('refuses other websites, missing keys, bad and oversized requests without calling NVIDIA', async () => {
    expect((await ask({ text: 'x' }, { 'sec-fetch-site': 'cross-site' })).status).toBe(403)
    expect((await ask({ text: 'x' }, { 'x-nvidia-key': '' })).status).toBe(401)
    expect((await ask('not json')).status).toBe(400)
    expect((await ask('null')).status).toBe(400)
    expect((await ask({ text: 5 })).status).toBe(400)
    expect((await ask({ text: 'x'.repeat(50_000) })).status).toBe(413)
    expect(sent).toEqual([])
  })
  it('says when the key is wrong or used up', async () => {
    chat = () => json({}, 403)
    expect((await ask({ check: true })).status).toBe(401)
    chat = () => json({}, 429)
    expect((await ask({ check: true })).status).toBe(429)
  })
  it('never logs the key or the diary', async () => {
    chat = () => json({ detail: 'broken' }, 500)
    expect((await ask({ text: 'a private secret' })).status).toBe(502)
    expect(logged).not.toBe('')
    expect(logged).not.toContain(KEY)
    expect(logged).not.toContain('private secret')
  })
})
