mod content_match;
mod primary_key;

use crate::columns::Column;
use crate::options::{CompareOptions, Mode};
use crate::table::Table;

/// A column that takes part in the comparison
#[derive(Clone, Copy)]
pub struct Compared {
    /// Index into the aligned column list
    pub column: usize,
    pub source: usize,
    pub target: usize,
}

#[derive(Debug)]
pub struct Modified {
    pub source: usize,
    pub target: usize,
    /// Indices into the aligned column list
    pub changed: Vec<usize>,
}

/// Which rows ended up where, as indices into the two tables, each list in
/// row order.
#[derive(Debug, Default)]
pub struct Comparison {
    pub modified: Vec<Modified>,
    pub added: Vec<usize>,
    pub removed: Vec<usize>,
    /// (source row, target row)
    pub unchanged: Vec<(usize, usize)>,
}

pub fn run(
    source: &Table,
    target: &Table,
    columns: &[Column],
    options: &CompareOptions,
    on_progress: &mut dyn FnMut(f64, &str),
) -> Result<Comparison, String> {
    let compared: Vec<Compared> = columns
        .iter()
        .enumerate()
        .filter(|(_, c)| !options.excluded_columns.iter().any(|x| c.is_named(x)))
        .filter_map(|(column, c)| {
            Some(Compared {
                column,
                source: c.source?,
                target: c.target?,
            })
        })
        .collect();

    match options.mode {
        Mode::PrimaryKey => {
            primary_key::run(source, target, columns, &compared, options, on_progress)
        }
        Mode::ContentMatch => Ok(content_match::run(
            source,
            target,
            &compared,
            options,
            on_progress,
        )),
    }
}

/// Indices into the aligned column list of the compared cells that differ
fn changed_columns(
    source: &Table,
    target: &Table,
    (s, t): (usize, usize),
    compared: &[Compared],
    options: &CompareOptions,
) -> Vec<usize> {
    let (source_row, target_row) = (&source.rows[s], &target.rows[t]);
    compared
        .iter()
        .filter(|c| !options.equal(&source_row[c.source], &target_row[c.target]))
        .map(|c| c.column)
        .collect()
}

#[cfg(test)]
pub(crate) mod tests {
    use super::*;
    use crate::columns::align;
    use crate::options::test_options;
    use crate::table::parse;

    pub(crate) fn compare(
        source: &str,
        target: &str,
        options: &CompareOptions,
    ) -> Result<Comparison, String> {
        let source = parse(source, options.has_headers)?;
        let target = parse(target, options.has_headers)?;
        let columns = align(&source.headers, &target.headers);
        run(&source, &target, &columns, options, &mut |_, _| {})
    }

    fn both_modes() -> [CompareOptions; 2] {
        [
            test_options(Mode::PrimaryKey, &["id"]),
            test_options(Mode::ContentMatch, &[]),
        ]
    }

    #[test]
    fn whitespace_is_significant_only_when_not_ignored() {
        for mut options in both_modes() {
            let (source, target) = ("id,v,w\n1,a,k\n", "id,v,w\n1,\"  a  \",k\n");
            assert_eq!(
                compare(source, target, &options).unwrap().unchanged.len(),
                1
            );
            options.ignore_whitespace = false;
            assert_eq!(compare(source, target, &options).unwrap().modified.len(), 1);
        }
    }

    #[test]
    fn case_and_empty_versus_null() {
        for mut options in both_modes() {
            let (source, target) = ("id,v,w\n1,Abc,\n", "id,v,w\n1,abc,NULL\n");
            assert_eq!(
                compare(source, target, &options).unwrap().modified[0].changed,
                [1, 2]
            );
            options.case_sensitive = false;
            options.ignore_empty_vs_null = true;
            assert_eq!(
                compare(source, target, &options).unwrap().unchanged.len(),
                1
            );
        }
    }

    #[test]
    fn excluded_columns_are_ignored() {
        for mut options in both_modes() {
            options.excluded_columns = vec!["ts".into()];
            let result = compare("id,v,ts\n1,a,x\n", "id,v,ts\n1,a,y\n", &options).unwrap();
            assert_eq!(result.unchanged.len(), 1);
        }
    }

    #[test]
    fn column_changes_do_not_mark_rows() {
        for options in both_modes() {
            for target in ["id,a,b\n1,x,NEW\n", "b,a,id\nNEW,x,1\n"] {
                let result = compare("id,a\n1,x\n", target, &options).unwrap();
                assert_eq!(result.unchanged.len(), 1, "{target:?}");
            }
        }
    }

    #[test]
    fn changes_in_a_duplicated_column_are_found() {
        for options in both_modes() {
            let result = compare("id,v,v\n1,a,b\n", "id,v,v\n1,z,b\n", &options).unwrap();
            assert_eq!(result.modified[0].changed, [1]);
        }
    }

    #[test]
    fn empty_inputs() {
        for options in both_modes() {
            assert_eq!(compare("", "id\n1\n", &options).unwrap().added, [0]);
            assert_eq!(compare("id\n1\n", "", &options).unwrap().removed, [0]);
        }
        let result = compare("", "", &test_options(Mode::ContentMatch, &[])).unwrap();
        assert!(result.added.is_empty() && result.unchanged.is_empty());
    }
}
