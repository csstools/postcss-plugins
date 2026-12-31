import { calcFromComponentValues, mathFunctionNames } from '@csstools/css-calc';
import type { ComponentValue} from '@csstools/css-parser-algorithms';
import { isFunctionNode, isTokenNode } from '@csstools/css-parser-algorithms';
import type { CSSToken} from '@csstools/css-tokenizer';
import { NumberType, TokenType, isTokenDimension, isTokenNumber, isTokenNumeric } from '@csstools/css-tokenizer';
import type { MediaFeature, MediaFeatureComparison, MediaFeatureValue} from '@csstools/media-query-list-parser';
import { invertComparison, matchesRatio, matchesRatioExactly, MediaFeatureEQ, MediaFeatureGT, MediaFeatureLT, newMediaFeaturePlain } from '@csstools/media-query-list-parser';

const unitsForFeature: Record<string, string | undefined> = {
	'width': 'px',
	'height': 'px',
	'device-width': 'px',
	'device-height': 'px',
	'aspect-ratio': '',
	'device-aspect-ratio': '',
	'color': '',
	'color-index': '',
	'monochrome': '',
	'resolution': 'dpi',
};

const integerFeatures: Record<string, boolean> = {
	'width': false,
	'height': false,
	'device-width': false,
	'device-height': false,
	'aspect-ratio': false,
	'device-aspect-ratio': false,
	'color': true,
	'color-index': true,
	'monochrome': true,
	'resolution': false,
};

function featureNamePrefix(operator: MediaFeatureComparison): 'max-' | 'min-' | '' {
	if (operator === MediaFeatureLT.LT || operator === MediaFeatureLT.LT_OR_EQ) {
		return 'max-';
	}

	if (operator === MediaFeatureGT.GT || operator === MediaFeatureGT.GT_OR_EQ) {
		return 'min-';
	}

	return '';
}

const power = {
	'>': 1,
	'<': -1,
};

const step = .001; // smallest even number that won’t break complex queries (1in = 96px)
const pixelStep = .02; // smallest step that will work in older Safari

const lengthUnits = new Set([
	'cap', 'ch', 'cm', 'cqb', 'cqh', 'cqi', 'cqmax', 'cqmin', 'cqw',
	'dvb', 'dvh', 'dvi', 'dvmax', 'dvmin', 'dvw',
	'em', 'ex', 'ic', 'in', 'lh',
	'lvb', 'lvh', 'lvi', 'lvmax', 'lvmin', 'lvw',
	'mm', 'pc', 'pt', 'px', 'q',
	'rcap', 'rch', 'rem', 'rex', 'ric', 'rlh',
	'svb', 'svh', 'svi', 'svmax', 'svmin', 'svw',
	'vb', 'vh', 'vi', 'vmax', 'vmin', 'vw',
]);

const resolutionUnits = new Set(['dpcm', 'dpi', 'dppx', 'x']);

function canonicalZeroUnit(featureUnit: string | undefined, unit: string): string | undefined {
	const normalizedUnit = unit.toLowerCase();

	if (featureUnit === 'px' && lengthUnits.has(normalizedUnit)) {
		return 'px';
	}

	if (featureUnit === 'dpi' && resolutionUnits.has(normalizedUnit)) {
		return 'dpi';
	}
}

const ratioStep = .00001; // smallest step for ratios, while keeping scaled values as six digit integers
const maxRatioComponent = 1000000; // keeps scaled values within the precision of older browsers

function ratioComponentValue(componentValue: ComponentValue): number | undefined {
	if (isTokenNode(componentValue) && isTokenNumber(componentValue.value)) {
		return componentValue.value[4].value;
	}

	if (isFunctionNode(componentValue) && mathFunctionNames.has(componentValue.getName().toLowerCase())) {
		const [[result]] = calcFromComponentValues([[componentValue]], { precision: 5, toCanonicalUnits: true });
		if (result && isTokenNode(result) && isTokenNumber(result.value) && Number.isInteger(result.value[4].value)) {
			return result.value[4].value;
		}
	}
}

