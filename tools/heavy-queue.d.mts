export type Ticket = { pid: number; who: string; since: number }
export function orderTickets(tickets: Ticket[], alive: (pid: number) => boolean): { live: Ticket[]; dead: Ticket[] }
export function addTicket(dir: string, who: string, pid?: number, since?: number): Ticket
export function removeTicket(dir: string, t: Ticket): void
export function readQueue(dir: string, alive: (pid: number) => boolean): Ticket[]
