import type { Declaration } from 'postcss';
import valueParser from 'postcss-value-parser';
import { doublePositionGradients } from './custom/double-position-gradients';
import { matchers } from './matchers';
import { matches } from './match';


export function conditionsFromValue(declaration: Declaration, mustContainVariable = false): Array<string> {
	const value = declaration.value;
	const lowerCaseValue = value.toLowerCase();
	const declarationProperty = declaration.prop.toLowerCase();
	const supportConditions: Array<string> = [];

	const relevantMatchers = matchers.filter((matcher) => {
		return lowerCaseValue.includes(matcher.sniff.toLowerCase()) && (matcher.only_on_property?.toLowerCase() ?? declarationProperty) === declarationProperty;
	});

	let hasVariable = false;

	try {
		const ast = valueParser(value);
		ast.walk((node) => {
			if (node.type === 'function' && node.value.toLowerCase() === 'var') {
				hasVariable = true;
			}

			try {
				const dimension = valueParser.unit(node.value);
				if (dimension !== false) {
					// @ts-expect-error We need to extend this type.
					node['dimension'] = dimension;
				}
			} catch { } // eslint-disable-line no-empty

			for (let i = 0; i < relevantMatchers.length; i++) {
				const propertyValueMatcher = relevantMatchers[i];

				for (let j = 0; j < propertyValueMatcher.matchers.length; j++) {
					const matcherAST = propertyValueMatcher.matchers[j];
					// Matchers are ordered from most specific to least.
					// Only one needs to match.
					if (matches(matcherAST, node)) {
						supportConditions.push(`(${propertyValueMatcher.property}: ${propertyValueMatcher.supports})`);
						return;
					}
				}
			}

			supportConditions.push(...doublePositionGradients(node));
		});
	} catch {
		/* ignore */
	}

	if (mustContainVariable && !hasVariable) {
		return [];
	}

	return Array.from(new Set(supportConditions)).sort();
}
