import { tokenize } from '@csstools/css-tokenizer';
import assert from 'node:assert';
import {
	forEach,
	parseComponentValue,
	parseListOfComponentValues,
	walk,
	walkerIndexGenerator,
} from '@csstools/css-parser-algorithms';

const onParseError = (err) => {
	throw err;
};

const node = (name) => ({ name });

{
	const a = node('a');
	const b = node('b');
	const c = node('c');
	const list = [a, b, c];
	const next = walkerIndexGenerator(list);

	assert.strictEqual(next(list, a, 0), 1);
	assert.strictEqual(next(list, b, 1), 2);
	assert.strictEqual(next(list, c, 2), -1);
}

{
	const a = node('a');
	const b = node('b');
	const c = node('c');
	const list = [a, b, c];
	const next = walkerIndexGenerator(list);

	assert.strictEqual(next(list, a, 0), 1);

	const copied = list.slice();
	assert.strictEqual(next(copied, b, 1), 2);

	const copiedAgain = copied.slice();
	assert.strictEqual(next(copiedAgain, c, 2), -1);
}

{
	const a = node('a');
	const b = node('b');
	const c = node('c');
	const list = [a, b, c];
	const next = walkerIndexGenerator(list);

	assert.strictEqual(next(list, a, 0), 1);

	list.splice(1, 1);
	assert.strictEqual(next(list, b, 1), 1);
	assert.strictEqual(next(list, c, 1), -1);
}

{
	const a = node('a');
	const b = node('b');
	const list = [a, b];
	const next = walkerIndexGenerator(list);

	assert.strictEqual(next(list, a, 0), 1);

	list.splice(1, 1);
	assert.strictEqual(next(list, b, 1), -1);
	assert.strictEqual(next(list, b, 1), -1);
}

{
	const a = node('a');
	const b = node('b');
	const c = node('c');
	const d = node('d');
	const e = node('e');
	const list = [a, b, c, d, e];
	const next = walkerIndexGenerator(list);

	assert.strictEqual(next(list, a, 0), 1);

	list.length = 0;
	list.push(c, b, d, e);
	assert.strictEqual(next(list, c, 2), 2);
}

{
	const a = node('a');
	const b = node('b');
	const c = node('c');
	const d = node('d');
	const list = [a, b, c, d];
	const next = walkerIndexGenerator(list);

	assert.strictEqual(next(list, a, 0), 1);

	list.length = 0;
	list.push(a, d, c);
	assert.strictEqual(next(list, b, 1), 2);
}

{
	const a = node('a');
	const b = node('b');
	const c = node('c');
	const d = node('d');
	const x = node('x');
	const list = [a, b, c, d];
	const next = walkerIndexGenerator(list);

	assert.strictEqual(next(list, a, 0), 1);

	list[1] = x;
	assert.strictEqual(next(list, b, 1), 2);
}

{
	const a = node('a');
	const b = node('b');
	const c = node('c');
	const d = node('d');
	const e = node('e');
	const f = node('f');
	const y = node('y');
	const list = [a, b, c, d];
	const next = walkerIndexGenerator(list);

	assert.strictEqual(next(list, a, 0), 1);

	list.length = 0;
	list.push(a, b, c, e, f);
	assert.strictEqual(next(list, b, 1), 2);

	list[2] = y;
	assert.strictEqual(next(list, c, 2), 3);
}

{
	const a = node('a');
	const b = node('b');
	const c = node('c');
	const d = node('d');
	const y = node('y');
	const list = [a, b, c, d];
	const next = walkerIndexGenerator(list);

	assert.strictEqual(next(list, a, 0), 1);

	const reordered = [a, b, d, c];
	assert.strictEqual(next(reordered, b, 1), 2);

	reordered[2] = y;
	assert.strictEqual(next(reordered, d, 2), 3);
}

{
	const a = node('a');
	const b = node('b');
	const c = node('c');
	const d = node('d');
	const y = node('y');
	const list = [a, b, c, d];
	const next = walkerIndexGenerator(list);

	assert.strictEqual(next(list, a, 0), 1);

	list[2] = d;
	list[3] = c;
	assert.strictEqual(next(list, b, 1), 2);

	list[2] = y;
	assert.strictEqual(next(list, d, 2), -1);
}

{
	const a = node('a');
	const b = node('b');
	const c = node('c');
	const d = node('d');
	const x = node('x');
	const list = [a, b, c, d];
	const next = walkerIndexGenerator(list);

	assert.strictEqual(next(list, a, 0), 1);

	list[1] = x;
	list[2] = d;
	list[3] = c;
	assert.strictEqual(next(list, b, 1), 3);
}

{
	const a = node('a');
	const b = node('b');
	const c = node('c');
	const list = [a, b, c];
	const next = walkerIndexGenerator(list);

	assert.strictEqual(next(list, a, 0), 1);

	list.length = 0;
	list.push(c, b, a);
	assert.strictEqual(next(list, c, 2), -1);
}

{
	const a = node('a');
	const b = node('b');
	const x = node('x');
	const list = [x, a, x, b];
	const next = walkerIndexGenerator(list);

	assert.strictEqual(next(list, x, 0), 1);

	const copied = list.slice();
	assert.strictEqual(next(copied, x, 2), 3);
}

