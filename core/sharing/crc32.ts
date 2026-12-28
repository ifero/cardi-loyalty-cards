// Story 18.2: the share-token checksum.
//
// CRC-32 (IEEE 802.3: reflected polynomial 0xEDB88320, init and xorout 0xFFFFFFFF) over the
// ASCII bytes of the token's payload part, rendered as 8 lowercase hex characters.
//
// CORRUPTION DETECTION, NOT TAMPER-PROOFING. Anyone can recompute the checksum and the payload
// is not encrypted: whoever holds the link can read the card and anyone can build a valid token
// for any card. Unforgeable links would need a server secret, which this architecture
// deliberately has none. Plain TypeScript with no dependencies, so Hermes, Node and a browser
// run the identical code (the Story 16.15 lesson).

const CRC32_POLYNOMIAL = 0xedb88320;

const TABLE = (() => {
  const table = new Uint32Array(256);
  for (let index = 0; index < 256; index += 1) {
    let value = index;
    for (let bit = 0; bit < 8; bit += 1) {
      value = (value & 1) === 1 ? (value >>> 1) ^ CRC32_POLYNOMIAL : value >>> 1;
    }
    table[index] = value >>> 0;
  }
  return table;
})();

/** CRC-32 of `value`'s ASCII bytes (the base64url alphabet is ASCII only). */
export const crc32 = (value: string): number => {
  let crc = 0xffffffff;
  for (let index = 0; index < value.length; index += 1) {
    crc = (TABLE[(crc ^ value.charCodeAt(index)) & 0xff] ?? 0) ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
};

/** `crc32(value)` as 8 lowercase hex characters — the form the share token carries. */
export const crc32Hex = (value: string): string => {
  return crc32(value).toString(16).padStart(8, '0');
};
