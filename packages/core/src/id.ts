/**
 * Entity id generator. Ordering always comes from explicit columns
 * (start_time, order_index), never from ids, so random UUIDs are fine.
 */

// Global in both Node and browsers; declared here so core needs no DOM lib.
declare const crypto: { randomUUID(): string }

export function newId(): string {
  return crypto.randomUUID()
}
