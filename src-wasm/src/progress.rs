use rayon::prelude::*;

/// Items processed between two progress reports
const CHUNK: usize = 2000;

/// Map `f` over `0..total` in parallel, reporting progress between chunks from
/// the calling thread. The output is in index order.
pub fn par_map<R: Send>(
    total: usize,
    label: &str,
    base_percent: f64,
    span_percent: f64,
    on_progress: &mut dyn FnMut(f64, &str),
    f: impl Fn(usize) -> R + Sync,
) -> Vec<R> {
    let mut out = Vec::with_capacity(total);
    for start in (0..total).step_by(CHUNK) {
        let end = (start + CHUNK).min(total);
        out.par_extend((start..end).into_par_iter().map(&f));
        let percent = base_percent + end as f64 / total as f64 * span_percent;
        on_progress(percent, &format!("{label} ({end}/{total})"));
    }
    out
}
