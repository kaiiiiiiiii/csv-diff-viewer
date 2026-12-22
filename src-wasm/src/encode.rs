//! Compact binary form of a comparison, decoded by `src/lib/decode.ts`.
//!
//! Integers are little-endian u32, strings are a byte length followed by UTF-8.
//!
//! ```text
//! column count, then per column: status (u8), name, old name
//! modified, added, removed and unchanged row counts
//! modified rows: one value per column, change count, (column index, old value)*
//! added, removed, unchanged rows: one value per column
//! ```
//!
//! A row's values are those shown to the user: the target cell, or the source
//! cell for removed rows and columns that only exist in the source.

use csv::StringRecord;

use crate::columns::{Column, Status};
use crate::diff::Comparison;
use crate::table::Table;

struct Writer(Vec<u8>);

impl Writer {
    fn u32(&mut self, value: usize) {
        // Lengths cannot exceed u32 inside a 32-bit address space
        self.0.extend_from_slice(&(value as u32).to_le_bytes());
    }

    fn string(&mut self, value: &str) {
        self.u32(value.len());
        self.0.extend_from_slice(value.as_bytes());
    }

    fn row(
        &mut self,
        columns: &[Column],
        source: Option<&StringRecord>,
        target: Option<&StringRecord>,
    ) {
        for column in columns {
            let from_target = target.zip(column.target).map(|(row, i)| &row[i]);
            let value = from_target.or_else(|| source.zip(column.source).map(|(row, i)| &row[i]));
            self.string(value.unwrap_or(""));
        }
    }
}

fn status_code(status: Status) -> u8 {
    match status {
        Status::Both => 0,
        Status::SourceOnly => 1,
        Status::TargetOnly => 2,
        Status::Renamed => 3,
    }
}

pub fn encode(source: &Table, target: &Table, columns: &[Column], result: &Comparison) -> Vec<u8> {
    let mut out = Writer(Vec::new());

    out.u32(columns.len());
    for column in columns {
        out.0.push(status_code(column.status()));
        out.string(&column.name);
        out.string(column.old_name.as_deref().unwrap_or(""));
    }

    out.u32(result.modified.len());
    out.u32(result.added.len());
    out.u32(result.removed.len());
    out.u32(result.unchanged.len());

    for row in &result.modified {
        let source_row = &source.rows[row.source];
        out.row(columns, Some(source_row), Some(&target.rows[row.target]));
        out.u32(row.changed.len());
        for &column in &row.changed {
            out.u32(column);
            out.string(columns[column].source.map_or("", |i| &source_row[i]));
        }
    }
    for &t in &result.added {
        out.row(columns, None, Some(&target.rows[t]));
    }
    for &s in &result.removed {
        out.row(columns, Some(&source.rows[s]), None);
    }
    for &(s, t) in &result.unchanged {
        out.row(columns, Some(&source.rows[s]), Some(&target.rows[t]));
    }
    out.0
}

#[cfg(test)]
mod tests {
    use crate::compare;
    use crate::options::{Mode, test_options};

    /// Regenerate the fixture shared with the TypeScript decoder test by
    /// running `UPDATE_FIXTURES=1 cargo test`.
    #[test]
    fn matches_the_decoder_fixture() {
        let bytes = compare(
            "id,name,old,gone\n1,Jöhn,a,g1\n2,Bob,b,g2\n3,Cat,c,g3\n",
            "id,name,new\n1,Jon,a\n3,Cat,c\n4,Dee,d\n",
            &test_options(Mode::PrimaryKey, &["id"]),
            &mut |_, _| {},
        )
        .unwrap();
        let path = concat!(
            env!("CARGO_MANIFEST_DIR"),
            "/../src/lib/__tests__/diff.fixture.bin"
        );
        if std::env::var_os("UPDATE_FIXTURES").is_some() {
            std::fs::write(path, &bytes).unwrap();
        }
        assert_eq!(std::fs::read(path).unwrap(), bytes);
    }
}
