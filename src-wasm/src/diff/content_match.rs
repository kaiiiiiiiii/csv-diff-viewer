//! Rows are paired by similarity: identical rows first, then the best fuzzy
//! match among rows that share at least one value.
//!
//! Cells are normalized once up front, and the parallel matching loop works in
//! per-thread buffers without allocating (see `similarity`).

use ahash::AHashMap;
use csv::StringRecord;
use std::borrow::Cow;
use std::cell::RefCell;

use super::{Compared, Comparison, Modified, changed_columns};
use crate::options::CompareOptions;
use crate::progress::par_map;
use crate::similarity::{self, jaro_winkler};
use crate::table::Table;

/// Values shared by more target rows than this are low signal and only used
/// when a source row has no more selective value
const MAX_POSTING_LIST: usize = 1000;
/// Candidates are ranked by shared values; at least this many are scored, plus
/// all that tie with the last of them
const MAX_CANDIDATES: usize = 50;
/// Hard ceiling on candidates scored per source row
const CANDIDATE_CEILING: usize = 2000;
/// Minimum average cell similarity for two rows to count as the same row
const SIMILARITY_THRESHOLD: f64 = 0.5;

struct Candidate {
    source: usize,
    target: usize,
    score: f64,
}

/// The normalized compared cells of one table, row after row
struct Cells<'a> {
    width: usize,
    values: Vec<Cow<'a, str>>,
}

impl<'a> Cells<'a> {
    fn new(
        rows: &'a [StringRecord],
        compared: &[Compared],
        column: fn(&Compared) -> usize,
        options: &CompareOptions,
    ) -> Self {
        let values = rows
            .iter()
            .flat_map(|row| {
                compared
                    .iter()
                    .map(move |c| options.normalize(&row[column(c)]))
            })
            .collect();
        Cells {
            width: compared.len(),
            values,
        }
    }

    fn row(&self, index: usize) -> &[Cow<'a, str>] {
        &self.values[index * self.width..][..self.width]
    }
}

/// Identifies a row by its normalized compared cells
fn fingerprint(cells: &[Cow<str>]) -> String {
    let mut out = String::new();
    for cell in cells {
        out.push_str(cell);
        out.push('\u{1f}');
    }
    out
}

/// Per compared column: value -> target rows holding it
type ValueIndex<'a> = Vec<AHashMap<&'a str, Vec<usize>>>;

pub(super) fn run(
    source: &Table,
    target: &Table,
    compared: &[Compared],
    options: &CompareOptions,
    on_progress: &mut dyn FnMut(f64, &str),
) -> Comparison {
    on_progress(20.0, "Matching exact rows...");
    let source_cells = Cells::new(&source.rows, compared, |c| c.source, options);
    let target_cells = Cells::new(&target.rows, compared, |c| c.target, options);

    // Inserted in reverse so `pop` yields the lowest target row first
    let mut by_print: AHashMap<String, Vec<usize>> = AHashMap::new();
    for t in (0..target.rows.len()).rev() {
        by_print
            .entry(fingerprint(target_cells.row(t)))
            .or_default()
            .push(t);
    }

    let mut result = Comparison::default();
    let mut target_free = vec![true; target.rows.len()];
    let mut unmatched = Vec::new();
    for s in 0..source.rows.len() {
        match by_print
            .get_mut(&fingerprint(source_cells.row(s)))
            .and_then(Vec::pop)
        {
            Some(t) => {
                target_free[t] = false;
                result.unchanged.push((s, t));
            }
            None => unmatched.push(s),
        }
    }

    let mut index: ValueIndex = vec![AHashMap::new(); compared.len()];
    for t in (0..target.rows.len()).filter(|&t| target_free[t]) {
        for (values, value) in index.iter_mut().zip(target_cells.row(t)) {
            if !value.trim().is_empty() {
                values.entry(value.as_ref()).or_default().push(t);
            }
        }
    }

    let best = par_map(
        unmatched.len(),
        "Fuzzy matching...",
        30.0,
        60.0,
        on_progress,
        |i| {
            let s = unmatched[i];
            SCRATCH.with_borrow_mut(|scratch| {
                let (target, score) =
                    best_match(source_cells.row(s), &target_cells, &index, scratch)?;
                Some(Candidate {
                    source: s,
                    target,
                    score,
                })
            })
        },
    );

    // Resolve conflicts: highest score wins, ties go to the earliest rows
    let mut candidates: Vec<Candidate> = best.into_iter().flatten().collect();
    candidates.sort_by(|a, b| {
        b.score
            .total_cmp(&a.score)
            .then(a.source.cmp(&b.source))
            .then(a.target.cmp(&b.target))
    });
    let mut source_free = vec![false; source.rows.len()];
    for &s in &unmatched {
        source_free[s] = true;
    }
    let mut pairs = Vec::new();
    for c in candidates {
        if source_free[c.source] && target_free[c.target] {
            source_free[c.source] = false;
            target_free[c.target] = false;
            pairs.push((c.source, c.target));
        }
    }
    pairs.sort_unstable();

    result.modified = pairs
        .into_iter()
        .map(|(s, t)| Modified {
            source: s,
            target: t,
            changed: changed_columns(source, target, (s, t), compared, options),
        })
        .collect();
    result.removed = unmatched.into_iter().filter(|&s| source_free[s]).collect();
    result.added = (0..target.rows.len()).filter(|&t| target_free[t]).collect();
    result
}

#[derive(Default)]
struct Scratch {
    /// Target row -> number of values shared with the source row
    shared: AHashMap<usize, u32>,
    ranked: Vec<(usize, u32)>,
    similarity: similarity::Scratch,
}

