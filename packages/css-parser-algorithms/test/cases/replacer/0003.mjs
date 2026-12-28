import { tokenize } from '@csstools/css-tokenizer';
import assert from 'node:assert';
import {
	parseComponentValue,
	parseCommaSeparatedListOfComponentValues,
	replaceComponentValues,
	stringify,
} from '@csstools/css-parser-algorithms';

const onParseError = (err) => {
	throw err;
};

{
	const lists = parseCommaSeparatedListOfComponentValues(tokenize({ css: 'foo(bar(baz))' }, { onParseError }));
	const foo = lists[0][0];
	const bar = foo.value[0];
	const baz = bar.value[0];
	const visited = [];

	const result = replaceComponentValues(lists, (node) => {
		visited.push(node.toString());

		if (node === bar) {
			return bar;
		}

		if (node === baz) {
			return parseComponentValue(tokenize({ css: 'qux' }, { onParseError }));
		}
	});

	assert.deepStrictEqual(visited, ['foo(bar(baz))', 'bar(baz)', 'baz']);
	assert.strictEqual(stringify(result), 'foo(bar(qux))');
}

{
	const lists = parseCommaSeparatedListOfComponentValues(tokenize({ css: 'a(b(c))' }, { onParseError }));
	const a = lists[0][0];
	const b = a.value[0];
	const visited = [];

	const result = replaceComponentValues(lists, (node) => {
		visited.push(node.toString());

		if (node === b) {
			return parseComponentValue(tokenize({ css: 'x(y)' }, { onParseError }));
		}
	});

	assert.deepStrictEqual(visited, ['a(b(c))', 'b(c)']);
	assert.strictEqual(stringify(result), 'a(x(y))');
}

{
	const lists = parseCommaSeparatedListOfComponentValues(tokenize({ css: 'a(b(c))' }, { onParseError }));
	const a = lists[0][0];
	const b = a.value[0];
	const c = b.value[0];
	const replacement = parseComponentValue(tokenize({ css: 'x' }, { onParseError }));
	let replacedB = false;
	const visited = [];

	const result = replaceComponentValues(lists, (node) => {
		visited.push(node.toString());

		if (node === b && !replacedB) {
			replacedB = true;
			return [replacement, b];
		}

		if (node === c) {
			return parseComponentValue(tokenize({ css: 'd' }, { onParseError }));
		}
	});

	assert.deepStrictEqual(visited, ['a(b(c))', 'b(c)', 'c', 'b(d)', 'd']);
	assert.strictEqual(stringify(result), 'a(xb(d))');
}

{
	const lists = parseCommaSeparatedListOfComponentValues(tokenize({ css: 'a(b(c))' }, { onParseError }));
	const a = lists[0][0];
	const b = a.value[0];
	const c = b.value[0];
	const visited = [];

	const result = replaceComponentValues(lists, (node) => {
		visited.push(node.toString());

		if (node === b) {
			return [b];
		}

		if (node === c) {
			return parseComponentValue(tokenize({ css: 'd' }, { onParseError }));
		}
	});

	assert.deepStrictEqual(visited, ['a(b(c))', 'b(c)', 'c']);
	assert.strictEqual(stringify(result), 'a(b(d))');
}

{
	const lists = parseCommaSeparatedListOfComponentValues(tokenize({ css: 'a b c' }, { onParseError }));
	const b = lists[0][2];
	const visited = [];

	const result = replaceComponentValues(lists, (node) => {
		visited.push(node.toString());

		if (node === b) {
			return [];
		}
	});

	assert.deepStrictEqual(visited, ['a', ' ', 'b', ' ', 'c']);
	assert.strictEqual(stringify(result), 'a  c');
}

{
	const lists = parseCommaSeparatedListOfComponentValues(tokenize({ css: 'foo(a bar(b) c)' }, { onParseError }));
	const foo = lists[0][0];
	const bar = foo.value[2];
	const visited = [];

	const result = replaceComponentValues(lists, (node) => {
		visited.push(node.toString());

		if (node === bar) {
			return [];
		}
	});

	assert.deepStrictEqual(visited, ['foo(a bar(b) c)', 'a', ' ', 'bar(b)', ' ', 'c']);
	assert.strictEqual(stringify(result), 'foo(a  c)');
}

{
	const lists = parseCommaSeparatedListOfComponentValues(tokenize({ css: 'a(b)' }, { onParseError }));
	const a = lists[0][0];
	const b = a.value[0];
	const visited = [];

	const result = replaceComponentValues(lists, (node) => {
		visited.push(node.toString());

		if (node === b) {
			return [
				parseComponentValue(tokenize({ css: 'x(y)' }, { onParseError })),
				parseComponentValue(tokenize({ css: 'z(w)' }, { onParseError })),
			];
		}
	});

	assert.deepStrictEqual(visited, ['a(b)', 'b']);
	assert.strictEqual(stringify(result), 'a(x(y)z(w))');
}

{
	const lists = parseCommaSeparatedListOfComponentValues(tokenize({ css: 'a(b) c' }, { onParseError }));
	const firstList = lists[0];
	const a = firstList[0];
	const inner = a.value;
	const b = inner[0];

	const result = replaceComponentValues(lists, (node) => {
		if (node === b) {
			return parseComponentValue(tokenize({ css: 'z' }, { onParseError }));
		}
	});

	assert.strictEqual(result, lists);
	assert.strictEqual(result[0], firstList);
	assert.strictEqual(a.value, inner);
	assert.strictEqual(stringify(result), 'a(z) c');
}

{
	const child = parseComponentValue(tokenize({ css: 'x' }, { onParseError }));
	const replacement = parseComponentValue(tokenize({ css: 'y' }, { onParseError }));
	const childList = [child];
	const visited = [];
	const customNode = {
		walk(cb) {
			cb({ node: child, parent: { value: childList } }, '0');
		},
	};

	const result = replaceComponentValues([[customNode]], (node) => {
		visited.push(node);

		if (node === child) {
			return replacement;
		}
	});

	assert.strictEqual(visited.length, 1);
	assert.strictEqual(visited[0], customNode);
	assert.deepStrictEqual(childList, [child]);
	assert.strictEqual(result.length, 1);
	assert.strictEqual(result[0].length, 1);
	assert.strictEqual(result[0][0], customNode);
}
