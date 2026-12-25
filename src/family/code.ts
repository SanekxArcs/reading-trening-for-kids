/**
 * The family code: the one secret two devices share.
 *
 * Everything else is made from it. One key seals what is sent, and one token
 * tells the server which mailbox is meant; neither leads back to the code, so
 * the server can store the boxes and never open them.
 *
 * Sixteen characters from thirty is 78 bits. That is what makes it safe to have
 * no password and no accounts, and it is short enough to type once.
 */

/** No O/0, I/1 or S/5: this may be read off one screen and typed on another. */
const ALPHABET = "ABCDEFGHJKLMNPQRTUVWXYZ2346789";
const LENGTH = 16;
const CODE = new RegExp(`^[${ALPHABET}]{${LENGTH}}$`, "u");

/** The fragment key a pairing link carries the code in. Never sent to a host. */
const LINK_PARAM = "c";

export function newFamilyCode(): string {
  let code = "";
  while (code.length < LENGTH) {
    for (const byte of crypto.getRandomValues(new Uint8Array(LENGTH * 2))) {
      // 240 is the last multiple of 30 in a byte; past it some letters would
      // come up more often than others.
      if (byte < 240 && code.length < LENGTH) code += ALPHABET[byte % ALPHABET.length];
    }
  }
  return code;
}

/** ABCD-EFGH-JKLM-NPQR, for people. */
export const formatCode = (code: string): string => code.match(/.{1,4}/gu)?.join("-") ?? code;

/** The code in a pairing link or in whatever was typed, or null. */
export function parseFamilyCode(raw: string): string | null {
  const marker = `#${LINK_PARAM}=`;
  const at = raw.indexOf(marker);
  const bare = (at === -1 ? raw : raw.slice(at + marker.length))
    .replaceAll(/[\s-]/gu, "")
    .toUpperCase();
  return CODE.test(bare) ? bare : null;
}

export const familyLink = (origin: string, code: string): string =>
  `${origin.replace(/\/+$/u, "")}/family#${LINK_PARAM}=${code}`;

export interface FamilyKeys {
  token: string;
  key: CryptoKey;
}

export async function deriveKeys(code: string): Promise<FamilyKeys> {
  const encoder = new TextEncoder();
  const base = await crypto.subtle.importKey("raw", encoder.encode(code), "HKDF", false, [
    "deriveBits",
    "deriveKey",
  ]);
  const params = (info: string) => ({
    name: "HKDF",
    hash: "SHA-256",
    salt: encoder.encode("chytayko.family.v1"),
    info: encoder.encode(info),
  });

  const bits = await crypto.subtle.deriveBits(params("token"), base, 256);
  const key = await crypto.subtle.deriveKey(
    params("seal"),
    base,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
  const token = [...new Uint8Array(bits)].map((b) => b.toString(16).padStart(2, "0")).join("");
  return { token, key };
}
