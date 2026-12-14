// Reads the repository's .env.local (the local test settings: TESTSRV_*, DEV_SEERR_URL…) with Node's own parser, as Vite reads it; callers never print its values.
import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseEnv } from 'node:util'

const FILE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '.env.local')

/** The keys of .env.local as `util.parseEnv` reads them (quotes and a trailing `# comment` dropped); empty when there is no file. */
export function readEnvLocal(): NodeJS.Dict<string> {
  return existsSync(FILE) ? parseEnv(readFileSync(FILE, 'utf8')) : {}
}
