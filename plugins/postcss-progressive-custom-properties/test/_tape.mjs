import { postcssTape } from '@csstools/postcss-tape';
import plugin from '@csstools/postcss-progressive-custom-properties';

postcssTape(plugin)({
	basic: {
		message: 'supports basic usage',
	},
	overrides: {
		message: 'supports later declarations',
	},
	'edge-cases': {
		message: 'supports edge cases and later declarations',
	},
	nesting: {
		message: 'supports nested rules and conditional rules',
	},
});
