import { createHash } from 'crypto';

/** SHA-256 hex of a secret. The database stores this, never the secret. */
export function hashToken(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}
