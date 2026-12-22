#!/usr/bin/env bash
# Build the threaded WASM package into ./pkg. Pass --dev for a debug build, or
# --bindgen-version to print the wasm-bindgen-cli version that is required.
set -euo pipefail
cd "$(dirname "$0")"

# The CLI must be exactly the version of the wasm-bindgen crate
required=$(awk '$0 == "name = \"wasm-bindgen\"" { getline; gsub(/[^0-9.]/, ""); print; exit }' Cargo.lock)
if [[ "${1:-}" == "--bindgen-version" ]]; then
  echo "$required"
  exit 0
fi

profile=release
out_dir=release
if [[ "${1:-}" == "--dev" ]]; then
  profile=dev
  out_dir=debug
fi

installed=$( (wasm-bindgen --version 2>/dev/null || true) | awk '{ print $2 }')
if [[ "$installed" != "$required" ]]; then
  echo "wasm-bindgen-cli $required is required (found: ${installed:-none}). Install it with:" >&2
  echo "  cargo install wasm-bindgen-cli --version $required" >&2
  exit 1
fi

# rust-toolchain.toml selects nightly, .cargo/config.toml holds the thread flags
cargo build --lib --target wasm32-unknown-unknown --profile "$profile" \
  -Z build-std=std,panic_abort

rm -rf pkg
wasm-bindgen "target/wasm32-unknown-unknown/$out_dir/csv_diff_wasm.wasm" \
  --out-dir pkg --target web

if [[ "$profile" == release ]] && command -v wasm-opt >/dev/null; then
  wasm-opt -O4 \
    --enable-threads --enable-bulk-memory --enable-mutable-globals \
    --enable-sign-ext --enable-nontrapping-float-to-int \
    --enable-multivalue --enable-reference-types --enable-bulk-memory-opt \
    pkg/csv_diff_wasm_bg.wasm -o pkg/csv_diff_wasm_bg.wasm
fi

# wasm-bindgen-rayon's worker imports the package by its directory
cat > pkg/package.json <<'JSON'
{
  "name": "csv-diff-wasm-local",
  "type": "module",
  "main": "csv_diff_wasm.js"
}
JSON
