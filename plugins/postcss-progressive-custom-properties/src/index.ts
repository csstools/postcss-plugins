import type { ChildNode, Plugin, PluginCreator } from 'postcss';
import { transformDeclarationBlock } from './declaration-block';
import { IS_KEYFRAMES_REGEX } from './at-rule-names';
import { transformKeyframes } from './keyframes';

const creator: PluginCreator<null> = () => {
	return {
		postcssPlugin: 'postcss-progressive-custom-properties',
		prepare(): Plugin {
			return {
				postcssPlugin: 'postcss-progressive-custom-properties',
				OnceExit(root, { postcss }): void {
					const visit = (node: ChildNode): void => {
						if (node.type === 'atrule' && IS_KEYFRAMES_REGEX.test(node.name)) {
							transformKeyframes(node, postcss);
							return;
						}

						if (node.type !== 'rule' && node.type !== 'atrule') {
							return;
						}

						const children = [...(node.nodes || [])];
						for (const child of children) {
							if (child.type === 'rule' || child.type === 'atrule') {
								visit(child);
							}
						}

						transformDeclarationBlock(node, postcss);
					};

					for (const node of [...root.nodes]) {
						if (node.type === 'rule' || node.type === 'atrule') {
							visit(node);
						}
					}
				},
			};
		},
	};
};

creator.postcss = true;

export default creator;
export { creator as 'module.exports' };
