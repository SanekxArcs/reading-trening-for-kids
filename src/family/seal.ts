import { gunzip, gzip } from "@/share/gzip";

/**
 * Closing and opening a box.
 *
 * The box's own id is authenticated along with it, so a server that handed back
 * one box under the name of another would be caught rather than believed.
 */

const IV_BYTES = 12;

const nameOf = (itemId: string) => new TextEncoder().encode(itemId);

export async function seal(key: CryptoKey, itemId: string, value: unknown): Promise<ArrayBuffer> {
  const plain = await gzip(new TextEncoder().encode(JSON.stringify(value)));
  const iv = crypto.getRandomValues(new Uint8Array(IV_BYTES));
  const sealed = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv, additionalData: nameOf(itemId) },
    key,
    plain,
  );
  const box = new Uint8Array(IV_BYTES + sealed.byteLength);
  box.set(iv);
  box.set(new Uint8Array(sealed), IV_BYTES);
  return box.buffer;
}

/** Throws for a box that was not sealed with this key under this name. */
export async function open(key: CryptoKey, itemId: string, box: ArrayBuffer): Promise<unknown> {
  const plain = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: box.slice(0, IV_BYTES), additionalData: nameOf(itemId) },
    key,
    box.slice(IV_BYTES),
  );
  return JSON.parse(new TextDecoder().decode(await gunzip(new Uint8Array(plain))));
}
