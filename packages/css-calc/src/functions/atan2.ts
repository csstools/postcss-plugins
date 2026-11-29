import type { Calculation } from '../calculation';
import type { FunctionNode, TokenNode } from '@csstools/css-parser-algorithms';
import { isTokenDimension } from '@csstools/css-tokenizer';
import { convertUnit } from '../unit-conversions';
import { dimensionToCalculation } from './result-to-calculation';
import { isDimensionOrNumber, unitCanResolveToZero, twoOfSameNumeric } from '../util/kind-of-number';

export function solveATan2(atan2Node: FunctionNode, a: TokenNode, b: TokenNode): Calculation | -1 {
	const aToken = a.value;
	if (!isDimensionOrNumber(aToken)) {
		return -1;
	}

	const bToken = convertUnit(aToken, b.value);
	if (!twoOfSameNumeric(aToken, bToken)) {
		return -1;
	}

	if (
		(isTokenDimension(aToken) && aToken[4].value !== 0 && unitCanResolveToZero(aToken[4].unit)) ||
		(isTokenDimension(bToken) && bToken[4].value !== 0 && unitCanResolveToZero(bToken[4].unit))
	) {
		return -1;
	}

	const result = Math.atan2(aToken[4].value, bToken[4].value);

	return dimensionToCalculation(atan2Node, 'rad', result);
}
