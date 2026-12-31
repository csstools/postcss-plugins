import type { AtRule, Declaration, Document, Helpers } from 'postcss';
import valueParser from 'postcss-value-parser';
import { IS_SUPPORTS_REGEX } from './at-rule-names';
import { conditionsForDeclaration, normalizedPropertyName } from './declaration-conditions';

const MAX_BRANCH_CONDITION_COUNT = 2;

type Postcss = Helpers['postcss'];
const SUBSTITUTION_FUNCTION_NAMES = new Set(['var', 'env', 'attr', 'if', 'random', 'sibling-index', 'sibling-count']);

type KeyframesDeclarationDetails = {
	conditionIndex: number | undefined,
	conditionParameters: string,
	declaration: Declaration,
};

type KeyframesData = {
	conditions: Array<string>,
	declarations: Array<Declaration>,
	details: Array<KeyframesDeclarationDetails>,
};

type KeyframesHelperGroup = {
	rootDeclarations: Array<Declaration>,
	universalDeclarations: Array<Declaration>,
};

function hasSupportsAncestor(atRule: AtRule, conditions: Array<string>): boolean {
	const conditionSet = new Set(conditions);
	const andParameters = conditions.join(' and ');
	const orParameters = conditions.join(' or ');
	let parent: typeof atRule.parent | Document = atRule.parent;
	while (parent) {
		if (parent.type === 'atrule' && IS_SUPPORTS_REGEX.test(parent.name)) {
			const parameters = parent.params.trim();
			if (conditionSet.has(parameters) || parameters === andParameters || parameters === orParameters) {
				return true;
			}
		}
		parent = parent.parent;
	}
	return false;
}

function stringHash(value: string): string {
	let hash = 5381;
	for (let index = 0; index < value.length; index++) {
		hash = ((hash << 5) + hash + value.charCodeAt(index)) | 0;
	}
	return (hash >>> 0).toString(36);
}

function valueContainsSubstitutionFunction(value: string): boolean {
	let contains = false;
	try {
		valueParser(value).walk((node) => {
			if (node.type === 'function' && SUBSTITUTION_FUNCTION_NAMES.has(node.value.toLowerCase())) {
				contains = true;
			}
		});
	} catch {
		return true;
	}
	return contains;
}

function collectKeyframesData(atRule: AtRule): KeyframesData {
	const propertyNames = new Set<string>();
	const conditions: Array<string> = [];
	const conditionIndices = new Map<string, number>();
	const declarations: Array<Declaration> = [];
	const details: Array<KeyframesDeclarationDetails> = [];

	atRule.walkDecls((declaration) => {
		declarations.push(declaration);
		const propertyName = normalizedPropertyName(declaration);
		const isFirstDeclaration = !propertyNames.has(propertyName);
		if (isFirstDeclaration) {
			propertyNames.add(propertyName);
		}

		let conditionIndex: number | undefined;
		let conditionParameters = '';
		if (!isFirstDeclaration) {
			const declarationConditions = conditionsForDeclaration(declaration, !declaration.variable);
			conditionParameters = declarationConditions.join(' and ');
			if (conditionParameters) {
				conditionIndex = conditionIndices.get(conditionParameters);
				if (conditionIndex === undefined) {
					conditionIndex = conditions.length;
					conditions.push(conditionParameters);
					conditionIndices.set(conditionParameters, conditionIndex);
				}
			}
		}

		details.push({
			conditionIndex,
			conditionParameters,
			declaration,
		});
	});

	return { conditions, declarations, details };
}

function collectConditionSubsets(conditionCount: number): Array<Array<number>> {
	const subsets: Array<Array<number>> = [];

	const collect = (start: number, size: number, current: Array<number>): void => {
		if (current.length === size) {
			subsets.push([...current]);
			return;
		}

		for (let index = start; index < conditionCount; index++) {
			current.push(index);
			collect(index + 1, size, current);
			current.pop();
		}
	};

	for (let size = 1; size <= conditionCount; size++) {
		collect(0, size, []);
	}

	return subsets;
}

function transformWithBranches(atRule: AtRule, data: KeyframesData, postcss: Postcss): void {
	const atRuleClone = atRule.clone();
	for (const detail of data.details) {
		if (detail.conditionIndex !== undefined) {
			detail.declaration.remove();
		}
	}

	const supportRules: Array<AtRule> = [];
	for (const subset of collectConditionSubsets(data.conditions.length)) {
		const subsetIndices = new Set(subset);
		const branchClone = atRuleClone.clone();
		const branchDeclarations: Array<Declaration> = [];
		branchClone.walkDecls((declaration) => {
			branchDeclarations.push(declaration);
		});

		for (let index = 0; index < branchDeclarations.length; index++) {
			const detail = data.details[index];
			if (detail.conditionIndex !== undefined && !subsetIndices.has(detail.conditionIndex)) {
				branchDeclarations[index].remove();
			}
		}

		const supportsRule = postcss.atRule({
			name: 'supports',
			params: subset.map((index) => data.conditions[index]).join(' and '),
			source: atRule.source,
		});
		supportsRule.append(branchClone);
		supportRules.push(supportsRule);
	}

	if (supportRules.length) {
		atRule.after(supportRules);
	}
}