thread_local! {
    static SCRATCH: RefCell<Scratch> = RefCell::default();
}

/// The most similar target row above the threshold, with its score
fn best_match(
    values: &[Cow<str>],
    target: &Cells,
    index: &ValueIndex,
    scratch: &mut Scratch,
) -> Option<(usize, f64)> {
    let Scratch {
        shared,
        ranked,
        similarity,
    } = scratch;

    let lists = || {
        values
            .iter()
            .zip(index)
            .filter_map(|(value, column)| column.get(value.as_ref()))
    };
    let has_selective = lists().any(|rows| rows.len() <= MAX_POSTING_LIST);
    shared.clear();
    for rows in lists().filter(|rows| !has_selective || rows.len() <= MAX_POSTING_LIST) {
        for &t in rows {
            *shared.entry(t).or_insert(0) += 1;
        }
    }

    // Keep everything that ties with the last of the top candidates, so ties
    // are never cut by row order
    ranked.clear();
    ranked.extend(shared.iter().map(|(&t, &count)| (t, count)));
    ranked.sort_unstable_by(|a, b| b.1.cmp(&a.1).then(a.0.cmp(&b.0)));
    if ranked.len() > MAX_CANDIDATES {
        let cutoff = ranked[MAX_CANDIDATES - 1].1;
        let keep = ranked.iter().take_while(|c| c.1 >= cutoff).count();
        ranked.truncate(keep.min(CANDIDATE_CEILING));
    }

    ranked
        .iter()
        .map(|&(t, _)| {
            let total: f64 = values
                .iter()
                .zip(target.row(t))
                .map(|(a, b)| {
                    if a == b {
                        1.0
                    } else {
                        jaro_winkler(a, b, similarity)
                    }
                })
                .sum();
            (t, total / values.len() as f64)
        })
        .filter(|&(_, score)| score > SIMILARITY_THRESHOLD)
        // `max_by` keeps the last maximum, so rank equal scores by lower row
        .max_by(|a, b| a.1.total_cmp(&b.1).then(b.0.cmp(&a.0)))
}

#[cfg(test)]
mod tests {
    use crate::diff::Comparison;
    use crate::diff::tests::compare;
    use crate::options::{Mode, test_options};

    fn run(source: &str, target: &str, case_sensitive: bool) -> Comparison {
        let mut options = test_options(Mode::ContentMatch, &[]);
        options.case_sensitive = case_sensitive;
        compare(source, target, &options).unwrap()
    }

    fn pairs(result: &Comparison) -> Vec<(usize, usize)> {
        result
            .modified
            .iter()
            .map(|m| (m.source, m.target))
            .collect()
    }

    #[test]
    fn exact_rows_match_regardless_of_order() {
        let result = run("a,b\n1,x\n2,y\n", "a,b\n2,y\n1,x\n", true);
        assert_eq!(result.unchanged, [(0, 1), (1, 0)]);
    }

    #[test]
    fn each_target_row_is_used_once() {
        let result = run("a,b\n1,x\n1,x\n", "a,b\n1,x\n", true);
        assert_eq!(result.unchanged, [(0, 0)]);
        assert_eq!(result.removed, [1]);
    }

    #[test]
    fn similar_rows_are_modified_and_unrelated_rows_are_not() {
        let result = run(
            "name,city,note\nalice,Berlin,hello world\nzed,Oslo,qqq\n",
            "name,city,note\nalice,Berlino,hello worlds\nbob,Rome,zzzzzzz\n",
            true,
        );
        assert_eq!(pairs(&result), [(0, 0)]);
        assert_eq!(result.removed, [1]);
        assert_eq!(result.added, [1]);
    }

    #[test]
    fn candidate_lookup_uses_normalized_values() {
        let source = "name,city,note\nALICE,Berlin,hello world\n";
        let target = "name,city,note\nalice,Berlino,hello worlds\n";
        assert_eq!(pairs(&run(source, target, false)), [(0, 0)]);
        // Case-sensitive: no shared value, so no candidates
        let result = run(source, target, true);
        assert_eq!((result.removed.len(), result.added.len()), (1, 1));
    }

    #[test]
    fn ties_go_to_the_lowest_target_row() {
        let result = run(
            "name,note\nbob,hello\n",
            "name,note\nbob,hellp\nbob,hellp\n",
            true,
        );
        assert_eq!(pairs(&result), [(0, 0)]);
        assert_eq!(result.added, [1]);
    }

    #[test]
    fn common_values_are_used_when_nothing_else_is_shared() {
        let mut target = String::from("status,name\n");
        for i in 0..2000 {
            let name = if i == 1500 {
                "John Smith".into()
            } else {
                format!("Zq{i:04}")
            };
            target.push_str(&format!("active,{name}\n"));
        }
        let result = run("status,name\nactive,Jon Smith\n", &target, true);
        assert_eq!(pairs(&result), [(0, 1500)]);
        assert_eq!(result.added.len(), 1999);
    }

    #[test]
    fn output_is_deterministic_across_chunks() {
        let mut source = String::from("name,city,note\n");
        let mut target = source.clone();
        for i in 0..5000 {
            source.push_str(&format!("p{},c{},note {i}\n", i % 400, i % 7));
            if i % 5 != 0 {
                target.push_str(&format!("p{},c{},note {i}x\n", i % 400, i % 7));
            }
        }
        let (a, b) = (run(&source, &target, false), run(&source, &target, false));
        assert_eq!(pairs(&a), pairs(&b));
        assert!(!a.modified.is_empty());
        assert!(pairs(&a).is_sorted());
        assert!(a.added.is_sorted() && a.removed.is_sorted());
    }
}
