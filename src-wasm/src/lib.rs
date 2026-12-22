//! CSV comparison engine. The `#[wasm_bindgen]` functions here are the whole
//! public JS API; everything else is plain Rust and tested natively.

pub mod columns;
pub mod diff;
pub mod encode;
pub mod options;
mod progress;
mod similarity;
pub mod table;

use js_sys::Function;
use serde::Serialize;
use wasm_bindgen::prelude::*;

use crate::options::CompareOptions;

#[cfg(target_arch = "wasm32")]
pub use wasm_bindgen_rayon::init_thread_pool;

#[wasm_bindgen]
pub fn init_panic_hook() {
    console_error_panic_hook::set_once();
}

/// The aligned column list of two files, without parsing their rows.
/// Both arguments may be just the beginning of a file.
#[wasm_bindgen]
pub fn inspect_columns(source: &str, target: &str, has_headers: bool) -> Result<JsValue, JsError> {
    let source = table::read_headers(source, has_headers).map_err(|e| source_error(&e))?;
    let target = table::read_headers(target, has_headers).map_err(|e| target_error(&e))?;
    let aligned = columns::align(&source, &target);
    let columns: Vec<_> = aligned.iter().map(columns::ColumnInfo::from).collect();
    Ok(columns.serialize(&serde_wasm_bindgen::Serializer::json_compatible())?)
}

/// Compare two CSV documents and return the binary result described in `encode`.
#[wasm_bindgen]
pub fn compare_csv(
    source: &str,
    target: &str,
    options: JsValue,
    on_progress: &Function,
) -> Result<Vec<u8>, JsError> {
    let options: CompareOptions = serde_wasm_bindgen::from_value(options)?;
    let mut report = |percent: f64, message: &str| {
        // A throwing progress callback must not abort the comparison
        let _ = on_progress.call2(&JsValue::NULL, &percent.into(), &message.into());
    };
    compare(source, target, &options, &mut report).map_err(|e| JsError::new(&e))
}

/// Parse, align, diff and encode.
pub fn compare(
    source: &str,
    target: &str,
    options: &CompareOptions,
    on_progress: &mut dyn FnMut(f64, &str),
) -> Result<Vec<u8>, String> {
    on_progress(0.0, "Parsing source CSV...");
    let source =
        table::parse(source, options.has_headers).map_err(|e| format!("Source file: {e}"))?;
    on_progress(10.0, "Parsing target CSV...");
    let target =
        table::parse(target, options.has_headers).map_err(|e| format!("Target file: {e}"))?;

    let columns = columns::align(&source.headers, &target.headers);
    let comparison = diff::run(&source, &target, &columns, options, on_progress)?;

    on_progress(95.0, "Encoding results...");
    Ok(encode::encode(&source, &target, &columns, &comparison))
}

fn source_error(message: &str) -> JsError {
    JsError::new(&format!("Source file: {message}"))
}

fn target_error(message: &str) -> JsError {
    JsError::new(&format!("Target file: {message}"))
}
