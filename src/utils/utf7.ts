/**
 * Vendored from: https://github.com/kkaefer/utf7
 * (adapted to local TypeScript implementation)
 */

const TRAILING_EQ = /=+$/;
const IMAP_ENCODE_RE = /[^\x20-\x7e]+/g;
const IMAP_DECODE_RE = /&([^-]*)-/g;

const encodeChunk = (value: string): string => {
    const out = Buffer.alloc(value.length * 2);
    for (let i = 0, j = 0; i < value.length; i += 1) {
        const code = value.charCodeAt(i);
        out[j++] = code >> 8;
        out[j++] = code & 0xff;
    }
    return out.toString('base64').replace(TRAILING_EQ, '');
};

const decodeChunk = (value: string): string => {
    const input = Buffer.from(value, 'base64');
    let out = '';
    for (let i = 0; i < input.length; i += 2)
        out += String.fromCharCode((input[i] << 8) | input[i + 1]);
    return out;
};

export const imap = {
    encode: (value: string): string => value
        .replace(/&/g, '&-')
        .replace(IMAP_ENCODE_RE, (chunk) => `&${encodeChunk(chunk).replace(/\//g, ',')}-`),

    decode: (value: string): string => value.replace(IMAP_DECODE_RE, (_, chunk: string) => (
        chunk.length === 0 ? '&' : decodeChunk(chunk.replace(/,/g, '/'))
    ))
};
