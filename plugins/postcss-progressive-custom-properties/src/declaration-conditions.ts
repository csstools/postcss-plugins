import type { Declaration } from 'postcss';
import { conditionsFromValue } from './conditions-from-values';

export function normalizedPropertyName(declaration: Declaration): string {
	return declaration.variable ? declaration.prop : declaration.prop.toLowerCase();
}

export function conditionsForDeclaration(declaration: Declaration, mustContainVariable: boolean): Array<string> {
	const value = declaration.value;
	if (value.toLowerCase() === 'initial' || value.trim() === '') {
		return [];
	}

	if (mustContainVariable && !value.toLowerCase().includes('var(')) {
		return [];
	}

	return conditionsFromValue(declaration, mustContainVariable);
}
