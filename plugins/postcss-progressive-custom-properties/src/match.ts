type MatcherNode = {
	type: string,
	value?: string,
	nodes?: Array<MatcherNode>,
	dimension?: {
		unit?: string
	},
	isVariable?: boolean,
	anyRemainingArguments?: boolean
};

export function matches(a: MatcherNode, b: MatcherNode): boolean {
	if (
		a.isVariable &&
		(
			!!b && (
				b.type === 'word' ||
				b.type === 'string' ||
				b.type === 'function'
			)
		)
	) {
		return true;
	}

	if (a.type !== b.type) {
		return false;
	}

	if (doesNotMatchValue(a, b)) {
		return false;
	}

	if (a.nodes && b.nodes) {
		for (let i = 0; i < Math.max(a.nodes.length, b.nodes.length); i++) {
			let ia = i;
			let ib = i;

			while (a.nodes[ia] && isSpaceOrComment(a.nodes[ia])) {
				ia++;
			}

			while (b.nodes[ib] && isSpaceOrComment(b.nodes[ib])) {
				ib++;
			}

			if (!a.nodes[ia] || !b.nodes[ib]) {
				if (a.nodes[ia] || b.nodes[ib]) {
					return false;
				}

				continue;
			}

			if (a.nodes[ia].anyRemainingArguments) {
				return true;
			}

			if (matches(a.nodes[ia], b.nodes[ib])) {
				continue;
			}

			return false;
		}

		return true;
	}

	return true;
}

function isSpaceOrComment(node: MatcherNode): boolean {
	return node.type === 'space' || node.type === 'comment';
}

function doesNotMatchValue(a: MatcherNode, b: MatcherNode): boolean {
	if (
		a.type === 'space' && b.type === 'space' &&
		a.value?.trim() === b.value?.trim()
	) {
		return false;
	}

	if (a.dimension && b.dimension) {
		return a.dimension.unit?.toLowerCase() !== b.dimension.unit?.toLowerCase();
	}

	if (a.type === 'string') {
		if (a.value !== b.value) {
			return true;
		}

		return false;
	}

	if (a.value?.toLowerCase() !== b.value?.toLowerCase()) {
		return true;
	}

	return false;
}
