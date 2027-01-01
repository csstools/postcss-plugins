# Changes to PostCSS Place Properties

### 11.0.2

_January 1, 2027_

- Fix splitting multi-token alignment values

### 11.0.1

_October 2, 2026_

- Improved performance by inserting generated declarations as a single batch

### 11.0.0

_January 14, 2026_

- Updated: Support for Node `20.19.0` or later (major).
- Removed: `commonjs` API. In supported Node versions `require(esm)` will work without needing to make code changes.

### 10.0.0

_August 3, 2024_

- Updated: Support for Node v18+ (major).

### 9.0.1

_December 15, 2023_

- Fix type definitions

### 9.0.0

_July 3, 2023_

- Change license to `MIT-0` ([read more about this change in the blog post](https://preset-env.cssdb.org/blog/license-change/))

### 8.0.1

_January 28, 2023_

- Improve `types` declaration in `package.json`

### 8.0.0

_January 24, 2023_

- Updated: Support for Node v14+ (major).
- Added: TypeScript support.

### 7.0.5

_July 8, 2022_

- Fix case insensitive matching.

### 7.0.4

_February 5, 2022_

- Improved `es module` and `commonjs` compatibility

### 7.0.3

_January 2, 2022_

- Removed Sourcemaps from package tarball.
- Moved CLI to CLI Package. See [announcement](https://github.com/csstools/postcss-plugins/discussions/121).

### 7.0.2

_December 13, 2021_

- Changed: now uses `postcss-value-parser` for parsing.
- Updated: documentation

## 7.0.1 (November 18, 2021)

- Added: Safeguards against postcss-values-parser potentially throwing an error.
- Updated: postcss-value-parser to 6.0.1 (patch)

## 7.0.0 (September 17, 2021)

- Updated: Support for PostCS 8+ (major).
- Updated: Support for Node 12+ (major).

## 6.0.0 (January 12, 2021)

- Updated: Support for PostCSS v8+
- Updated: PostCSS Values Parser to 4.x

## 5.0.0 (April 26, 2020)

- Updated: PostCSS to 7.0.27 (patch)
- Updated: PostCSS Values Parser to 3.2.1 (major)
- Updated: Support for Node v10+

### 4.0.1

_September 18, 2018_

- Updated: PostCSS Values Parser 2 (patch for this project)

### 4.0.0

_September 17, 2018_

- Updated: Support for PostCSS v7+
- Updated: Support for Node v6+

### 3.0.1

_May 8, 2018_

- Updated: `postcss-values-parser` to v1.5.0 (major)
- Updated: `postcss` to v6.0.22 (patch)

### 2.0.0

_June 30, 2017_

- Added: Node 4+ compatibility
- Added: PostCSS 6+ compatibility

### 1.0.2

_December 8, 2016_

- Updated: Use destructing assignment on plugin options
- Updated: Use template literals

### 1.0.1

_December 6, 2016_

- Updated: boilerplate conventions (`postcss-tape`)

### 1.0.0

_November 25, 2016_

- Initial version
