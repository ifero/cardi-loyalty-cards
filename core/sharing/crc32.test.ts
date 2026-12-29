import { crc32, crc32Hex } from './crc32';

describe('crc32 (Story 18.2)', () => {
  it('matches the standard check vector', () => {
    expect(crc32('123456789')).toBe(0xcbf43926);
    expect(crc32Hex('123456789')).toBe('cbf43926');
  });

  it('pads the hex form to eight lowercase characters', () => {
    expect(crc32Hex('')).toBe('00000000');
    expect(crc32Hex('a')).toMatch(/^[0-9a-f]{8}$/);
    expect(crc32Hex('abc')).toMatch(/^[0-9a-f]{8}$/);
  });

  it('differs on a one-character change', () => {
    const base = crc32Hex('eyJ2IjoxfQ');
    expect(crc32Hex('eyJ2Ijoxfw')).not.toBe(base);
  });
});
