import { deepEqual } from 'node:assert/strict';
import test from 'node:test';
import { inspect } from 'node:util';
import { parseBodyStructure } from '../lib/Parser';

type ParsedPrimitive = string | number | boolean | null | undefined;
type ParsedValue = ParsedPrimitive | Date | ParsedValue[] | { [key: string]: ParsedValue };

type BodyCase = {
    source: string;
    expected: ParsedValue;
    what: string;
};

const cases: BodyCase[] = [
    {
        source: '("TEXT" "PLAIN" ("CHARSET" "US-ASCII") NIL NIL "7BIT" 1152 23)'
            + '("TEXT" "PLAIN" ("CHARSET" "US-ASCII" "NAME" "cc.diff")'
            + ' "<960723163407.20117h@cac.washington.edu>" "Compiler diff"'
            + ' "BASE64" 4554 73)'
            + '"MIXED"',
        expected: [{ type: 'mixed' },
        [{
            partID: '1',
            type: 'text',
            subtype: 'plain',
            params: { charset: 'US-ASCII' },
            id: null,
            description: null,
            encoding: '7BIT',
            size: 1152,
            lines: 23
        }],
        [{
            partID: '2',
            type: 'text',
            subtype: 'plain',
            params: { charset: 'US-ASCII', name: 'cc.diff' },
            id: '<960723163407.20117h@cac.washington.edu>',
            description: 'Compiler diff',
            encoding: 'BASE64',
            size: 4554,
            lines: 73
        }]],
        what: 'RFC3501 example #1'
    },
    {
        source: 'NIL NIL ("CHARSET" "GB2312") NIL NIL NIL 176 NIL NIL NIL',
        expected: [{
            type: null,
            params: null,
            disposition: null,
            language: ['CHARSET', 'GB2312'],
            location: null,
            extensions: null
        }],
        what: 'Issue 477'
    },
    {
        source: '"TEXT" "PLAIN" ("CHARSET" "US-ASCII") NIL NIL "7BIT" 3028 92',
        expected: [{
            partID: '1',
            type: 'text',
            subtype: 'plain',
            params: { charset: 'US-ASCII' },
            id: null,
            description: null,
            encoding: '7BIT',
            size: 3028,
            lines: 92
        }],
        what: 'RFC3501 example #2'
    }
];

for (const tc of cases) {
    test(tc.what, () => {
        const parsed = parseBodyStructure(tc.source);
        deepEqual(
            parsed,
            tc.expected,
            `Result mismatch:\nParsed: ${inspect(parsed, false, 10)}\nExpected: ${inspect(tc.expected, false, 10)}`
        );
    });
}
