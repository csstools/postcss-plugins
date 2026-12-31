import { logicalPropertyGroups } from './logical-property-groups';
import { shorthands } from './shorthands';

const ALL_PROPERTY_NAME = 'all';

export type PropertyTargets = {
	allRegularProperties: boolean,
	properties: Set<string>,
	variable: boolean,
};

export type TargetSummary = {
	allRegularProperties: boolean,
	regularProperties: Set<string>,
	variableProperties: Set<string>,
};

const targetsCache: Map<string, PropertyTargets> = new Map();
const logicalTargetsByProperty = new Map<string, Array<string>>();

for (const properties of logicalPropertyGroups.values()) {
	for (const property of properties) {
		logicalTargetsByProperty.set(property, properties);
	}
}

export function propertyTargets(property: string, variable: boolean): PropertyTargets {
	if (variable) {
		return {
			allRegularProperties: false,
			properties: new Set([property]),
			variable: true,
		};
	}

	const normalizedProperty = property.toLowerCase();
	const cached = targetsCache.get(normalizedProperty);
	if (cached) {
		return cached;
	}

	let targets: PropertyTargets;
	if (normalizedProperty === ALL_PROPERTY_NAME) {
		targets = {
			allRegularProperties: true,
			properties: new Set(),
			variable: false,
		};
	} else {
		const longhands = shorthands.get(normalizedProperty);
		const properties = new Set<string>([normalizedProperty]);
		if (longhands) {
			for (const longhand of longhands) {
				properties.add(longhand);
			}
		}

		const logicalTargets = logicalTargetsByProperty.get(normalizedProperty);
		if (logicalTargets) {
			for (const logicalProperty of logicalTargets) {
				properties.add(logicalProperty);
			}
		}

		targets = {
			allRegularProperties: false,
			properties,
			variable: false,
		};
	}

	targetsCache.set(normalizedProperty, targets);
	return targets;
}

export function createTargetSummary(): TargetSummary {
	return {
		allRegularProperties: false,
		regularProperties: new Set(),
		variableProperties: new Set(),
	};
}

export function addTargets(summary: TargetSummary, targets: PropertyTargets): void {
	if (targets.variable) {
		for (const property of targets.properties) {
			summary.variableProperties.add(property);
		}
		return;
	}

	if (targets.allRegularProperties) {
		summary.allRegularProperties = true;
		return;
	}

	for (const property of targets.properties) {
		summary.regularProperties.add(property);
	}
}

export function targetsOverlapSummary(targets: PropertyTargets, summary: TargetSummary): boolean {
	if (targets.variable) {
		for (const property of targets.properties) {
			if (summary.variableProperties.has(property)) {
				return true;
			}
		}
		return false;
	}

	if (targets.allRegularProperties) {
		return summary.allRegularProperties || summary.regularProperties.size > 0;
	}

	if (summary.allRegularProperties) {
		return true;
	}

	for (const property of targets.properties) {
		if (summary.regularProperties.has(property)) {
			return true;
		}
	}
	return false;
}
