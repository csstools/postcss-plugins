// Replacing component values mutates the list and causes the walker to slice the reference list on every mutation.
// This is quadratic in the number of component values.
// Bound the number of component values in a single list to keep worst case work small.
const MAX_COMPONENT_VALUES = 1_000;

/**
 * Generate a function that finds the next element that should be visited when walking an AST.
 * Rules :
 * 1. the previous iteration is used as a reference, so any checks are relative to the start of the current iteration.
 * 2. the next element always appears after the current index.
 * 3. the next element always exists in the list.
 * 4. replacing an element does not cause the replaced element to be visited.
 * 5. removing an element does not cause elements to be skipped.
 * 6. an element added later in the list will be visited.
 */
export function walkerIndexGenerator<T>(initialList: Array<T>): (list: Array<T>, child: T, index: number) => number {
	// 1. Keep a reference of the original ordered list.
	let reference: Array<T> = initialList.slice();

	// Local state used for a fast path.
	// When the list was not mutated since the previous call and the current
	// element is still at the same position, the next element is simply the
	// next index. This avoids the expensive `indexOf`/`slice` bookkeeping for
	// the common case where a callback does not mutate the list.
	let previousList: Array<T> = initialList;
	let previousLength = initialList.length;

	return (list: Array<T>, child: T, index: number): number => {
		if (
			list === previousList &&
			list.length === previousLength &&
			list[index] === child
		) {
			const nextIndex = index + 1;

			return nextIndex < list.length ? nextIndex : -1;
		}

		// 2. Lookup the index of the original element in the original list.
		const originalElementIndex = reference[index] === child ? index : reference.indexOf(child);
		let nextIndex = -1;
		// 3. Iterate over the original list from the index of the current element.
		for (let refIndex = originalElementIndex; refIndex < reference.length; refIndex++) {
			// 4. Lookup the index of a potential next element in the new list.
			nextIndex = list.indexOf(reference[refIndex], index);

			// 5. If the potential next element is not in the new list, continue.
			if (nextIndex === -1) {
				continue;
			}

			break;
		}

		// 6. If the next element is not in the list, return -1.
		if (nextIndex === -1) {
			previousList = list;
			previousLength = list.length;

			return -1;
		}

		// 7. If the next element is the current element, increment the found index.
		if (nextIndex === index && child === list[index]) {
			nextIndex++;
			if (nextIndex >= list.length) {
				previousList = list;
				previousLength = list.length;

				return -1;
			}
		}

		if (index >= MAX_COMPONENT_VALUES) {
			throw new Error(`Maximum number of component values in a list (${MAX_COMPONENT_VALUES}) exceeded, reduce the complexity of your stylesheet.`);
		}

		// 8. Update the reference list so that it reflects the current list.
		reference = list.slice();
		previousList = list;
		previousLength = list.length;

		// 9. Return the next index.
		return nextIndex;
	};
}
