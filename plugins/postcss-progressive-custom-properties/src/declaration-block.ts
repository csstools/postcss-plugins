import type { AtRule, ChildNode, Declaration, Helpers, Rule } from 'postcss';
import { IS_DESCRIPTOR_RULE_REGEX, IS_FUNCTION_REGEX, IS_PROPERTY_REGEX } from './at-rule-names';
import { conditionsForDeclaration, normalizedPropertyName } from './declaration-conditions';
import { addTargets, createTargetSummary, propertyTargets, targetsOverlapSummary, type PropertyTargets, type TargetSummary } from './property-targets';
import { hasOrderSensitiveNestedNodes } from './nested-content';

type DeclarationContainer = Rule | AtRule;
type Postcss = Helpers['postcss'];

type DeclarationDetails = {
	conditionParameters: string,
	declaration: Declaration,
	hoisted: boolean,
	important: boolean,
	normalizedProperty: string,
	targets: PropertyTargets,
	variable: boolean,
};

type SupportGroup = {
	content: Array<Declaration>,
	importantTargets: TargetSummary,
	normalTargets: TargetSummary,
	parameters: string,
};

type OrdinarySegment = {
	kind: 'ordinary',
	nodes: Array<ChildNode>,
};

type ConditionalSegment = {
	declarations: Array<Declaration>,
	kind: 'conditional',
	parameters: string,
};

type OutputSegment = OrdinarySegment | ConditionalSegment;

function collectDeclarationDetails(container: DeclarationContainer): Array<DeclarationDetails> {
	const details: Array<DeclarationDetails> = [];
	const seenProperties = new Set<string>();
	const isPropertyRule = container.type === 'atrule' && IS_PROPERTY_REGEX.test(container.name);

	for (const child of container.nodes || []) {
		if (child.type !== 'decl') {
			continue;
		}

		const declaration = child;
		const variable = declaration.variable;
		const normalizedProperty = normalizedPropertyName(declaration);
		const isFirstDeclaration = !seenProperties.has(normalizedProperty);
		if (isFirstDeclaration) {
			seenProperties.add(normalizedProperty);
		}

		let conditionParameters = '';
		if (!isFirstDeclaration) {
			const mustContainVariable = !variable && !isPropertyRule;
			const conditions = conditionsForDeclaration(declaration, mustContainVariable);
			conditionParameters = conditions.join(' and ');
		}

		details.push({
			conditionParameters,
			declaration,
			hoisted: conditionParameters !== '',
			important: Boolean(declaration.important),
			normalizedProperty,
			targets: propertyTargets(declaration.prop, variable),
			variable,
		});
	}

	return details;
}

function markOverriddenCustomProperties(details: Array<DeclarationDetails>): void {
	const laterPlainNormalProperties = new Set<string>();
	const laterPlainImportantProperties = new Set<string>();

	for (let i = details.length - 1; i >= 0; i--) {
		const detail = details[i];
		if (!detail.variable) {
			continue;
		}

		if (detail.conditionParameters === '') {
			if (detail.important) {
				laterPlainImportantProperties.add(detail.normalizedProperty);
			} else {
				laterPlainNormalProperties.add(detail.normalizedProperty);
			}
			continue;
		}

		let overridden = laterPlainImportantProperties.has(detail.normalizedProperty);
		if (!overridden && !detail.important) {
			overridden = laterPlainNormalProperties.has(detail.normalizedProperty);
		}
		if (overridden) {
			detail.hoisted = false;
		}
	}
}

function createGroupedSupportsRule(
	group: SupportGroup,
	container: DeclarationContainer,
	postcss: Postcss,
): AtRule {
	const supportsRule = postcss.atRule({
		name: 'supports',
		params: group.parameters,
		source: container.source,
	});
	const innerContainer = container.clone();
	innerContainer.removeAll();

	if (container.type === 'atrule' && IS_DESCRIPTOR_RULE_REGEX.test(container.name)) {
		const groupProperties = new Set<string>();
		for (const declaration of group.content) {
			groupProperties.add(normalizedPropertyName(declaration));
		}

		container.each((child) => {
			if (child.type !== 'decl') {
				return;
			}
			if (groupProperties.has(normalizedPropertyName(child))) {
				return;
			}
			innerContainer.append(child.clone());
		});
	}

	for (const declaration of group.content) {
		innerContainer.append(declaration.clone());
	}

	supportsRule.append(innerContainer);
	return supportsRule;
}

function applySimpleTransformation(
	container: DeclarationContainer,
	details: Array<DeclarationDetails>,
	postcss: Postcss,
): void {
	const groups: Array<SupportGroup> = [];
	const groupByDeclaration = new Map<Declaration, SupportGroup>();
	let lastGroup: SupportGroup | undefined;

	for (const detail of details) {
		if (!detail.hoisted) {
			continue;
		}

		if (!lastGroup || lastGroup.parameters !== detail.conditionParameters) {
			lastGroup = {
				content: [],
				importantTargets: createTargetSummary(),
				normalTargets: createTargetSummary(),
				parameters: detail.conditionParameters,
			};
			groups.push(lastGroup);
		}

		groupByDeclaration.set(detail.declaration, lastGroup);
	}

	const activeGroups: Array<SupportGroup> = [];
	const startedGroups = new Set<SupportGroup>();

	for (const detail of details) {
		if (detail.hoisted) {
			const group = groupByDeclaration.get(detail.declaration);
			if (!group) {
				continue;
			}

			group.content.push(detail.declaration);
			addTargets(detail.important ? group.importantTargets : group.normalTargets, detail.targets);
			if (!startedGroups.has(group)) {
				startedGroups.add(group);
				activeGroups.push(group);
			}
			continue;
		}

		for (const group of activeGroups) {
			let overlaps = targetsOverlapSummary(detail.targets, group.normalTargets);
			if (!overlaps && detail.important) {
				overlaps = targetsOverlapSummary(detail.targets, group.importantTargets);
			}
			if (overlaps) {
				group.content.push(detail.declaration);
				addTargets(detail.important ? group.importantTargets : group.normalTargets, detail.targets);
			}
		}
	}

	for (const detail of details) {
		if (detail.hoisted) {
			detail.declaration.remove();
		}
	}

	const supportRules: Array<AtRule> = [];
	for (const group of groups) {
		supportRules.push(createGroupedSupportsRule(group, container, postcss));
	}

	container.after(supportRules);
}

