// Keeps what passes between the phone and the PC private, on any Wi-Fi.
//
// Linking: both work out the same key from the six digits shown on the PC,
// without the digits or the key ever being sent (CPace, a password-
// authenticated key exchange). Someone listening learns nothing; someone
// guessing gets one try per attempt, and the PC allows only a few.
//
// After that every message is sealed with that key (XChaCha20-Poly1305), so it
// can't be read, changed, or sent by anything that wasn't linked.

import { xchacha20poly1305 } from '@noble/ciphers/chacha.js';
import { ristretto255, ristretto255_hasher } from '@noble/curves/ed25519.js';
import { hmac } from '@noble/hashes/hmac.js';
import { sha256 } from '@noble/hashes/sha2.js';
import { bytesToHex, concatBytes, hexToBytes, randomBytes, utf8ToBytes } from '@noble/hashes/utils.js';

export const PORT = 47821;
export const PATH = '/iron-forge';
/** Both ends have to speak the same one. */
export const PROTOCOL = 1;

export const randomId = (bytes = 16): string => bytesToHex(randomBytes(bytes));

/** Each piece with its length in front, so no two sets of pieces can read the same. */
function pack(...pieces: (string | Uint8Array)[]): Uint8Array {
  return concatBytes(...pieces.flatMap(p => {
    const b = typeof p === 'string' ? utf8ToBytes(p) : p;
    return [new Uint8Array([b.length >> 8, b.length & 255]), b];
  }));
}

/** One side of a linking attempt. */
export interface Handshake { secret: bigint; share: string }

const Point = ristretto255.Point;

export function beginLink(code: string, attempt: string, phone: string, pc: string): Handshake {
  const base = ristretto255_hasher.hashToCurve(pack('iron-forge link 1', code, attempt, phone, pc), { DST: 'iron-forge-cpace-v1' });
  // Twice the bits needed, so that every secret is as likely as any other.
  const secret = BigInt(`0x${randomId(64)}`) % (Point.Fn.ORDER - 1n) + 1n;
  return { secret, share: base.multiply(secret).toHex() };
}

export interface LinkKeys { key: string; phoneProof: string; pcProof: string }

/** Throws when the other share isn't a proper one. */
export function finishLink(mine: Handshake, other: string, attempt: string, phoneShare: string, pcShare: string): LinkKeys {
  const point = Point.fromHex(other);
  if (point.equals(Point.ZERO)) throw new Error('Not a proper share.');
  const shared = point.multiply(mine.secret);
  const all = pack('iron-forge keys 1', attempt, hexToBytes(phoneShare), hexToBytes(pcShare), shared.toBytes());
  const root = sha256(all);
  const proof = (who: string) => bytesToHex(hmac(sha256, root, utf8ToBytes(`proof ${who}`)));
  return { key: bytesToHex(hmac(sha256, root, utf8ToBytes('seal'))), phoneProof: proof('phone'), pcProof: proof('pc') };
}

/** Compares without giving away how much of it was right. */
export function sameProof(a: string, b: string): boolean {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

// ─── Sealed messages ────────────────────────────────────────────────────────

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
const UNB64 = new Int8Array(128).fill(-1);
for (let i = 0; i < 64; i++) UNB64[B64.charCodeAt(i)] = i;

export function toBase64(b: Uint8Array): string {
  const out: string[] = [];
  let run = '';
  for (let i = 0; i < b.length; i += 3) {
    const n = (b[i] << 16) | ((b[i + 1] ?? 0) << 8) | (b[i + 2] ?? 0);
    run += B64[n >> 18] + B64[(n >> 12) & 63] + (i + 1 < b.length ? B64[(n >> 6) & 63] : '=') + (i + 2 < b.length ? B64[n & 63] : '=');
    if (run.length > 8000) { out.push(run); run = ''; }
  }
  out.push(run);
  return out.join('');
}

export function fromBase64(s: string): Uint8Array {
  const end = s.endsWith('==') ? s.length - 2 : s.endsWith('=') ? s.length - 1 : s.length;
  const out = new Uint8Array(Math.floor((end * 3) / 4));
  let bits = 0, held = 0, n = 0;
  for (let i = 0; i < end; i++) {
    const v = UNB64[s.charCodeAt(i)] ?? -1;
    if (v < 0) throw new Error('Not base64.');
    bits = (bits << 6) | v;
    held += 6;
    if (held >= 8) { held -= 8; out[n++] = (bits >> held) & 255; }
  }
  return out;
}

export interface Sealed { n: string; box: string }

/** `about` is checked, not hidden: a message sealed for one use can't be passed off as another. */
export function seal(key: string, message: unknown, about: string): Sealed {
  const nonce = randomBytes(24);
  const box = xchacha20poly1305(hexToBytes(key), nonce, utf8ToBytes(about)).encrypt(utf8ToBytes(JSON.stringify(message)));
  return { n: bytesToHex(nonce), box: toBase64(box) };
}

/** Throws when it wasn't sealed with this key, for this use. */
export function open<T>(key: string, sealed: Sealed, about: string): T {
  const plain = xchacha20poly1305(hexToBytes(key), hexToBytes(sealed.n), utf8ToBytes(about)).decrypt(fromBase64(sealed.box));
  return JSON.parse(new TextDecoder().decode(plain)) as T;
}
