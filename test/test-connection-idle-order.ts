import assert from 'node:assert/strict';
import { createServer } from 'node:net';
import Imap from '../lib/Connection';

type FetchAttrs = { uid: number; date: Date; flags: string[] };
type FetchBodyInfo = { seqno: number; which: string; size: number };

let result: FetchAttrs | undefined;
let body = '';
let bodyInfo: FetchBodyInfo | undefined;

const CRLF = '\r\n';

const RESPONSES = [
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
    ['* 1 FETCH (UID 1)',
        '* 1 FETCH (INTERNALDATE "05-Sep-2004 00:38:03 +0000" UID 1000)',
        '* 1 FETCH (BODY[TEXT] "IMAP is terrible")',
        '* 1 FETCH (FLAGS (\\Seen))',
        'A5 OK Success',
        ''
    ].join(CRLF),
    ['* STATUS test (MESSAGES 231 RECENT 0 UNSEEN 0 UIDVALIDITY 123 UIDNEXT 442)',
        'A6 OK STATUS completed',
        ''
    ].join(CRLF),
    ['* BYE LOGOUT Requested',
        'A7 OK good day (Success)',
        ''
    ].join(CRLF)
];

const EXPECTED = [
    'A0 CAPABILITY',
    'A1 LOGIN "foo" "bar"',
    'A2 NAMESPACE',
    'A3 LIST "" ""',
    'A4 EXAMINE "INBOX"',
    'A5 FETCH 1 (UID FLAGS INTERNALDATE BODY.PEEK[TEXT])',
    'IDLE IDLE',
    'DONE',
    'A6 STATUS "test" (MESSAGES RECENT UNSEEN UIDVALIDITY UIDNEXT)',
    'A7 LOGOUT'
];

let exp = -1;
let res = -1;
let sentCont = false;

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
                if (line === 'DONE') {
                    assert.ok(sentCont, 'DONE seen before continuation sent');
                    sock.write('IDLE ok\r\n');
                } else if (line === 'IDLE IDLE') {
                    setTimeout(() => {
                        sentCont = true;
                        sock.write('+ idling\r\n');
                    }, 100);
                } else {
                    const response = RESPONSES[++res];
                    assert.ok(response, 'No response for client request: ' + line);
                    sock.write(response);
                }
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
        keepalive: true
    }]);

    imap.on('ready', () => {
        srv.close();
        imap.openBox('INBOX', true, () => {
            const fetchReq = imap.seq.fetch(1, { bodies: ['TEXT'] });
            fetchReq.on('message', (message: NodeJS.EventEmitter) => {
                message.on('body', (stream: NodeJS.ReadableStream, info: FetchBodyInfo) => {
                    bodyInfo = info;
                    stream.on('data', (chunk: Buffer) => {
                        body += chunk.toString('utf8');
                    });
                });
                message.on('attributes', (attrs: FetchAttrs) => {
                    result = attrs;
                });
            });
            fetchReq.on('end', () => {
                imap.status('test', () => {
                    imap.end();
                });
            });
        });
    });

    imap.connect();
});

process.once('exit', () => {
    assert.deepEqual(result, {
        uid: 1,
        date: new Date('05-Sep-2004 00:38:03 +0000'),
        flags: ['\\Seen']
    });
    assert.equal(body, 'IMAP is terrible');
    assert.deepEqual(bodyInfo, {
        seqno: 1,
        which: 'TEXT',
        size: 16
    });
});

export { };


