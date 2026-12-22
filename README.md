# CSV Diff Viewer

Compare two CSV files in the browser. The comparison is written in Rust, compiled
to multi-threaded WebAssembly and runs in a Web Worker. Files never leave your
machine.

## How it compares

**Modes**

- **Primary Key**: rows are matched by the key columns you choose. A key that
  appears twice in one file is an error.
- **Content Match**: each row is paired with the most similar row of the other
  file. Rows are paired when their average cell similarity is above 50%, so two
  rows that only share a few values can show up as one modified row instead of
  one removed and one added row. Use Primary Key when the files have an ID.

**Columns** are matched by name, so their order does not matter. If both files
have the same number of columns and share at least one name, two unmatched
columns at the same position are shown as a rename. Columns that exist in only
one file are listed above the results and do not mark rows as modified.

**Input**: the delimiter (comma, semicolon, tab or pipe) is detected per file.
Files are read as UTF-8, or UTF-16 with a byte order mark, and otherwise as
Windows-1252. Turn "Has Headers" off if the first row is data. Every row must
have as many fields as the first one.

## Development

Requirements:

- Node.js 24.15 or newer (22.22.2 and later 22.x also work)
- [rustup](https://rustup.rs); the nightly toolchain is selected by
  `src-wasm/rust-toolchain.toml`
- `wasm-bindgen-cli` in the exact version of the `wasm-bindgen` crate:
  `cargo install wasm-bindgen-cli --version "$(./src-wasm/build.sh --bindgen-version)"`
- Optional: `wasm-opt` (binaryen) for a smaller release build

```sh
npm install
npm run build:wasm   # once, and after changing Rust code
npm run dev          # http://localhost:3000/csv-diff-viewer/
```

| Command                           | Does                                  |
| --------------------------------- | ------------------------------------- |
| `npm run build`                   | WASM and production build into `dist` |
| `npm run preview`                 | Serve the production build            |
| `npm test`                        | Web tests (Vitest)                    |
| `npm run typecheck`               | TypeScript                            |
| `npm run lint` / `npm run format` | oxlint and oxfmt                      |
| `cargo test` (in `src-wasm`)      | Rust tests                            |

`scripts/gen-bench-csv.mjs` generates large file pairs for benchmarking.

The worker and the Rust code exchange results in a binary format
(`src-wasm/src/encode.rs`, `src/lib/diff.ts`). Both sides are tested against
`src/lib/__tests__/diff.fixture.bin`; after changing the format, regenerate it
with `UPDATE_FIXTURES=1 cargo test`.

## Layout

| Path          | Contents                              |
| ------------- | ------------------------------------- |
| `src-wasm/`   | Parsing, column alignment and diffing |
| `src/worker/` | Web Worker that runs the WASM module  |
| `src/lib/`    | Result decoding, file reading         |
| `src/search/` | Search syntax and row filtering       |

## Deployment

Pushing to `main` deploys to GitHub Pages. Multi-threaded WASM needs
`SharedArrayBuffer`, which requires cross-origin isolation headers that GitHub
Pages cannot send, so `public/coi-serviceworker.js` adds them. The dev and
preview servers send the headers themselves.