function decimalScale(value: number): number {
	for (let scale = 1; scale <= 1000000; scale *= 10) {
		const scaled = value * scale;
		if (Math.abs(scaled - Math.round(scaled)) < 1e-9) {
			return scale;
		}
	}

	return 1000000;
}

function scaledRatio(numerator: number, denominator: number, direction: number): { numerator: number; denominator: number } | undefined {
	if (!Number.isFinite(numerator) || !Number.isFinite(denominator) || numerator < 0 || denominator <= 0) {
		return;
	}

	const scale = Math.max(decimalScale(numerator), decimalScale(denominator));
	const scaledNumerator = Math.round(numerator * scale);
	const scaledDenominator = Math.round(denominator * scale);

	if (
		scaledNumerator < 0 ||
		scaledDenominator <= 0 ||
		Math.max(scaledNumerator, scaledDenominator) >= maxRatioComponent
	) {
		return;
	}

	const targetGap = Math.min(step / denominator, ratioStep);
	const maxMultiplier = Math.floor((maxRatioComponent - 1) / Math.max(scaledNumerator, scaledDenominator));
	const multiplier = Math.min(
		Math.max(1, Math.ceil(1 / (scaledDenominator * targetGap))),
		maxMultiplier,
	);

	if (multiplier < 1) {
		return;
	}

	const scaled = {
		numerator: scaledNumerator * multiplier + direction,
		denominator: scaledDenominator * multiplier,
	};

	if (Math.abs(scaled.numerator) >= maxRatioComponent || scaled.denominator >= maxRatioComponent) {
		return;
	}

	return scaled;
}

function numberToken(value: number): CSSToken {
	return [TokenType.Number, value.toString(), -1, -1, { value, type: NumberType.Integer }];
}

