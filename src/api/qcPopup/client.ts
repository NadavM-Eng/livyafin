// HTTP client for "Someone wants to sign in as you" (/wh-api/qc on our own server): the new device's announcement, the signed-in page's poll and answer; every answer checked against the closed shapes.
import { getAppConfig, onOtherServer } from '../config'
import { ownApiRequest, type OwnApiFailure } from '../ownApi'
import {
  QC_DROP_REASONS,
  QC_QR_WHY,
  type QcActivityEntry,
  type QcDropReason,
  type QcQrWhy,
  type QcQrCheck,
  type QcQrIssue,
  qcDeviceOf,
  type QcAnnounceBody,
  type QcPendingAnswer,
  type QcPendingRequest,
  type QcSettled,
  type QcSettleHow,
} from './types'

/** Same origin, so the app's connect-src 'self' covers it and no CORS is involved. */
export const QC_BASE = '/wh-api/qc'

export class QcHttpError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.name = 'QcHttpError'
    this.status = status
  }
}

/** Our server passes Quick Connect requests on (QC_POPUP_ENABLED). */
export const qcPopupAvailable = () => getAppConfig().qcPopup === true

/** No answer at all is status 0; a missing route (index.html) keeps its 200, which the QR code's poller stops on. */
function qcFailure(f: OwnApiFailure): QcHttpError {
  if (f.kind === 'network') return new QcHttpError(0, f.message)
  if (f.kind === 'not_an_answer') return new QcHttpError(f.status, `Not an answer of the Quick Connect API (HTTP ${f.status})`)
  return new QcHttpError(f.status, `HTTP ${f.status}`)
}

const request = (path: string, init: { method: 'GET' | 'POST'; authorization?: string; body?: unknown; signal?: AbortSignal }) =>
  // these routes serve the site's own server only: another server's token never goes to them
  onOtherServer() ? Promise.reject(new QcHttpError(404, 'On another server')) : ownApiRequest<unknown>(QC_BASE + path, init, qcFailure)

/**
 * On the new device, once Jellyfin gave it a code: tells our server whom it is for, and nothing else (no code, no
 * device name: security review 4, Q1 and Q3). The id when a circle was pressed, else the name as typed (Q4). The
 * answer is always the same and says nothing, so failures are ignored.
 */
export async function announceQuickConnect(target: QcAnnounceBody): Promise<void> {
  if (!qcPopupAvailable()) return
  try {
    await request('/announce', { method: 'POST', body: target })
  } catch {
    // nothing to tell: the Quick Connect code on screen works either way
  }
}

const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null)

function pendingOf(raw: unknown): QcPendingRequest | null {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  const askedAt = num(o.askedAt)
  const expiresAt = num(o.expiresAt)
  if (typeof o.id !== 'string' || !o.id || askedAt == null || expiresAt == null) return null
  return { id: o.id, device: qcDeviceOf(o.device), askedAt, expiresAt, home: o.home === true }
}

function settledOf(raw: unknown): QcSettled | null {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  const at = num(o.at)
  if (typeof o.id !== 'string' || at == null || (o.how !== 'approved' && o.how !== 'notme')) return null
  return { id: o.id, how: o.how, at }
}

function activityOf(raw: unknown): QcActivityEntry | null {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  const at = num(o.at)
  if (at == null || (o.what !== 'notme' && o.what !== 'dropped')) return null
  const p = (o.person && typeof o.person === 'object' ? o.person : {}) as Record<string, unknown>
  const why = (QC_DROP_REASONS as readonly unknown[]).includes(o.why) ? (o.why as QcDropReason) : undefined
  return {
    at,
    what: o.what,
    ...(o.what === 'dropped' && why ? { why } : {}),
    person: { ...(typeof p.userId === 'string' ? { userId: p.userId } : {}), ...(typeof p.name === 'string' ? { name: p.name } : {}) },
    device: qcDeviceOf(o.device),
    home: o.home === true,
  }
}

/** The owner's list of Not me answers and held-back requests, newest first (administrators only). */
export async function fetchQcActivity(authorization: string, signal?: AbortSignal): Promise<QcActivityEntry[]> {
  const o = ((await request('/activity', { method: 'GET', authorization, signal })) ?? {}) as Record<string, unknown>
  return Array.isArray(o.entries) ? o.entries.map(activityOf).filter((x): x is QcActivityEntry => x !== null) : []
}

/** The signed-in page asks what waits for its person, with its own Jellyfin authorization header. */
export async function fetchQcPending(authorization: string, signal?: AbortSignal): Promise<QcPendingAnswer> {
  const o = ((await request('/pending', { method: 'GET', authorization, signal })) ?? {}) as Record<string, unknown>
  const list = <T,>(v: unknown, f: (x: unknown) => T | null) => (Array.isArray(v) ? v.map(f).filter((x): x is T => x !== null) : [])
  return {
    requests: list(o.requests, pendingOf),
    settled: list(o.settled, settledOf),
    pausedUntil: num(o.pausedUntil),
    ...(o.off === 'admin' || o.off === 'shared' ? { off: o.off } : {}),
  }
}

/** Approved (after Jellyfin's Authorize said yes, from this page) or Not me. */
export async function settleQcRequest(authorization: string, id: string, how: QcSettleHow): Promise<{ pausedUntil: number | null }> {
  const o = ((await request(`/pending/${encodeURIComponent(id)}`, { method: 'POST', authorization, body: { how } })) ?? {}) as Record<string, unknown>
  return { pausedUntil: num(o.pausedUntil) }
}

/**
 * On the device showing a Quick Connect QR: a short-lived number for its QR, or none (not at home, the feature off, our
 * server full). It never sends the code: the QR carries the code, our server only the number.
 */
export async function issueQrNonce(signal?: AbortSignal): Promise<QcQrIssue> {
  const o = ((await request('/qr', { method: 'POST', body: {}, signal })) ?? {}) as Record<string, unknown>
  const expiresAt = num(o.expiresAt)
  if (typeof o.nonce !== 'string' || !/^[\w-]{16,64}$/.test(o.nonce) || expiresAt == null) return { nonce: null }
  return { nonce: o.nonce, expiresAt, device: qcDeviceOf(o.device) }
}

/** On the phone that scanned it: whether one tap may sign that device in, and its label from our server. */
export async function checkQrNonce(authorization: string, nonce: string, signal?: AbortSignal): Promise<QcQrCheck> {
  const o = ((await request('/qr/check', { method: 'POST', authorization, body: { nonce }, signal })) ?? {}) as Record<string, unknown>
  if (o.oneTap === true) return { oneTap: true, device: qcDeviceOf(o.device) }
  return { oneTap: false, why: (QC_QR_WHY as readonly unknown[]).includes(o.why) ? (o.why as QcQrWhy) : 'away' }
}
