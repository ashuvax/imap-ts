import assert from 'node:assert/strict';
import { createServer } from 'node:net';
import Imap from '../lib/Connection';

type FetchAttrs = { uid: number; date: Date; flags: string[] };
type BodyInfo = { seqno: number; which: string; size: number };

const CRLF = '\r\n';

const responses = [
    ['* CAPABILITY IMAP4rev1 UNSELECT IDLE NAMESPACE QUOTA CHILDREN', 'A0 OK Thats all she wrote!', ''].join(CRLF),
    ['* CAPABILITY IMAP4rev1 UNSELECT IDLE NAMESPACE QUOTA CHILDREN UIDPLUS MOVE', 'A1 OK authenticated (Success)', ''].join(CRLF),
    ['* NAMESPACE (("" "/")) NIL NIL', 'A2 OK Success', ''].join(CRLF),
    ['* LIST (\\Noselect) "/" "/"', 'A3 OK Success', ''].join(CRLF),
    ['* FLAGS (\\Answered \\Flagged \\Draft \\Deleted \\Seen)', '* OK [PERMANENTFLAGS ()] Flags permitted.', '* OK [UIDVALIDITY 2] UIDs valid.', '* 685 EXISTS', '* 0 RECENT', '* OK [UIDNEXT 4422] Predicted next UID.', 'A4 OK [READ-ONLY] INBOX selected. (Success)', ''].join(CRLF),
    ['* 1 FETCH (UID 1)', '* 1 FETCH (INTERNALDATE "05-Sep-2004 00:38:03 +0000" UID 1000)', '* 1 FETCH (BODY[TEXT] "IMAP is terrible")', '* 1 FETCH (FLAGS (\\Seen))', 'A5 OK Success', ''].join(CRLF),
    ['* BYE LOGOUT Requested', 'A6 OK good day (Success)', ''].join(CRLF)
];

let result: FetchAttrs | undefined;
let body = '';
let bodyInfo: BodyInfo | undefined;

const server = createServer((socket) => {
    socket.write('* OK asdf\r\n');
    let pending = '';
    socket.on('data', (chunk) => {
        pending += chunk.toString('utf8');
        if (pending.includes(CRLF)) {
            const lines = pending.split(CRLF);
            pending = lines.pop() ?? '';
            for (const _line of lines) {
                socket.write(responses.shift() ?? '');
            }
        }
    });
});

server.listen(0, '127.0.0.1', () => {
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('Expected TCP server address');

    const imap = Reflect.construct(Imap, [{
        user: 'foo',
        password: 'bar',
        host: '127.0.0.1',
        port: address.port,
        keepalive: false
    }]);

    imap.on('ready', () => {
        imap.openBox('INBOX', true, () => {
            const fetchReq = imap.seq.fetch(1, { bodies: ['TEXT'] });
            fetchReq.on('message', (message: { on: (event: string, listener: (...args: never[]) => void) => void }) => {
                message.on('body', (stream: NodeJS.ReadableStream, info: BodyInfo) => {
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
                server.close();
                imap.end();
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
