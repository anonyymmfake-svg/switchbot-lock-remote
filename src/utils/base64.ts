const CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

export function encodeBase64(input: string): string {
  const bytes: number[] = [];
  for (let i = 0; i < input.length; i++) {
    const code = input.charCodeAt(i);
    if (code < 0x80) {
      bytes.push(code);
    } else if (code < 0x800) {
      bytes.push(0xc0 | (code >> 6), 0x80 | (code & 0x3f));
    } else {
      bytes.push(
        0xe0 | (code >> 12),
        0x80 | ((code >> 6) & 0x3f),
        0x80 | (code & 0x3f)
      );
    }
  }

  let output = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const b1 = bytes[i];
    const b2 = i + 1 < bytes.length ? bytes[i + 1] : 0;
    const b3 = i + 2 < bytes.length ? bytes[i + 2] : 0;

    const triplet = (b1 << 16) | (b2 << 8) | b3;
    output += CHARS[(triplet >> 18) & 0x3f];
    output += CHARS[(triplet >> 12) & 0x3f];
    output += i + 1 < bytes.length ? CHARS[(triplet >> 6) & 0x3f] : '=';
    output += i + 2 < bytes.length ? CHARS[triplet & 0x3f] : '=';
  }
  return output;
}

export function decodeBase64(base64: string): string {
  const clean = base64.replace(/[^A-Za-z0-9+/=]/g, '');
  const bytes: number[] = [];

  for (let i = 0; i < clean.length; i += 4) {
    const c1 = CHARS.indexOf(clean[i]);
    const c2 = CHARS.indexOf(clean[i + 1]);
    const c3 = clean[i + 2] === '=' ? -1 : CHARS.indexOf(clean[i + 2]);
    const c4 = clean[i + 3] === '=' ? -1 : CHARS.indexOf(clean[i + 3]);

    if (c1 < 0 || c2 < 0) break;
    const triplet =
      (c1 << 18) | (c2 << 12) | ((c3 < 0 ? 0 : c3) << 6) | (c4 < 0 ? 0 : c4);

    bytes.push((triplet >> 16) & 0xff);
    if (c3 >= 0) bytes.push((triplet >> 8) & 0xff);
    if (c4 >= 0) bytes.push(triplet & 0xff);
  }

  let out = '';
  for (let i = 0; i < bytes.length; i++) {
    out += String.fromCharCode(bytes[i]);
  }
  return out;
}
