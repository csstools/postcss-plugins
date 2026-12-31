import css from '@webref/css';
import fs from 'node:fs/promises';

const shorthands = new Map();
const logicalPropertyGroups = new Map();

const listedProperties = (await css.listAll()).properties;

for (const property of listedProperties) {
	if (property.name.startsWith('-webkit-')) {
		continue;
	}

	if (property.name.startsWith('-moz-')) {
		continue;
	}

	if (property.name.startsWith('-ms-')) {
		continue;
	}

	if (property.name.startsWith('-o-')) {
		continue;
	}

	if (property.name.startsWith('tbd-') || property.name.includes('-tbd-') || property.name.endsWith('-tbd')) {
		continue;
	}

	if (property.longhands?.length || property.resetLonghands?.length) {
		let list = shorthands.get(property.name) ?? new Set();

		if (property.longhands?.length) {
			property.longhands.forEach((x) => list.add(x));
		}

		if (property.resetLonghands?.length) {
			property.resetLonghands.forEach((x) => list.add(x));
		}

		shorthands.set(property.name, list);
	}

	if (property.logicalPropertyGroup) {
		let list = shorthands.get(property.logicalPropertyGroup) ?? new Set();

		list.add(property.name);

		shorthands.set(property.logicalPropertyGroup, list);

		let logicalGroup = logicalPropertyGroups.get(property.logicalPropertyGroup) ?? new Set();
		logicalGroup.add(property.name);
		logicalPropertyGroups.set(property.logicalPropertyGroup, logicalGroup);
	}
}

for (const [alias, target] of [
	['grid-row-gap', 'row-gap'],
	['grid-column-gap', 'column-gap'],
]) {
	const list = shorthands.get(alias) ?? new Set();
	list.add(target);
	shorthands.set(alias, list);
}

// Compensate for https://github.com/w3c/csswg-drafts/issues/15164 and the missing spatial longhands on the `inset` shorthand.
for (const [alias, target] of [
	['inset-top', 'top'],
	['inset-right', 'right'],
	['inset-bottom', 'bottom'],
	['inset-left', 'left'],
]) {
	shorthands.set(alias, new Set([target]));
	logicalPropertyGroups.get('inset')?.add(alias);
}

const inset = shorthands.get('inset') ?? new Set();
inset.add('inset-back');
inset.add('inset-front');
shorthands.set('inset', inset);

function flatten(x) {
	let didFlatten = false;

	for (const [shorthand, longhands] of x) {
		for (const longhand of longhands) {
			const deeper = x.get(longhand);
			if (deeper?.size) {
				const joined = new Set([...longhands, ...deeper]);
				if (!joined.isSubsetOf(longhands)) {
					didFlatten = true;

					x.set(shorthand, joined);
				}
			}
		}
	}

	if (didFlatten) {
		return flatten(x);
	}

	return x;
}

const output = [];
for (const [shorthand, longhands] of flatten(shorthands)) {
	output.push([
		shorthand,
		[...longhands],
	]);
}

await fs.writeFile(
	'./src/shorthands.ts',
	'export const shorthands = new Map(' + JSON.stringify(output, null, '\t') + ');\n');

await fs.writeFile(
	'./src/logical-property-groups.ts',
	'export const logicalPropertyGroups = new Map(' + JSON.stringify(
		[...logicalPropertyGroups].map(([group, properties]) => [group, [...properties]]),
		null,
		'\t',
	) + ');\n');
