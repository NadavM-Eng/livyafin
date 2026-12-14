// The JSON object in a request's body, read the same way by every router (each keeps its own bodyLimit in front).
import type { Context } from 'hono'

/**
 * The body as a JSON object, or null when it is not one: broken JSON, an array, a number, a string. An empty body is
 * null too, unless `empty` says what it stands for.
 */
export async function readJsonObject(c: Context, o: { empty?: Record<string, unknown> } = {}): Promise<Record<string, unknown> | null> {
  const text = await c.req.text()
  if (!text && o.empty) return o.empty
  try {
    const v: unknown = JSON.parse(text)
    return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null
  } catch {
    return null
  }
}
