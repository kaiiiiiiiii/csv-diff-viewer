//! Rows are paired by the values of the key columns.

use ahash::AHashMap;
use csv::StringRecord;
use std::collections::hash_map::Entry;

use super::{Compared, Comparison, Modified, changed_columns};
use crate::columns::Column;
use crate::options::CompareOptions;
use crate::progress::par_map;
use crate::table::Table;

/// Joins the parts of a composite key (ASCII unit separator)
const KEY_SEPARATOR: char = '\u{1f}';

fn row_keys(rows: &[StringRecord], indices: &[usize], options: &CompareOptions) -> Vec<String> {
    // Sequential: one allocation per row would only contend in parallel
    rows.iter()
        .map(|row| {
            let mut key = String::new();
            for (i, &index) in indices.iter().enumerate() {
                if i > 0 {
                    key.push(KEY_SEPARATOR);
                }
                let value = &row[index];
                key.push_str(if options.ignore_whitespace {
                    value.trim()
                } else {
                    value
                });
            }
            key
        })
        .collect()
}

/// Key -> row index. Fails on the first duplicate key.
fn key_map<'a>(keys: &'a [String], dataset: &str) -> Result<AHashMap<&'a str, usize>, String> {
    let mut map = AHashMap::with_capacity(keys.len());
    for (i, key) in keys.iter().enumerate() {
        match map.entry(key.as_str()) {
            Entry::Occupied(_) => {
                return Err(format!(
                    "Duplicate Primary Key found in {dataset}: \"{}\". Primary Keys must be unique.",
                    key.replace(KEY_SEPARATOR, ", ")
                ));
            }
            Entry::Vacant(entry) => {
                entry.insert(i);
            }
        }
    }
    Ok(map)
}

pub(super) fn run(
    source: &Table,
    target: &Table,
    columns: &[Column],
    compared: &[Compared],
    options: &CompareOptions,
    on_progress: &mut dyn FnMut(f64, &str),
) -> Result<Comparison, String> {
    if options.key_columns.is_empty() {
        return Err("At least one primary key column is required.".into());
    }
    let mut source_indices = Vec::new();
    let mut target_indices = Vec::new();
    for name in &options.key_columns {
        let column = columns.iter().find(|c| c.is_named(name));
        let not_found =
            |dataset| format!("Primary key column \"{name}\" not found in {dataset} dataset.");
        source_indices.push(
            column
                .and_then(|c| c.source)
                .ok_or_else(|| not_found("source"))?,
        );
        target_indices.push(
            column
                .and_then(|c| c.target)
                .ok_or_else(|| not_found("target"))?,
        );
    }

    on_progress(20.0, "Indexing keys...");
    let source_keys = row_keys(&source.rows, &source_indices, options);
    let source_map = key_map(&source_keys, "source")?;
    let target_keys = row_keys(&target.rows, &target_indices, options);
    let target_map = key_map(&target_keys, "target")?;

    // Per target row: its source row and the columns that differ
    let matches = par_map(
        target_keys.len(),
        "Comparing rows...",
        40.0,
        50.0,
        on_progress,
        |t| {
            let s = *source_map.get(target_keys[t].as_str())?;
            Some((
                s,
                changed_columns(source, target, (s, t), compared, options),
            ))
        },
    );

    let mut result = Comparison {
        removed: (0..source_keys.len())
            .filter(|&s| !target_map.contains_key(source_keys[s].as_str()))
            .collect(),
        ..Comparison::default()
    };
    for (t, found) in matches.into_iter().enumerate() {
        match found {
            None => result.added.push(t),
            Some((s, changed)) if changed.is_empty() => result.unchanged.push((s, t)),
            Some((source, changed)) => result.modified.push(Modified {
                source,
                target: t,
                changed,
            }),
        }
    }
    Ok(result)
}

#[cfg(test)]
mod tests {
    use crate::diff::Comparison;
    use crate::diff::tests::compare;
    use crate::options::{Mode, test_options};

    fn run(source: &str, target: &str, keys: &[&str]) -> Result<Comparison, String> {
        compare(source, target, &test_options(Mode::PrimaryKey, keys))
    }

    #[test]
    fn splits_rows_into_the_four_groups_in_row_order() {
        let result = run(
            "id,v\n1,a\n2,b\n3,c\n4,d\n",
            "id,v\n5,n\n4,D\n3,c\n1,z\n",
            &["id"],
        )
        .unwrap();
        assert_eq!(result.added, [0]);
        assert_eq!(result.removed, [1]);
        assert_eq!(result.unchanged, [(2, 2)]);
        let modified: Vec<_> = result
            .modified
            .iter()
            .map(|m| (m.source, m.target))
            .collect();
        assert_eq!(modified, [(3, 1), (0, 3)]);
    }

    #[test]
    fn duplicate_keys_are_an_error() {
        let error = run("id\n1\n1\n", "id\n1\n", &["id"]).unwrap_err();
        assert!(
            error.contains("Duplicate Primary Key found in source: \"1\""),
            "{error}"
        );
        let error = run("id\n1\n", "id\n2\n2\n", &["id"]).unwrap_err();
        assert!(
            error.contains("Duplicate Primary Key found in target: \"2\""),
            "{error}"
        );
    }

    #[test]
    fn key_columns_must_exist_on_both_sides() {
        assert!(
            run("id\n1\n", "id\n1\n", &[])
                .unwrap_err()
                .contains("is required")
        );
        assert!(
            run("a,id\n1,1\n", "a\n1\n", &["id"])
                .unwrap_err()
                .contains("not found in target")
        );
        assert!(
            run("a\n1\n", "a,id\n1,1\n", &["id"])
                .unwrap_err()
                .contains("not found in source")
        );
    }

    #[test]
    fn composite_keys_do_not_collide() {
        let source = "a,b,v\na|b,c,1\na,b|c,2\n";
        let result = run(source, source, &["a", "b"]).unwrap();
        assert_eq!(result.unchanged.len(), 2);
    }

    #[test]
    fn a_renamed_key_column_works_by_either_name() {
        for key in ["id", "key"] {
            let result = run("id,v\n1,a\n", "key,v\n1,a\n", &[key]).unwrap();
            assert_eq!(result.unchanged.len(), 1);
        }
    }
}
