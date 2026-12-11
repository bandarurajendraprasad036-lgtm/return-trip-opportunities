/** Accepts Vercel Cron's `Authorization: Bearer $CRON_SECRET`; fails closed when no secret is configured. */
export async function authenticateCronRequest(
  request: Request,
): Promise<Response | null> {
  const secrets = [process.env['CRON_SECRET'], process.env['LOVABLE_CRON_SECRET']].filter((value): value is string => !!value)

  if (secrets.length === 0) {
    return new Response('Server configuration error', { status: 500 })
  }

  const match = /^Bearer ([^\s,]+)$/.exec(
    request.headers.get('authorization') ?? '',
  )
  const token = match?.[1]
  if (!token) {
    return new Response('Unauthorized', { status: 401 })
  }

  const { createHash, timingSafeEqual } = await import('node:crypto')
  const digest = (value: string) =>
    createHash('sha256').update(value, 'utf8').digest()
  const providedDigest = digest(token)
  const matches = secrets.some(secret => timingSafeEqual(providedDigest, digest(secret)))

  return matches ? null : new Response('Unauthorized', { status: 401 })
}
