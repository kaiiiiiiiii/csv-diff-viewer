//! Pairing the columns of the two files.

use ahash::{AHashMap, AHashSet};
use serde::Serialize;

#[derive(Debug, PartialEq, Eq)]
pub struct Column {
    pub name: String,
    /// Source name of a renamed column
    pub old_name: Option<String>,
    pub source: Option<usize>,
    pub target: Option<usize>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "kebab-case")]
pub enum Status {
    Both,
    SourceOnly,
    TargetOnly,
    Renamed,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ColumnInfo<'a> {
    pub name: &'a str,
    pub old_name: Option<&'a str>,
    pub status: Status,
}

impl Column {
    pub fn status(&self) -> Status {
        match (self.source, self.target) {
            (Some(_), Some(_)) if self.old_name.is_some() => Status::Renamed,
            (Some(_), Some(_)) => Status::Both,
            (Some(_), None) => Status::SourceOnly,
            _ => Status::TargetOnly,
        }
    }

    /// Whether `name` refers to this column, by either of its names.
    pub fn is_named(&self, name: &str) -> bool {
        self.name == name || self.old_name.as_deref() == Some(name)
    }
}

impl<'a> From<&'a Column> for ColumnInfo<'a> {
    fn from(column: &'a Column) -> Self {
        ColumnInfo {
            name: &column.name,
            old_name: column.old_name.as_deref(),
            status: column.status(),
        }
    }
}

/// Columns are matched by name. When both files have the same number of
/// columns and share at least one name, two unmatched columns at the same
/// position are taken to be a rename.
///
/// Result order: target columns, then columns that only exist in the source.
/// A file with no columns at all (empty) takes over the other file's columns.
pub fn align(source: &[String], target: &[String]) -> Vec<Column> {
    if source.is_empty() || target.is_empty() {
        let headers = if source.is_empty() { target } else { source };
        return headers
            .iter()
            .enumerate()
            .map(|(i, name)| Column {
                name: name.clone(),
                old_name: None,
                source: Some(i),
                target: Some(i),
            })
            .collect();
    }

    let source_index: AHashMap<&str, usize> = source
        .iter()
        .enumerate()
        .map(|(i, h)| (h.as_str(), i))
        .collect();
    let target_names: AHashSet<&str> = target.iter().map(String::as_str).collect();
    let can_rename =
        source.len() == target.len() && source.iter().any(|h| target_names.contains(h.as_str()));

    let mut columns: Vec<Column> = target
        .iter()
        .enumerate()
        .map(|(t, name)| {
            let mut column = Column {
                name: name.clone(),
                old_name: None,
                source: source_index.get(name.as_str()).copied(),
                target: Some(t),
            };
            if column.source.is_none() && can_rename && !target_names.contains(source[t].as_str()) {
                column.source = Some(t);
                column.old_name = Some(source[t].clone());
            }
            column
        })
        .collect();

    let used: AHashSet<usize> = columns.iter().filter_map(|c| c.source).collect();
    columns.extend(
        source
            .iter()
            .enumerate()
            .filter(|(s, _)| !used.contains(s))
            .map(|(s, name)| Column {
                name: name.clone(),
                old_name: None,
                source: Some(s),
                target: None,
            }),
    );
    columns
}

#[cfg(test)]
mod tests {
    use super::*;

    fn names(list: &[&str]) -> Vec<String> {
        list.iter().map(|s| s.to_string()).collect()
    }

    fn describe(source: &[&str], target: &[&str]) -> Vec<(String, Status)> {
        align(&names(source), &names(target))
            .iter()
            .map(|c| (c.name.clone(), c.status()))
            .collect()
    }

    fn expect(list: &[(&str, Status)]) -> Vec<(String, Status)> {
        list.iter().map(|(n, s)| (n.to_string(), *s)).collect()
    }

    #[test]
    fn reordered_columns_match_by_name() {
        let columns = align(&names(&["id", "name"]), &names(&["name", "id"]));
        assert_eq!((columns[0].source, columns[0].target), (Some(1), Some(0)));
        assert_eq!((columns[1].source, columns[1].target), (Some(0), Some(1)));
    }

    #[test]
    fn added_and_removed_columns() {
        use Status::*;
        assert_eq!(
            describe(&["id", "a"], &["id", "a", "b"]),
            expect(&[("id", Both), ("a", Both), ("b", TargetOnly)])
        );
        assert_eq!(
            describe(&["id", "a", "b"], &["id", "b"]),
            expect(&[("id", Both), ("b", Both), ("a", SourceOnly)])
        );
    }

    #[test]
    fn rename_needs_equal_width_and_some_shared_name() {
        use Status::*;
        assert_eq!(
            describe(&["id", "old"], &["id", "new"]),
            expect(&[("id", Both), ("new", Renamed)])
        );
        assert_eq!(
            describe(&["a"], &["b"]),
            expect(&[("b", TargetOnly), ("a", SourceOnly)])
        );
    }

    #[test]
    fn empty_side_adopts_the_other_columns() {
        use Status::*;
        assert_eq!(describe(&[], &["id"]), expect(&[("id", Both)]));
        assert_eq!(describe(&["id"], &[]), expect(&[("id", Both)]));
    }
}
