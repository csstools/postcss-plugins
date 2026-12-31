import assert from 'node:assert/strict';
import process from 'node:process';
import test from 'node:test';
import puppeteer from 'puppeteer';
import postcss from 'postcss';
import plugin from 'postcss-custom-media';
import { parse } from '@csstools/media-query-list-parser';

const mediaStates = [];
for (const media of ['screen', 'print']) {
	for (const width of [400, 600]) {
		for (const colorScheme of ['light', 'dark']) {
			for (const reducedMotion of ['no-preference', 'reduce']) {
				mediaStates.push({ media, width, colorScheme, reducedMotion });
			}
		}
	}
}

const compoundConditions = [
	'(min-width: 500px)',
	'(max-width: 499px)',
	'(prefers-color-scheme: dark)',
	'(prefers-color-scheme: light)',
	'(prefers-reduced-motion: reduce)',
	'(not (prefers-color-scheme: dark))',
	'((min-width: 500px) and (prefers-color-scheme: dark))',
	'((min-width: 500px) or (prefers-color-scheme: dark))',
	'(not ((min-width: 500px) and (prefers-color-scheme: dark)))',
	'((prefers-reduced-motion: reduce) or (not (prefers-color-scheme: dark)))',
];
const bareConditions = [
	...compoundConditions,
	'not (prefers-color-scheme: dark)',
	'not ((min-width: 500px) and (prefers-color-scheme: dark))',
];
const mediaTypes = ['all', 'screen', 'print'];
const modifiers = ['', 'not ', 'only '];

const mediaQueryStrings = new Set(bareConditions);
for (const condition of compoundConditions) {
	for (const mediaType of mediaTypes) {
		for (const modifier of modifiers) {
			mediaQueryStrings.add(`${modifier}${mediaType} and ${condition}`);
		}
	}
}
for (const mediaType of mediaTypes) {
	for (const modifier of modifiers) {
		mediaQueryStrings.add(`${modifier}${mediaType}`);
	}
}

const negationCases = Array.from(mediaQueryStrings).map((query) => {
	const parsed = parse(query, { preserveInvalidMediaQueries: true });
	assert.equal(parsed.length, 1);
	assert.equal(parsed[0].toString().trim(), query);

	const negated = parsed.flatMap((mediaQuery) => mediaQuery.negateQuery()).map((mediaQuery) => mediaQuery.toString().trim());
	assert.ok(negated.length > 0);

	return { query, negated };
});

const customMediaDefinitions = [
	'(min-width: 500px)',
	'(max-width: 499px)',
	'(prefers-color-scheme: dark)',
	'(prefers-reduced-motion: reduce)',
	'screen and (min-width: 500px)',
	'screen and (prefers-color-scheme: dark)',
	'print and (prefers-color-scheme: dark)',
	'not screen and (prefers-color-scheme: dark)',
	'not print and (prefers-color-scheme: dark)',
	'only screen and (prefers-color-scheme: dark)',
	'only print and (prefers-color-scheme: dark)',
	'not all and (min-width: 500px)',
	'screen and (min-width: 500px) and (prefers-color-scheme: dark)',
	'not screen and (min-width: 500px) and (prefers-color-scheme: dark)',
	'print, screen and (min-width: 500px)',
	'not screen, print and (prefers-color-scheme: dark)',
];

const customMediaUsages = [
	{
		key: 'direct',
		media: (name) => `(${name})`,
		expected: (matches) => matches,
	},
	{
		key: 'negated',
		media: (name) => `not (${name})`,
		expected: (matches) => !matches,
	},
	{
		key: 'negated-parenthesized',
		media: (name) => `(not (${name}))`,
		expected: (matches) => !matches,
	},
	{
		key: 'and-motion',
		media: (name) => `(${name}) and (prefers-reduced-motion: reduce)`,
		expected: (matches, state) => matches && state.motion,
	},
	{
		key: 'or-motion',
		media: (name) => `(${name}) or (prefers-reduced-motion: reduce)`,
		expected: (matches, state) => matches || state.motion,
	},
	{
		key: 'not-and-motion',
		media: (name) => `not ((${name}) and (prefers-reduced-motion: reduce))`,
		expected: (matches, state) => !(matches && state.motion),
	},
	{
		key: 'negated-and-motion',
		media: (name) => `(not (${name})) and (prefers-reduced-motion: reduce)`,
		expected: (matches, state) => !matches && state.motion,
	},
	{
		key: 'negated-or-motion',
		media: (name) => `(not (${name})) or (prefers-reduced-motion: reduce)`,
		expected: (matches, state) => !matches || state.motion,
	},
	{
		key: 'screen-and',
		media: (name) => `screen and (${name})`,
		expected: (matches, state) => state.screen && matches,
	},
	{
		key: 'not-screen-and',
		media: (name) => `not screen and (${name})`,
		expected: (matches, state) => !(state.screen && matches),
	},
	{
		key: 'only-screen-and',
		media: (name) => `only screen and (${name})`,
		expected: (matches, state) => state.screen && matches,
	},
	{
		key: 'not-print-and',
		media: (name) => `not print and (${name})`,
		expected: (matches, state) => !(state.print && matches),
	},
	{
		key: 'screen-and-negated',
		media: (name) => `screen and (not (${name}))`,
		expected: (matches, state) => state.screen && !matches,
	},
	{
		key: 'not-screen-and-negated-or-dark',
		media: (name) => `not screen and ((not (${name})) or (prefers-color-scheme: dark))`,
		expected: (matches, state) => !(state.screen && ((!matches) || state.dark)),
	},
];

