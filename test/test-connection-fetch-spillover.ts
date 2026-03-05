// Test for _at least_ GH Issues #345, #379, #392, #411

import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { createServer } from 'node:net';
import Imap from '../lib/Connection';

type FetchAttrs = { uid: number; date: Date; flags: string[] };
type FetchBodyInfo = { seqno: number; which: string; size: number };
type SpilloverStream = NodeJS.ReadableStream & { _read: () => void };
function getImapSock(imap: object) {
    const sock = Reflect.get(imap, '_sock');
    if (!sock || typeof sock.push !== 'function') {
        throw new Error('Expected internal _sock with push()');
    }
    return sock;
}

function tryReadParser(imap: object) {
    const parser = Reflect.get(imap, '_parser');
    if (!parser || typeof parser._tryread !== 'function') {
        throw new Error('Expected internal _parser with _tryread()');
    }
    parser._tryread();
}

const CRLF = '\r\n';

// generate data larger than highWaterMark
const bytes = crypto.pseudoRandomBytes(10240).toString('hex');

const RESPONSES: string[] = [
    ['* CAPABILITY IMAP4rev1 UNSELECT IDLE NAMESPACE QUOTA CHILDREN',
        'A0 OK Thats all she wrote!',
        ''
    ].join(CRLF),
    ['* CAPABILITY IMAP4rev1 UNSELECT IDLE NAMESPACE QUOTA CHILDREN UIDPLUS MOVE',
        'A1 OK authenticated (Success)',
        ''
    ].join(CRLF),
    ['* NAMESPACE (("" "/")) NIL NIL',
        'A2 OK Success',
        ''
    ].join(CRLF),
    ['* LIST (\\Noselect) "/" "/"',
        'A3 OK Success',
        ''
    ].join(CRLF),
    ['* FLAGS (\\Answered \\Flagged \\Draft \\Deleted \\Seen)',
        '* OK [PERMANENTFLAGS ()] Flags permitted.',
        '* OK [UIDVALIDITY 2] UIDs valid.',
        '* 685 EXISTS',
        '* 0 RECENT',
        '* OK [UIDNEXT 4422] Predicted next UID.',
        'A4 OK [READ-ONLY] INBOX selected. (Success)',
        ''
    ].join(CRLF),
    '* 1 FETCH (UID 1000 FLAGS (\\Seen) INTERNALDATE "05-Sep-2004 00:38:03 +0000" BODY[TEXT] {'
    + bytes.length
    + '}'
    + CRLF
    + bytes.substring(0, 20000),
    ['* BYE LOGOUT Requested',
        'A6 OK good day (Success)',
        ''
    ].join(CRLF)
];

const EXPECTED = [
    'A0 CAPABILITY',
    'A1 LOGIN "foo" "bar"',
    'A2 NAMESPACE',
    'A3 LIST "" ""',
    'A4 EXAMINE "INBOX"',
    'A5 FETCH 1,2 (UID FLAGS INTERNALDATE BODY.PEEK[TEXT])',
    'A6 LOGOUT'
];

let result: FetchAttrs[] = [];
let body: string[] = [];
let bodyInfo: FetchBodyInfo[] = [];
let exp = -1;
let res = -1;

const srv = createServer((sock) => {
    sock.write('* OK asdf\r\n');
    let buf = '';

    sock.on('data', (data: Buffer) => {
        buf += data.toString('utf8');

        if (buf.includes(CRLF)) {
            const lines = buf.split(CRLF);
            buf = lines.pop() ?? '';

            lines.forEach((line) => {
                assert.equal(line, EXPECTED[++exp], 'Unexpected client request: ' + line);
                const response = RESPONSES[++res];
                assert.ok(response, 'No response for client request: ' + line);
                sock.write(response);
            });
        }
    });
});

srv.listen(0, '127.0.0.1', () => {
    const address = srv.address();
    if (!address || typeof address === 'string')
        throw new Error('Expected TCP server address');

    const imap = Reflect.construct(Imap, [{
        user: 'foo',
        password: 'bar',
        host: '127.0.0.1',
        port: address.port,
        keepalive: false
    }]);

    imap.on('ready', () => {
        srv.close();

        imap.openBox('INBOX', true, () => {
            const fetchReq = imap.seq.fetch([1, 2], { bodies: ['TEXT'] });
            let bodyIndex = -1;

            fetchReq.on('message', (message: NodeJS.EventEmitter) => {
                message.on('body', (stream: SpilloverStream, info: FetchBodyInfo) => {
                    ++bodyIndex;
                    bodyInfo.push(info);
                    body[bodyIndex] = '';

                    if (bodyIndex === 0) {
                        // first allow body.push() to return false in parser.js
                        setTimeout(() => {
                            stream.on('data', (chunk: Buffer) => {
                                body[bodyIndex] += chunk.toString('latin1');
                            });

                            setTimeout(() => {
                                const oldRead = stream._read;
                                let readCalled = false;

                                stream._read = () => {
                                    readCalled = true;
                                    stream._read = oldRead;
                                    getImapSock(imap).push(bytes.substring(100, 200)
                                        + ')'
                                        + CRLF
                                        + 'A5 OK Success'
                                        + CRLF);
                                    tryReadParser(imap);
                                };

                                getImapSock(imap).push(bytes.substring(20000)
                                    + ')'
                                    + CRLF
                                    + '* 2 FETCH (UID 1001 FLAGS (\\Seen) INTERNALDATE "05-Sep-2004 00:38:13 +0000" BODY[TEXT] {200}'
                                    + CRLF
                                    + bytes.substring(0, 100));

                                // if we got this far, then we didn't get an exception and we
                                // are running with the bug fix in place
                                if (!readCalled) {
                                    getImapSock(imap).push(bytes.substring(100, 200)
                                        + ')'
                                        + CRLF
                                        + 'A5 OK Success'
                                        + CRLF);
                                }
                            }, 100);
                        }, 100);
                    } else {
                        stream.on('data', (chunk: Buffer) => {
                            body[bodyIndex] += chunk.toString('latin1');
                        });
                    }
                });

                message.on('attributes', (attrs: FetchAttrs) => {
                    result.push(attrs);
                });
            });

            fetchReq.on('end', () => {
                imap.end();
            });
        });
    });

    imap.connect();
});

process.once('exit', () => {
    assert.deepEqual(result, [{
        uid: 1000,
        date: new Date('05-Sep-2004 00:38:03 +0000'),
        flags: ['\\Seen']
    }, {
        uid: 1001,
        date: new Date('05-Sep-2004 00:38:13 +0000'),
        flags: ['\\Seen']
    }]);

    assert.deepEqual(body, [bytes, bytes.substring(0, 200)]);

    assert.deepEqual(bodyInfo, [{
        seqno: 1,
        which: 'TEXT',
        size: bytes.length
    }, {
        seqno: 2,
        which: 'TEXT',
        size: 200
    }]);
});

export { };