function transformWithHelpers(
	atRule: AtRule,
	data: KeyframesData,
	postcss: Postcss,
): void {
	const detailsByDeclaration = new Map<Declaration, KeyframesDeclarationDetails>();
	for (const detail of data.details) {
		detailsByDeclaration.set(detail.declaration, detail);
	}

	const helperAtRule = atRule.clone();
	const helperGroups = new Map<string, KeyframesHelperGroup>();
	const helperNames = new Map<string, string>();
	const keyframesHash = stringHash(atRule.toString());
	let helperIndex = 0;

	const originalChildren = atRule.nodes || [];
	const helperChildren = helperAtRule.nodes || [];
	for (let childIndex = 0; childIndex < originalChildren.length; childIndex++) {
		const child = originalChildren[childIndex];
		if (child.type !== 'rule') {
			continue;
		}

		const helperChild = helperChildren[childIndex];
		if (!helperChild || helperChild.type !== 'rule') {
			continue;
		}

		const effectiveValues = new Map<string, string>();
		const childNodes = child.nodes || [];
		const helperChildNodes = helperChild.nodes || [];
		for (let nodeIndex = 0; nodeIndex < childNodes.length; nodeIndex++) {
			const declaration = childNodes[nodeIndex];
			if (declaration.type !== 'decl') {
				continue;
			}

			const detail = detailsByDeclaration.get(declaration);
			const helperDeclarationNode = helperChildNodes[nodeIndex];
			if (!detail || !helperDeclarationNode || helperDeclarationNode.type !== 'decl') {
				continue;
			}

			const propertyName = normalizedPropertyName(declaration);
			if (detail.conditionIndex === undefined) {
				effectiveValues.set(propertyName, declaration.value);
				continue;
			}

			const originalValue = helperDeclarationNode.value;
			const helperKey = `${detail.conditionParameters}\n${originalValue}`;
			let helperName = helperNames.get(helperKey);
			if (!helperName) {
				helperName = `--csstools-keyframes-${keyframesHash}-${helperIndex++}`;
				helperNames.set(helperKey, helperName);

				const helperDeclaration = helperDeclarationNode.clone({
					important: false,
					prop: helperName,
					value: originalValue,
				});
				helperDeclaration.raws.value = undefined;

				let helperGroup = helperGroups.get(detail.conditionParameters);
				if (!helperGroup) {
					helperGroup = {
						rootDeclarations: [],
						universalDeclarations: [],
					};
					helperGroups.set(detail.conditionParameters, helperGroup);
				}

				if (valueContainsSubstitutionFunction(originalValue)) {
					helperGroup.universalDeclarations.push(helperDeclaration);
				} else {
					helperGroup.rootDeclarations.push(helperDeclaration);
				}
			}

			const previousExpression = effectiveValues.get(propertyName);
			const expression = previousExpression === undefined ? `var(${helperName})` : `var(${helperName}, ${previousExpression})`;
			helperDeclarationNode.value = expression;
			helperDeclarationNode.raws.value = undefined;
			effectiveValues.set(propertyName, expression);
		}
	}

	if (!helperGroups.size) {
		return;
	}

	for (const detail of data.details) {
		if (detail.conditionIndex !== undefined) {
			detail.declaration.remove();
		}
	}

	const helperRules: Array<AtRule> = [];
	for (const [conditionParameters, helperGroup] of helperGroups) {
		const supportsRule = postcss.atRule({
			name: 'supports',
			params: conditionParameters,
			source: atRule.source,
		});

		if (helperGroup.rootDeclarations.length) {
			const rootRule = postcss.rule({
				selector: ':root',
				source: atRule.source,
			});
			for (const declaration of helperGroup.rootDeclarations) {
				rootRule.append(declaration);
			}
			supportsRule.append(rootRule);

			const hostRule = postcss.rule({
				selector: ':host',
				source: atRule.source,
			});
			for (const declaration of helperGroup.rootDeclarations) {
				hostRule.append(declaration.clone());
			}
			supportsRule.append(hostRule);
		}

		if (helperGroup.universalDeclarations.length) {
			const universalRule = postcss.rule({
				selector: '*',
				source: atRule.source,
			});
			for (const declaration of helperGroup.universalDeclarations) {
				universalRule.append(declaration);
			}
			supportsRule.append(universalRule);
		}

		helperRules.push(supportsRule);
	}

	atRule.before(helperRules);

	const keyframesSupportsRule = postcss.atRule({
		name: 'supports',
		params: data.conditions.join(' or '),
		source: atRule.source,
	});
	keyframesSupportsRule.append(helperAtRule);
	atRule.after(keyframesSupportsRule);
}

export function transformKeyframes(atRule: AtRule, postcss: Postcss): void {
	const data = collectKeyframesData(atRule);
	if (!data.conditions.length) {
		return;
	}

	if (hasSupportsAncestor(atRule, data.conditions)) {
		return;
	}

	if (data.conditions.length <= MAX_BRANCH_CONDITION_COUNT) {
		transformWithBranches(atRule, data, postcss);
		return;
	}

	transformWithHelpers(atRule, data, postcss);
}
