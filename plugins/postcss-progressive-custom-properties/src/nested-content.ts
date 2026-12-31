import type { AtRule, ChildNode, Rule } from 'postcss';
import selectorParser from 'postcss-selector-parser';

function selectorContainsNestingSelector(selector: selectorParser.Selector): boolean {
	for (const node of selector.nodes) {
		if (nodeContainsNestingSelector(node)) {
			return true;
		}
	}
	return false;
}

function nodeContainsNestingSelector(node: selectorParser.Node): boolean {
	if (node.type === 'nesting') {
		return true;
	}

	if (node.type === 'pseudo' && node.nodes) {
		for (const selector of node.nodes) {
			if (selectorContainsNestingSelector(selector)) {
				return true;
			}
		}
	}

	return false;
}

function selectorTargetsSameElement(selector: string): boolean {
	let targetsSameElement = false;

	try {
		const selectorAST = selectorParser().astSync(selector);
		for (const selectorNode of selectorAST.nodes) {
			let subjectContainsNestingSelector = false;
			for (const node of selectorNode.nodes) {
				if (node.type === 'combinator') {
					subjectContainsNestingSelector = false;
					continue;
				}
				if (nodeContainsNestingSelector(node)) {
					subjectContainsNestingSelector = true;
				}
			}
			if (subjectContainsNestingSelector) {
				targetsSameElement = true;
				break;
			}
		}
	} catch {
		return false;
	}

	return targetsSameElement;
}

function nestedNodeCanOverrideSameElement(node: ChildNode): boolean {
	if (node.type === 'rule') {
		return selectorTargetsSameElement(node.selector);
	}

	if (node.type !== 'atrule') {
		return false;
	}

	for (const child of node.nodes || []) {
		if (child.type === 'decl') {
			return true;
		}
		if (nestedNodeCanOverrideSameElement(child)) {
			return true;
		}
	}

	return false;
}

export function hasOrderSensitiveNestedNodes(container: Rule | AtRule): boolean {
	for (const child of container.nodes || []) {
		if (child.type !== 'rule' && child.type !== 'atrule') {
			continue;
		}
		if (nestedNodeCanOverrideSameElement(child)) {
			return true;
		}
	}
	return false;
}