export function transformSingleNameValuePair(name: string, operator: MediaFeatureComparison, value: MediaFeatureValue, nameBeforeValue: boolean): MediaFeature | undefined {
	let tokensBefore: Array<CSSToken> = value.before;
	let tokensAfter: Array<CSSToken> = value.after;
	if (!nameBeforeValue) {
		tokensBefore = value.after;
		tokensAfter = value.before;
	}

	if (!nameBeforeValue) {
		const invertedOperator = invertComparison(operator);
		if (invertedOperator === false) {
			return;
		}

		operator = invertedOperator;
	}

	if (operator === MediaFeatureEQ.EQ || operator === MediaFeatureLT.LT_OR_EQ || operator === MediaFeatureGT.GT_OR_EQ) {
		if (Array.isArray(value.value)) {
			return newMediaFeaturePlain(
				featureNamePrefix(operator) + name,
				...tokensBefore,
				...value.value.flatMap(x => x.tokens()),
				...tokensAfter,
			);
		} else {
			return newMediaFeaturePlain(
				featureNamePrefix(operator) + name,
				...tokensBefore,
				...value.value.tokens(),
				...tokensAfter,
			);
		}
	}

	let isRatio = false;
	let valueNode: ComponentValue | undefined;
	let valueRemainder: Array<CSSToken>;

	if (Array.isArray(value.value)) {
		if (!matchesRatioExactly(value.value)) {
			return;
		}

		if (name !== 'aspect-ratio' && name !== 'device-aspect-ratio') {
			return;
		}

		const ratioValues = matchesRatio(value.value);
		if (ratioValues === -1) {
			return;
		}

		const numeratorComponent = value.value[ratioValues[0]];
		const denominatorComponent = value.value[ratioValues[1]];
		const numeratorValue = ratioComponentValue(numeratorComponent);
		const denominatorValue = ratioComponentValue(denominatorComponent);

		if (typeof numeratorValue === 'undefined' || typeof denominatorValue === 'undefined') {
			return;
		}

		if (denominatorValue > 0) {
			const scaled = scaledRatio(numeratorValue, denominatorValue, power[operator]);
			if (!scaled) {
				return;
			}

			const ratioTokens: Array<CSSToken> = [];
			value.value.forEach((componentValue, index) => {
				if (index === ratioValues[0]) {
					ratioTokens.push(numberToken(scaled.numerator));
				} else if (index === ratioValues[1]) {
					ratioTokens.push(numberToken(scaled.denominator));
				} else {
					ratioTokens.push(...componentValue.tokens());
				}
			});

			return newMediaFeaturePlain(
				featureNamePrefix(operator) + name,
				...tokensBefore,
				...ratioTokens,
				...tokensAfter,
			);
		}

		if (denominatorValue === 0) {
			if (numeratorValue < 0) {
				return;
			}

			return newMediaFeaturePlain(
				featureNamePrefix(operator) + name,
				...tokensBefore,
				numberToken(numeratorValue === 0 ? power[operator] : 1),
				...value.value.slice(ratioValues[0] + 1).flatMap(x => x.tokens()),
				...tokensAfter,
			);
		}

		// Keep the existing behavior for a negative denominator.
		isRatio = true;
		valueNode = numeratorComponent;
		valueRemainder = [
			...value.value.slice(ratioValues[0] + 1).flatMap(x => x.tokens()),
		];
	} else {
		valueNode = value.value;
		valueRemainder = [];

		if (name === 'aspect-ratio' || name === 'device-aspect-ratio') {
			const numeratorValue = typeof valueNode === 'undefined' ? undefined : ratioComponentValue(valueNode);
			const scaled = typeof numeratorValue === 'undefined' ? undefined : scaledRatio(numeratorValue, 1, power[operator]);

			if (!scaled) {
				return;
			}

			return newMediaFeaturePlain(
				featureNamePrefix(operator) + name,
				...tokensBefore,
				numberToken(scaled.numerator),
				[TokenType.Delim, '/', -1, -1, { value: '/' }],
				numberToken(scaled.denominator),
				...tokensAfter,
			);
		}
	}

	const featureUnit: string | undefined = unitsForFeature[name.toLowerCase()];

	// 1. If the value is a calc() function, try to evaluate it.
	if (isFunctionNode(valueNode)) {
		const functionName = valueNode.getName().toLowerCase();
		if (mathFunctionNames.has(functionName) || functionName === 'env') {
			const [[result]] = calcFromComponentValues([[valueNode]], { precision: 5, toCanonicalUnits: true });

			if (
				result &&
				isTokenNode(result) &&
				isTokenNumber(result.value) &&
				typeof featureUnit !== 'undefined' &&
				featureUnit !== ''
			) {
				// A unit-less result is not valid for a dimension feature.
				return;
			}

			if (
				result &&
				isTokenNode(result) &&
				isTokenNumeric(result.value) &&
				Number.isInteger(result.value[4].value)
			) {
				// 1.a. If the result is an integer it is safe to use the result as the value and proceed as if there was no calc() function.

				valueNode = result;
			} else {
				// 1.b. If the result is not an integer, it is not safe to use the result as the value.
				// Wrap the value in an additional calc() function and adjust with the appropriate step.

				let valueToken: CSSToken;

				if (typeof featureUnit !== 'undefined') {
					const tokenValue = power[operator] * (featureUnit === 'px' ? pixelStep : step);

					valueToken = [TokenType.Dimension, `${tokenValue.toString()}${featureUnit}`, -1, -1, { value: tokenValue, unit: featureUnit, type: NumberType.Integer }];
				} else if (integerFeatures[name] === true) {
					const tokenValue = power[operator];

					valueToken = [TokenType.Number, tokenValue.toString(), -1, -1, { value: tokenValue, type: NumberType.Integer }];
				} else if (isRatio) {
					const tokenValue = power[operator] * step;

					valueToken = [TokenType.Number, tokenValue.toString(), -1, -1, { value: tokenValue, type: NumberType.Integer }];
				} else {
					const tokenValue = power[operator];

					valueToken = [TokenType.Number, tokenValue.toString(), -1, -1, { value: tokenValue, type: NumberType.Integer }];
				}

				// 1.c. return a new media feature with the adjusted value.
				return newMediaFeaturePlain(
					featureNamePrefix(operator) + name,
					...tokensBefore,
					[TokenType.Function, 'calc(', -1, -1, { value: 'calc(' }],
					[TokenType.OpenParen, '(', -1, -1, undefined],
					...valueNode.tokens().slice(1),
					[TokenType.Whitespace, ' ', -1, -1, undefined],
					[TokenType.Delim, '+', -1, -1, { value: '+' }],
					[TokenType.Whitespace, ' ', -1, -1, undefined],
					valueToken,
					[TokenType.CloseParen, ')', -1, -1, undefined],
					...valueRemainder,
					...tokensAfter,
				);
			}
		}
	}

	// 2. If the value is not a single token, return.
	if (!isTokenNode(valueNode)) {
		return;
	}

	// 3. The value is a single token.
	// Adjust the value by the appropriate step and return a new media feature with the adjusted value.

	let token = valueNode.value;
	let tokenValue: number;
	let tokenUnit = '';

	if (isTokenNumber(token) && token[4].value === 0 && integerFeatures[name] === true) {
		// Integer features:
		// - convert to "1" or "-1"
		tokenValue = power[operator];
		tokenUnit = '';
	} else if (typeof featureUnit !== 'undefined' && isTokenNumber(token) && token[4].value === 0) {
		// unit-less zero for dimension features:
		// - resolution does not accept a unit-less zero
		// - convert to the smallest step for the feature
		if (name === 'resolution') {
			return;
		}

		tokenValue = power[operator] * (featureUnit === 'px' ? pixelStep : step);
		tokenUnit = featureUnit;
	} else if (isTokenNumber(token) && token[4].value === 0) {
		// unit-less zero for number features:
		// - convert to "1" or "-1"
		tokenValue = power[operator];
		tokenUnit = '';
	} else if (isTokenDimension(token) && token[4].value === 0) {
		// Zero values:
		// - convert to the smallest step in the feature unit
		// - this avoids viewport units that resolve to zero and units that round to zero
		const zeroUnit = canonicalZeroUnit(featureUnit, token[4].unit);
		if (!zeroUnit) {
			return;
		}

		tokenValue = power[operator] * (zeroUnit === 'px' ? pixelStep : step);
		tokenUnit = zeroUnit;
	} else if (isTokenNumber(token) && integerFeatures[name] === true) {
		// Integer features
		// - add "+step" or "-step"
		tokenValue = token[4].value + power[operator];
	} else if (isTokenDimension(token) && token[4].unit === 'px' && token[4].type === NumberType.Integer) {
		// Pixel values
		// - add "+1" or "-1"
		tokenValue = Number(Math.round(Number(token[4].value + pixelStep * power[operator] + 'e6')) + 'e-6');
	} else if (isTokenDimension(token) || isTokenNumber(token)) {
		// Float or non-pixel values
		// - add "+step" or "-step"
		tokenValue = Number(Math.round(Number(token[4].value + step * power[operator] + 'e6')) + 'e-6');
	} else {
		return;
	}

	if (tokenUnit) {
		token = [
			TokenType.Dimension,
			token[1],
			token[2],
			token[3],
			{
				value: token[4].value,
				unit: tokenUnit,
				type: token[4].type,
			},
		];
	}

	token[4].value = tokenValue;
	if (isTokenDimension(token)) {
		token[1] = token[4].value.toString() + token[4].unit;
	} else {
		token[1] = token[4].value.toString();
	}

	return newMediaFeaturePlain(
		featureNamePrefix(operator) + name,
		...tokensBefore,
		token,
		...valueRemainder,
		...tokensAfter,
	);
}
