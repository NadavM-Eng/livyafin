// Test helper: the sign-up rules (engine.ts, the same the server runs) in memory behind the app's SignupApi, secrets kept plain, on the test's clock: fixtures in, rows out, no server.
import { createSignupEngine, type SignupData } from './engine'
import { FIXTURE_ADMIN, fixtureSeeds, fixtureSettings } from './fixtures'
import type { MailState, SignupApi, SignupSettings } from './types'

export interface PlainSignupOptions {
  /** Clock in epoch milliseconds (tests move it forward). */
  now?: () => number
  /** The made-up requests (fixtures.ts), whose `ticketKey` is then their ticket itself, or none. */
  fixtures?: boolean
  /** The fixture settings (closed) changed by these. */
  settings?: Partial<SignupSettings>
}

export type PlainSignupApi = SignupApi & {
  control: {
    /** The administrator the admin calls act as (FIXTURE_ADMIN at first). */
    setAdmin(id: string): void
    setMail(configured: boolean, works: boolean): void
    /** The request a ticket belongs to (here the stored key is the ticket itself). */
    idOf(ticket: string): string | null
  }
}

const plain = (s: string) => s
const random = () => crypto.randomUUID().replace(/-/g, '')

export function plainSignupApi(o: PlainSignupOptions = {}): PlainSignupApi {
  const now = o.now ?? Date.now
  let me = FIXTURE_ADMIN
  const mail = { configured: true, works: true }
  const data: SignupData = { settings: { ...fixtureSettings(), ...o.settings }, requests: o.fixtures ? fixtureSeeds(now()) : [] }
  const e = createSignupEngine(data, {
    now,
    randomToken: () => random() + random(),
    randomId: random,
    ticketKey: plain,
    seal: plain,
    unseal: plain,
    emailKey: plain,
    mailConfigured: () => mail.configured,
    sendMail: (): MailState => (mail.works ? 'sent' : 'failed'),
    publicUrl: () => 'https://app.example',
  })
  // a promise, as over HTTP: a rule's refusal arrives as a rejected SignupError
  const run = async <T>(fn: () => T): Promise<T> => fn()
  const as = <T>(fn: (admin: string) => T) => run(() => fn(me))
  const a = e.admin
  return {
    info: () => run(() => e.info()),
    // the rules take any bot-check answer; the proof of work is the routes' (server/signup/routes.test.ts)
    challenge: async () => {
      throw new Error('no bot check in memory')
    },
    submit: (body) => run(() => e.submit(body)),
    requestReset: (body) => run(() => e.requestReset(body)),
    status: (ticket) => run(() => e.status(ticket)),
    claim: (ticket) => run(() => e.claim(ticket)),
    done: (ticket) => run(() => e.done(ticket)),
    withdraw: (ticket) => run(() => e.withdraw(ticket)),
    askNewLink: (ticket) => run(() => e.askNewLink(ticket)),
    // no live channel in memory: the server's own tests follow it (server/signup/routes.test.ts)
    events: async () => undefined,
    admin: {
      count: () => as(() => a.count()),
      list: (states) => as(() => a.list(states)),
      begin: (id, body) => as((m) => a.begin(m, id, body)),
      progress: (id, body) => as((m) => a.progress(m, id, body)),
      approve: (id, body) => as((m) => a.approve(m, id, body)),
      abandon: (id) => as((m) => a.abandon(m, id)),
      reject: (id, body) => as((m) => a.reject(m, id, body)),
      link: (id, body) => as((m) => a.link(m, id, body)),
      renew: (id, body) => as((m) => a.renew(m, id, body)),
      resendMail: (id) => as((m) => a.resendMail(m, id)),
      remove: (id) => as((m) => a.remove(m, id)),
      getSettings: () => as(() => a.getSettings()),
      putSettings: (s) => as(() => a.putSettings(s)),
      events: async () => undefined,
    },
    control: {
      setAdmin: (id) => {
        me = id
      },
      setMail: (configured, works) => Object.assign(mail, { configured, works }),
      idOf: (ticket) => data.requests.find((r) => r.ticketKey === ticket)?.id ?? null,
    },
  }
}