{
	const componentValue = parseComponentValue(tokenize({ css: 'foo(a b c)' }, { onParseError }));
	const a = componentValue.value[0];
	const x = parseComponentValue(tokenize({ css: 'x(y)' }, { onParseError }));
	const z = parseComponentValue(tokenize({ css: 'z' }, { onParseError }));
	const visited = [];

	componentValue.walk((entry, index) => {
		visited.push([index, entry.node.toString()]);

		if (entry.node === a) {
			entry.parent.value.splice(index, 1, x, z);
		}
	});

	assert.deepStrictEqual(visited, [
		[0, 'a'],
		[2, ' '],
		[3, 'b'],
		[4, ' '],
		[5, 'c'],
	]);
	assert.strictEqual(componentValue.toString(), 'foo(x(y)z b c)');
}

{
	const componentValue = parseComponentValue(tokenize({ css: 'foo(a b)' }, { onParseError }));
	const a = componentValue.value[0];
	const x = parseComponentValue(tokenize({ css: 'x(y)' }, { onParseError }));
	const visited = [];

	componentValue.walk((entry, index) => {
		visited.push([index, entry.node.toString()]);

		if (entry.node === a) {
			entry.parent.value.splice(index + 1, 0, x);
		}
	});

	assert.deepStrictEqual(visited, [
		[0, 'a'],
		[1, 'x(y)'],
		[0, 'y'],
		[2, ' '],
		[3, 'b'],
	]);
	assert.strictEqual(componentValue.toString(), 'foo(ax(y) b)');
}

{
	const componentValue = parseComponentValue(tokenize({ css: 'foo(a bar(b) c)' }, { onParseError }));
	const visited = [];

	componentValue.walk((entry) => {
		visited.push(entry.node.toString());

		if (entry.node.toString() === 'bar(b)') {
			return false;
		}
	});

	assert.deepStrictEqual(visited, ['a', ' ', 'bar(b)']);
}

{
	const componentValue = parseComponentValue(tokenize({ css: 'foo(a b)' }, { onParseError }));
	const seen = [];

	const result = forEach(componentValue.value, (entry, index) => {
		seen.push([index, entry.state]);
		entry.state.count++;

		if (entry.node.toString() === 'b') {
			return false;
		}
	}, { count: 0 });

	assert.strictEqual(result, false);
	assert.deepStrictEqual(seen, [
		[0, { count: 1 }],
		[1, { count: 1 }],
		[2, { count: 1 }],
	]);
}

{
	const componentValue = parseComponentValue(tokenize({ css: 'foo(a)' }, { onParseError }));
	const states = [];

	forEach(componentValue.value, (entry) => {
		states.push(entry.state);
	});

	assert.deepStrictEqual(states, [undefined]);
}

{
	const list = parseListOfComponentValues(tokenize({ css: 'a b c' }, { onParseError }));
	const visited = [];

	walk(list, (entry) => {
		visited.push(entry.node.toString());

		if (entry.node.toString() === 'b') {
			return false;
		}
	});

	assert.deepStrictEqual(visited, ['a', ' ', 'b']);
}

{
	const first = {
		walk() {
			return false;
		},
	};
	const second = parseComponentValue(tokenize({ css: 'b' }, { onParseError }));
	const visited = [];

	const result = walk([first, second], (entry) => {
		visited.push(entry.node);
	});

	assert.deepStrictEqual(visited, [first]);
	assert.strictEqual(result, undefined);
}

{
	const list = parseListOfComponentValues(tokenize({ css: 'foo(a) b' }, { onParseError }));
	const foo = list[0];
	const visited = [];

	walk(list, (entry, index) => {
		visited.push(entry.node.toString());

		if (entry.node === foo) {
			entry.parent.value.splice(index, 1);
		}
	});

	assert.deepStrictEqual(visited, ['foo(a)', ' ', 'b']);
}

{
	const list = parseListOfComponentValues(tokenize({ css: 'foo(a) b' }, { onParseError }));
	const foo = list[0];
	const x = parseComponentValue(tokenize({ css: 'x' }, { onParseError }));
	let moved = false;
	const visited = [];

	walk(list, (entry, index) => {
		visited.push(entry.node.toString());

		if (entry.node === foo && !moved) {
			moved = true;
			entry.parent.value.splice(index, 1, x, foo);
		}
	});

	assert.deepStrictEqual(visited, ['foo(a)', 'a', 'foo(a)', 'a', ' ', 'b']);
}

{
	let called = false;
	const result = forEach([], () => {
		called = true;
	});

	assert.strictEqual(called, false);
	assert.strictEqual(result, undefined);
}

{
	const list = Array.from({ length: 1001 }, () => ({}));
	const next = walkerIndexGenerator(list);
	const original = list[999];
	list[999] = {};

	assert.strictEqual(next(list, original, 999), 1000);
}

{
	const list = Array.from({ length: 1002 }, () => ({}));
	const next = walkerIndexGenerator(list);
	const original = list[1000];
	list[1000] = {};

	assert.throws(
		() => next(list, original, 1000),
		/Maximum number of component values in a list \(1000\) exceeded/,
	);
}
