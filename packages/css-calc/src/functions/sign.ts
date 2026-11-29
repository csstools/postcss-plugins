import type { Calculation } from '../calculation';
import type { FunctionNode, TokenNode } from '@csstools/css-parser-algorithms';
import { numberToCalculation } from './result-to-calculation';
import { isTokenDimension, isTokenNumeric, isTokenPercentage } from '@csstools/css-tokenizer';
import type { conversionOptions } from '../options';
import { unitCanResolveToZero } from '../util/kind-of-number';

export function solveSign(signNode: FunctionNode, a: TokenNode, options: conversionOptions): Calculation | -1 {
	const aToken = a.value;
	if (!isTokenNumeric(aToken)) {
		return -1;
	}

	if (isTokenDimension(aToken) && aToken[4].value !== 0 && unitCanResolveToZero(aToken[4].unit)) {
		return -1;
	}

	// NaN is infectious, forcing the function to return NaN if any argument calculation is NaN.
	if (Number.isNaN(aToken[4].value)) {
		return numberToCalculation(signNode, Number.NaN);
	}

	if (!options.rawPercentages && isTokenPercentage(aToken)) {
		return -1;
	}

	const result = Math.sign(aToken[4].value);

	return numberToCalculation(signNode, result);
}