const customMediaCases = [];
let customMediaCSS = '';

for (let i = 0; i < customMediaDefinitions.length; i++) {
	customMediaCSS += `@custom-media --mq-${i} ${customMediaDefinitions[i]};\n`;
}

for (let i = 0; i < customMediaDefinitions.length; i++) {
	for (let j = 0; j < customMediaUsages.length; j++) {
		const id = `case-${i}-${j}`;
		customMediaCSS += `.${id} { --matched: 0; }\n`;
		customMediaCSS += `@media ${customMediaUsages[j].media(`--mq-${i}`)} { .${id} { --matched: 1; } }\n`;
		customMediaCases.push({
			id,
			definitionIndex: i,
			usageIndex: j,
		});
	}
}

if (!process.env.DEBUG) {
	test('browser', { skip: process.env.GITHUB_ACTIONS && !process.env.BROWSER_TESTS }, async () => {
		let browser;

		try {
			browser = await puppeteer.launch({
				headless: 'new',
			});

			const page = await browser.newPage();
			const client = await page.createCDPSession();

			await page.setContent(`<style>${postcss([plugin()]).process(customMediaCSS, { from: undefined }).css}</style>${customMediaCases.map((customMediaCase) => `<div class="${customMediaCase.id}"></div>`).join('')}`);

			const setMediaState = async (state) => {
				await page.setViewport({ width: state.width, height: 800 });
				await client.send('Emulation.setEmulatedMedia', {
					media: state.media,
					features: [
						{ name: 'prefers-color-scheme', value: state.colorScheme },
						{ name: 'prefers-reduced-motion', value: state.reducedMotion },
					],
				});
				await page.evaluate(() => new Promise((resolve) => {
					/* eslint-disable no-undef */
					requestAnimationFrame(() => {
						requestAnimationFrame(resolve);
					});
					/* eslint-enable no-undef */
				}));
			};

			for (const state of mediaStates) {
				await setMediaState(state);

				const negationResults = await page.evaluate((cases) => {
					/* eslint-disable no-undef */
					return cases.map(({ query, negated }) => ({
						original: matchMedia(query).matches,
						negated: negated.some((negatedQuery) => matchMedia(negatedQuery).matches),
					}));
					/* eslint-enable no-undef */
				}, negationCases);

				for (let i = 0; i < negationCases.length; i++) {
					const testCase = negationCases[i];
					const result = negationResults[i];
					assert.equal(
						result.negated,
						!result.original,
						`negateQuery failed for "${testCase.query}" in state ${JSON.stringify(state)}; got ${JSON.stringify(testCase.negated)}`,
					);
				}

				const customMediaResults = await page.evaluate(({ definitions, cases }) => {
					/* eslint-disable no-undef */
					return {
						state: {
							screen: matchMedia('screen').matches,
							print: matchMedia('print').matches,
							motion: matchMedia('(prefers-reduced-motion: reduce)').matches,
							dark: matchMedia('(prefers-color-scheme: dark)').matches,
						},
						definitionMatches: definitions.map((definition) => matchMedia(definition).matches),
						actual: cases.map((customMediaCase) => {
							return getComputedStyle(document.querySelector(`.${customMediaCase.id}`)).getPropertyValue('--matched').trim();
						}),
					};
					/* eslint-enable no-undef */
				}, { definitions: customMediaDefinitions, cases: customMediaCases });

				for (let i = 0; i < customMediaCases.length; i++) {
					const testCase = customMediaCases[i];
					const usage = customMediaUsages[testCase.usageIndex];
					const expected = usage.expected(customMediaResults.definitionMatches[testCase.definitionIndex], customMediaResults.state);

					assert.equal(
						customMediaResults.actual[i],
						expected ? '1' : '0',
						`@media ${usage.media(`--mq-${testCase.definitionIndex}`)} with --mq-${testCase.definitionIndex}: ${customMediaDefinitions[testCase.definitionIndex]} failed in state ${JSON.stringify(state)} (usage: ${usage.key})`,
					);
				}
			}
		} finally {
			await browser?.close();
		}
	});
} else {
	// eslint-disable-next-line no-console
	console.log(postcss([plugin()]).process(customMediaCSS, { from: undefined }).css);
}
