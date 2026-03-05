import assert from 'node:assert/strict';
import { createServer } from 'node:net';
import Imap from '../lib/Connection';

const CRLF = '\r\n';

type FetchAttrs = { uid: number; date: Date; flags: string[] };

const responses = [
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
    '* 1 FETCH (FLAGS (\\Seen))',
    'A5 OK Success',
    ''
  ].join(CRLF),
  ['* BYE LOGOUT Requested',
    'A6 OK good day (Success)',
    ''
  ].join(CRLF)
];

let attrsResult: FetchAttrs | undefined;

const server = createServer((socket) => {
  socket.write('* OK asdf\r\n');
  let pending = '';

  socket.on('data', (chunk: Buffer) => {
    pending += chunk.toString('utf8');
    if (pending.includes(CRLF)) {
      const lines = pending.split(CRLF);
      pending = lines.pop() ?? '';
      lines.forEach(() => {
        socket.write(responses.shift() ?? '');
      });
    }
  });
});
server.listen(0, '127.0.0.1', () => {
  const address = server.address();
  if (!address || typeof address === 'string') {
    throw new Error('Expected TCP server address');
  }

  const imap = Reflect.construct(Imap, [{
    user: 'foo',
    password: 'bar',
    host: '127.0.0.1',
    port: address.port,
    keepalive: false
    }]);

    imap.on('ready', () => {
    imap.openBox('INBOX', true, () => {
      const fetchReq = imap.seq.fetch(1);
      fetchReq.on('message', (message: NodeJS.EventEmitter) => {
        message.once('attributes', (attrs: FetchAttrs) => {
          attrsResult = attrs;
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
  assert.deepEqual(attrsResult, {
    uid: 1,
    date: new Date('05-Sep-2004 00:38:03 +0000'),
    flags: ['\\Seen']
  });
});
export { };


