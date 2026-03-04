/**
 * Vendored from: https://github.com/kkaefer/utf7
 * (adapted to local TypeScript implementation)
 */

const TRAILING_EQ = /=+$/;
const IMAP_ENCODE_RE = /[^\x20-\x7e]+/g;
const IMAP_DECODE_RE = /&([^-]*)-/g;

const encodeChunk = (value: string): string => {
    const out = Buffer.alloc(value.length * 2);
    for (let charIndex = 0, outputIndex = 0; charIndex < value.length; charIndex += 1) {
        const codePoint = value.charCodeAt(charIndex);
        out[outputIndex++] = codePoint >> 8;
        out[outputIndex++] = codePoint & 0xff;
    }
    return out.toString('base64').replace(TRAILING_EQ, '');
};

const decodeChunk = (value: string): string => {
    const input = Buffer.from(value, 'base64');
    let out = '';
    for (let byteIndex = 0; byteIndex < input.length; byteIndex += 2) {
        const highByte = input[byteIndex] ?? 0;
        const lowByte = input[byteIndex + 1] ?? 0;
        out += String.fromCharCode((highByte << 8) | lowByte);
    }
    return out;
};

export const utf7 = {
    encode: (value: string): string => value
        .replace(/&/g, '&-')
        .replace(IMAP_ENCODE_RE, (chunk) => `&${encodeChunk(chunk).replace(/\//g, ',')}-`),

    decode: (value: string): string => value.replace(IMAP_DECODE_RE, (_, chunk: string) => (
        chunk.length === 0 ? '&' : decodeChunk(chunk.replace(/,/g, '/'))
    ))
};
