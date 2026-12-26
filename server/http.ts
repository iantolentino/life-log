export const reply = (status: number, body: object, headers: Record<string, string> = {}) =>
  Response.json(body, { status, headers: { 'Cache-Control': 'no-store', ...headers } })

/** Only this app's own pages may call. Together with SameSite cookies this stops other sites from acting as the user. */
export const fromThisApp = (request: Request) => request.headers.get('sec-fetch-site') === 'same-origin'

export async function readJson(request: Request, max: number): Promise<Record<string, unknown> | null> {
  if (Number(request.headers.get('content-length') ?? 0) > max) return null
  const raw = await request.text()
  if (raw.length > max) return null
  try {
    const body: unknown = JSON.parse(raw)
    return body && typeof body === 'object' && !Array.isArray(body) ? (body as Record<string, unknown>) : null
  } catch {
    return null
  }
}

/** Says what went wrong in the log without any diary words. */
export function failed(where: string, error: unknown) {
  const e = error as { name?: string; code?: string }
  console.error(JSON.stringify({ where, name: e?.name ?? 'unknown', code: e?.code ?? null }))
  return reply(500, { error: 'failed' })
}
