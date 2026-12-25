import { readFileSync } from 'node:fs'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { createHash } from 'node:crypto'
import { defineConfig, type Plugin } from 'vite'

const vercel = JSON.parse(readFileSync('vercel.json', 'utf8')) as { headers: { source: string; headers: { key: string; value: string }[] }[] }

/** Writes sw.js with the exact files of this build, so the app opens without internet. */
const offline = (): Plugin => ({
  name: 'offline',
  apply: 'build',
  generateBundle(_, bundle) {
    const files = ['/', '/manifest.webmanifest', '/icon.svg', '/icon-180.png', ...Object.keys(bundle).filter((f) => f !== 'index.html' && !f.endsWith('.woff')).map((f) => `/${f}`)]
    const version = createHash('sha256').update(files.join()).update(String((bundle['index.html'] as { source?: unknown })?.source)).digest('hex').slice(0, 12)
    const source = readFileSync('src/sw.js', 'utf8').replace('__FILES__', JSON.stringify(files)).replace('__VERSION__', version)
    this.emitFile({ type: 'asset', fileName: 'sw.js', source })
  },
})

/** Runs api/ on this computer the way Vercel does. */
async function api(req: IncomingMessage, res: ServerResponse, load: () => Promise<{ POST: (r: Request) => Promise<Response> }>) {
  if (req.method !== 'POST') return void res.writeHead(405).end()
  const parts: Buffer[] = []
  for await (const part of req) parts.push(part as Buffer)
  const answer = await (await load()).POST(new Request('http://localhost/api/nvidia', { method: 'POST', headers: req.headers as Record<string, string>, body: Buffer.concat(parts) }))
  res.writeHead(answer.status, Object.fromEntries(answer.headers)).end(await answer.text())
}

const localApi = (): Plugin => ({
  name: 'local-api',
  configureServer(server) {
    server.middlewares.use('/api/nvidia', (req, res) => void api(req, res, () => server.ssrLoadModule('/api/nvidia.ts') as never))
  },
})

export default defineConfig({
  plugins: [offline(), localApi()],
  build: { target: 'safari16.4', assetsInlineLimit: 0 },
  // The preview sends the same safety headers as Vercel, so a rule that breaks the app shows up here first.
  preview: { headers: Object.fromEntries(vercel.headers[0].headers.map((x) => [x.key, x.value])) },
})
