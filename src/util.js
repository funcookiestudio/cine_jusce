// Utilitários puros: aleatório, hash e limpeza de texto.

import { HEX } from './config.js';

export function rand(n, chars) {
  const a = new Uint8Array(n);
  crypto.getRandomValues(a);
  return Array.from(a, b => chars[b % chars.length]).join('');
}
export async function sha256(text) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(buf), b => HEX[b >> 4] + HEX[b & 15]).join('');
}
export const cleanName = (s, max) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
export const validCode = c => /^[A-Z2-9]{8}$/.test(c) && !/[OI]/.test(c);
