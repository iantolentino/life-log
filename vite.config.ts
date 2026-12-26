import { readFileSync } from 'node:fs'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { createHash } from 'node:crypto'
import { defineConfig, runnerImport, type Plugin } from 'vite'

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

type Local = { start: () => Promise<{ routes: Record<string, (r: Request) => Promise<Response>> }> }

/** Runs api/ on this computer the way Vercel does, with a throwaway database. */
const serve = (load: () => Promise<Local>) => {
  let started: ReturnType<Local['start']> | undefined
  return async (req: IncomingMessage, res: ServerResponse) => {
    const { routes } = await (started ??= load().then((m) => m.start()))
    const route = routes[(req.url ?? '').replace(/^\/|\?.*$/g, '')]
    if (!route) return void res.writeHead(404).end()
    if (req.method !== 'POST') return void res.writeHead(405).end()
    const parts: Buffer[] = []
    for await (const part of req) parts.push(part as Buffer)
    const answer = await route(new Request('http://localhost/', { method: 'POST', headers: req.headers as Record<string, string>, body: Buffer.concat(parts) }))
    res.writeHead(answer.status, Object.fromEntries(answer.headers)).end(await answer.text())
  }
}

const localApi = (): Plugin => ({
  name: 'local-api',
  configureServer: (server) => void server.middlewares.use('/api', serve(() => server.ssrLoadModule('/server/local.ts') as Promise<unknown> as Promise<Local>)),
  configurePreviewServer: (server) => void server.middlewares.use('/api', serve(async () => (await runnerImport<Local>('./server/local.ts')).module)),
})

export default defineConfig({
  plugins: [offline(), localApi()],
  build: { target: 'safari16.4', assetsInlineLimit: 0 },
  // The preview sends the same safety headers as Vercel, so a rule that breaks the app shows up here first.
  preview: { headers: Object.fromEntries(vercel.headers[0].headers.map((x) => [x.key, x.value])) },
})
