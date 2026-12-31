import type { Declaration, Result } from 'postcss';
import valueParser from 'postcss-value-parser';

export function onCSSDeclaration(decl: Declaration, result: Result , options: { preserve: boolean }): void {
	// alignment
	const alignment = decl.prop.match(PLACE_MATCH_REGEX)?.[1].toLowerCase();
	if (!alignment) {
		return;
	}

	// value ast and child nodes
	let value;

	try {
		value = valueParser(decl.value);
	} catch {
		decl.warn(
			result,
			`Failed to parse value '${decl.value}'. Leaving the original value intact.`,
		);
	}

	if (typeof value === 'undefined') {
		return;
	}

	let alignmentValues: Array<string>;

	if (!value.nodes.length) {
		alignmentValues = [valueParser.stringify(value.nodes)];
	} else {
		alignmentValues = value.nodes.filter((node) => {
			return node.type === 'word' || node.type === 'function';
		}).map((node) => {
			return valueParser.stringify(node);
		});
	}

	const [alignValue, justifyValue] = splitPlaceValues(alignment, alignmentValues);

	// Insert as a batch: resolving the reference index for every single
	// insertion is quadratic for a rule with many declarations.
	decl.before([
		decl.clone({
			prop: `align-${alignment}`,
			value: alignValue,
		}),
		decl.clone({
			prop: `justify-${alignment}`,
			value: justifyValue,
		}),
	]);

	// conditionally remove place-[alignment]
	if (!options.preserve) {
		decl.remove();
	}
}

function splitPlaceValues(alignment: string, values: Array<string>): [string, string] {
	const first = takeAlignmentValue(values, 0, false);
	if (!first) {
		return ['', ''];
	}

	const second = takeAlignmentValue(values, first.nextIndex, alignment === 'items');
	if (second) {
		return [first.value, second.value];
	}

	if (
		alignment === 'content' &&
		(
			first.value.toLowerCase() === 'baseline' ||
			/^(?:first|last) baseline$/i.test(first.value)
		)
	) {
		return [first.value, 'start'];
	}

	return [first.value, first.value];
}

function takeAlignmentValue(values: Array<string>, startIndex: number, allowLegacy: boolean): { value: string, nextIndex: number } | null {
	const first = values[startIndex];
	if (first === undefined) {
		return null;
	}

	const firstLowerCase = first.toLowerCase();

	if ((firstLowerCase === 'first' || firstLowerCase === 'last') && values[startIndex + 1]?.toLowerCase() === 'baseline') {
		return {
			value: `${first} ${values[startIndex + 1]}`,
			nextIndex: startIndex + 2,
		};
	}

	if (firstLowerCase === 'safe' || firstLowerCase === 'unsafe') {
		const next = values[startIndex + 1];
		if (next !== undefined) {
			return {
				value: `${first} ${next}`,
				nextIndex: startIndex + 2,
			};
		}
	}

	if (allowLegacy && firstLowerCase === 'legacy') {
		const next = values[startIndex + 1];
		const nextLowerCase = next?.toLowerCase();
		if (nextLowerCase === 'left' || nextLowerCase === 'right' || nextLowerCase === 'center') {
			return {
				value: `${first} ${next}`,
				nextIndex: startIndex + 2,
			};
		}
	}

	return {
		value: first,
		nextIndex: startIndex + 1,
	};
}

export const PLACE_MATCH_REGEX = /^place-(content|items|self)/i;
