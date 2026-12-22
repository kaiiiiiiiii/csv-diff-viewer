//! CSV parsing: delimiter detection, header handling.

use ahash::AHashSet;
use csv::{ReaderBuilder, StringRecord};

/// Delimiters that are auto-detected, in order of preference on a tie
const DELIMITERS: [u8; 4] = *b",;\t|";
const DETECTION_RECORDS: usize = 20;
const DETECTION_BYTES: usize = 64 * 1024;

#[derive(Debug)]
pub struct Table {
    /// Unique and non-empty
    pub headers: Vec<String>,
    pub rows: Vec<StringRecord>,
}

fn strip_bom(content: &str) -> &str {
    content.strip_prefix('\u{feff}').unwrap_or(content)
}

fn reader(content: &str, delimiter: u8, flexible: bool) -> csv::Reader<&[u8]> {
    ReaderBuilder::new()
        .has_headers(false)
        .delimiter(delimiter)
        .flexible(flexible)
        .from_reader(content.as_bytes())
}

/// Pick the delimiter that splits the first record into several fields and
/// keeps that field count most consistent over the following records.
pub fn detect_delimiter(content: &str) -> u8 {
    let mut end = content.len().min(DETECTION_BYTES);
    while !content.is_char_boundary(end) {
        end -= 1;
    }
    let sample = &content[..end];

    let mut best = (b',', 0, 0);
    for delimiter in DELIMITERS {
        let mut records = reader(sample, delimiter, true)
            .into_records()
            .take(DETECTION_RECORDS)
            .map_while(Result::ok);
        let Some(width) = records.next().map(|r| r.len()) else {
            continue;
        };
        if width < 2 {
            continue;
        }
        let (mut total, mut consistent) = (1, 1);
        for record in records {
            total += 1;
            consistent += usize::from(record.len() == width);
        }
        let score = consistent * 1000 / total;
        if (score, width) > (best.1, best.2) {
            best = (delimiter, score, width);
        }
    }
    best.0
}

/// Trim header names, name blank ones `ColumnN` and suffix repeats with ` (n)`,
/// so that no column can shadow another.
fn unique_headers(record: &StringRecord) -> Vec<String> {
    let mut seen = AHashSet::new();
    record
        .iter()
        .enumerate()
        .map(|(i, raw)| {
            let base = match raw.trim() {
                "" => format!("Column{}", i + 1),
                name => name.to_string(),
            };
            let mut name = base.clone();
            let mut n = 1;
            while !seen.insert(name.clone()) {
                n += 1;
                name = format!("{base} ({n})");
            }
            name
        })
        .collect()
}

fn generated_headers(count: usize) -> Vec<String> {
    (1..=count).map(|i| format!("Column{i}")).collect()
}

fn headers_from(first: &StringRecord, has_headers: bool) -> Vec<String> {
    if has_headers {
        unique_headers(first)
    } else {
        generated_headers(first.len())
    }
}

/// Parse a whole document. Cells are kept exactly as written; rows whose field
/// count differs from the first record are an error.
pub fn parse(content: &str, has_headers: bool) -> Result<Table, String> {
    let content = strip_bom(content);
    let mut records = reader(content, detect_delimiter(content), false).into_records();

    let Some(first) = records.next().transpose().map_err(|e| e.to_string())? else {
        return Ok(Table {
            headers: Vec::new(),
            rows: Vec::new(),
        });
    };

    let headers = headers_from(&first, has_headers);
    let mut rows = Vec::new();
    if !has_headers {
        rows.push(first);
    }
    for record in records {
        rows.push(record.map_err(|e| e.to_string())?);
    }
    Ok(Table { headers, rows })
}

/// Only the column names, as `parse` would produce them.
pub fn read_headers(content: &str, has_headers: bool) -> Result<Vec<String>, String> {
    let content = strip_bom(content);
    let first = reader(content, detect_delimiter(content), false)
        .into_records()
        .next()
        .transpose()
        .map_err(|e| e.to_string())?;
    Ok(first.map_or_else(Vec::new, |first| headers_from(&first, has_headers)))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn cells(table: &Table) -> Vec<Vec<&str>> {
        table.rows.iter().map(|r| r.iter().collect()).collect()
    }

    #[test]
    fn numeric_headers_stay_headers() {
        let table = parse("name,2023,2024\nbob,1,2\n", true).unwrap();
        assert_eq!(table.headers, ["name", "2023", "2024"]);
        assert_eq!(table.rows.len(), 1);
    }

    #[test]
    fn headerless_keeps_first_row() {
        let table = parse("A,x\nB,y\n", false).unwrap();
        assert_eq!(table.headers, ["Column1", "Column2"]);
        assert_eq!(cells(&table), [["A", "x"], ["B", "y"]]);
    }

    #[test]
    fn cells_are_not_trimmed_but_headers_are() {
        let table = parse(" id , v \n 1 ,\"  a  \"\n", true).unwrap();
        assert_eq!(table.headers, ["id", "v"]);
        assert_eq!(cells(&table), [[" 1 ", "  a  "]]);
    }

    #[test]
    fn duplicate_and_blank_headers_become_unique() {
        let table = parse("v,v,,v (2)\n1,2,3,4\n", true).unwrap();
        assert_eq!(table.headers, ["v", "v (2)", "Column3", "v (2) (2)"]);
    }

    #[test]
    fn detects_delimiters() {
        for (content, delimiter) in [
            ("a,b\n1,2\n", b','),
            ("a;b\n1,5;2\n", b';'),
            ("a\tb\n1\t2\n", b'\t'),
            ("a|b\n1|2\n", b'|'),
            ("name;note\nx;\"a,b,c\"\n", b';'),
            ("single\nvalue\n", b','),
            ("", b','),
        ] {
            assert_eq!(detect_delimiter(content), delimiter, "{content:?}");
        }
    }

    #[test]
    fn bom_quotes_and_empty_input() {
        let table = parse("\u{feff}id,note\n1,\"one\ntwo\"\n", true).unwrap();
        assert_eq!(table.headers, ["id", "note"]);
        assert_eq!(cells(&table), [["1", "one\ntwo"]]);
        assert!(parse("", true).unwrap().headers.is_empty());
        assert_eq!(
            read_headers("\u{feff}a;b\n1;2\n", true).unwrap(),
            ["a", "b"]
        );
    }

    #[test]
    fn ragged_rows_are_rejected_with_their_position() {
        let error = parse("id,v\n1,a\n2\n", true).unwrap_err();
        assert!(error.contains("line: 3"), "{error}");
    }
}
