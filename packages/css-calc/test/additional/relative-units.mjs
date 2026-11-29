import { calc } from '@csstools/css-calc';
import assert from 'node:assert';

assert.strictEqual(
	calc('sign(1em)', { toCanonicalUnits: true }),
	'sign(1em)',
);

assert.strictEqual(
	calc('sign(1em * 2)', { toCanonicalUnits: true }),
	'sign(1em * 2)',
);

assert.strictEqual(
	calc('sign(1lh)', { toCanonicalUnits: true }),
	'sign(1lh)',
);

assert.strictEqual(
	calc('sign(0em)', { toCanonicalUnits: true }),
	'0',
);

assert.strictEqual(
	calc('sign(1px)', { toCanonicalUnits: true }),
	'1',
);

assert.strictEqual(
	calc('atan2(1em, 1em)', { toCanonicalUnits: true }),
	'atan2(1em, 1em)',
);

assert.strictEqual(
	calc('atan2(1em, 2em)', { toCanonicalUnits: true }),
	'atan2(1em, 2em)',
);

assert.strictEqual(
	calc('atan2(1cqw, 1cqw)', { toCanonicalUnits: true }),
	'atan2(1cqw, 1cqw)',
);

assert.strictEqual(
	calc('atan2(1lh, 1lh)', { toCanonicalUnits: true }),
	'atan2(1lh, 1lh)',
);

assert.strictEqual(
	calc('atan2(0em, 0em)', { toCanonicalUnits: true }),
	'0deg',
);

assert.strictEqual(
	calc('atan2(1px, 1px)', { toCanonicalUnits: true }),
	'45deg',
);

assert.strictEqual(
	calc('atan2(1s, 1s)', { toCanonicalUnits: true }),
	'45deg',
);