function applyFunctionTransformation(
	container: AtRule,
	details: Array<DeclarationDetails>,
	postcss: Postcss,
): void {
	const hoistedByDeclaration = new Map<Declaration, DeclarationDetails>();
	for (const detail of details) {
		if (detail.hoisted) {
			hoistedByDeclaration.set(detail.declaration, detail);
		}
	}

	const children = [...(container.nodes || [])];
	let index = 0;
	while (index < children.length) {
		const child = children[index];
		if (child.type !== 'decl') {
			index++;
			continue;
		}

		const detail = hoistedByDeclaration.get(child);
		if (!detail) {
			index++;
			continue;
		}

		const supportsRule = postcss.atRule({
			name: 'supports',
			params: detail.conditionParameters,
			source: child.source,
		});
		child.before(supportsRule);

		let runIndex = index;
		while (runIndex < children.length) {
			const runChild = children[runIndex];
			if (runChild.type !== 'decl') {
				break;
			}

			const runDetail = hoistedByDeclaration.get(runChild);
			if (!runDetail || runDetail.conditionParameters !== detail.conditionParameters) {
				break;
			}

			supportsRule.append(runChild.clone());
			runChild.remove();
			runIndex++;
		}

		index = runIndex;
	}
}

function applyNestedTransformation(
	container: DeclarationContainer,
	details: Array<DeclarationDetails>,
	postcss: Postcss,
): void {
	const hoistedByDeclaration = new Map<Declaration, DeclarationDetails>();
	for (const detail of details) {
		if (detail.hoisted) {
			hoistedByDeclaration.set(detail.declaration, detail);
		}
	}

	const segments: Array<OutputSegment> = [];
	let ordinaryNodes: Array<ChildNode> = [];
	let conditionalDeclarations: Array<Declaration> = [];
	let conditionalParameters = '';

	const flushOrdinary = (): void => {
		if (ordinaryNodes.length) {
			segments.push({ kind: 'ordinary', nodes: ordinaryNodes });
			ordinaryNodes = [];
		}
	};

	const flushConditional = (): void => {
		if (conditionalDeclarations.length) {
			segments.push({
				declarations: conditionalDeclarations,
				kind: 'conditional',
				parameters: conditionalParameters,
			});
			conditionalDeclarations = [];
			conditionalParameters = '';
		}
	};

	for (const child of container.nodes || []) {
		if (child.type === 'decl') {
			const detail = hoistedByDeclaration.get(child);
			if (detail) {
				flushOrdinary();
				if (conditionalDeclarations.length && conditionalParameters !== detail.conditionParameters) {
					flushConditional();
				}
				conditionalParameters = detail.conditionParameters;
				conditionalDeclarations.push(child);
				continue;
			}
		}

		if (conditionalDeclarations.length) {
			flushConditional();
		}
		ordinaryNodes.push(child);
	}

	flushOrdinary();
	flushConditional();

	const replacementNodes: Array<ChildNode> = [];
	for (const segment of segments) {
		if (segment.kind === 'ordinary') {
			const clone = container.clone();
			clone.removeAll();
			for (const node of segment.nodes) {
				clone.append(node.clone());
			}
			replacementNodes.push(clone);
			continue;
		}

		const supportsRule = postcss.atRule({
			name: 'supports',
			params: segment.parameters,
			source: container.source,
		});
		const innerContainer = container.clone();
		innerContainer.removeAll();
		for (const declaration of segment.declarations) {
			innerContainer.append(declaration.clone());
		}
		supportsRule.append(innerContainer);
		replacementNodes.push(supportsRule);
	}

	container.before(replacementNodes);
	container.remove();
}

export function transformDeclarationBlock(container: DeclarationContainer, postcss: Postcss): void {
	const details = collectDeclarationDetails(container);
	markOverriddenCustomProperties(details);

	if (!details.some((detail) => detail.hoisted)) {
		return;
	}

	if (container.type === 'atrule' && IS_FUNCTION_REGEX.test(container.name)) {
		applyFunctionTransformation(container, details, postcss);
		return;
	}

	const canSplitAroundNestedNodes = !(container.type === 'atrule' && (IS_FUNCTION_REGEX.test(container.name) || IS_PROPERTY_REGEX.test(container.name)));
	if (canSplitAroundNestedNodes && hasOrderSensitiveNestedNodes(container)) {
		applyNestedTransformation(container, details, postcss);
		return;
	}

	applySimpleTransformation(container, details, postcss);
}
