export type Allow = { kind: string; glob: string | null; re: RegExp }
export type Term = { kind: string; value: string }
export type Hit = { file: string; line: number | 'binary'; kind: string }
export const KINDS: Record<string, RegExp>
export function parseAllow(text: string): Allow[]
export function ownerTerms(text: string): Term[]
export function envSecrets(text: string): Term[]
export function scanFolder(dir: string, opts: { terms: Term[]; allow: Allow[] }): Hit[]
export function scanRevs(revs: string[], opts: { terms: Term[]; allow: Allow[] }, cwd?: string): Hit[]
