use std::borrow::Cow;

use serde::Deserialize;

#[derive(Debug, Clone, Copy, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "kebab-case")]
pub enum Mode {
    PrimaryKey,
    ContentMatch,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CompareOptions {
    pub mode: Mode,
    pub key_columns: Vec<String>,
    pub excluded_columns: Vec<String>,
    pub case_sensitive: bool,
    pub ignore_whitespace: bool,
    pub ignore_empty_vs_null: bool,
    pub has_headers: bool,
}

impl CompareOptions {
    /// The form of a cell used to decide whether two cells are equal.
    pub fn normalize<'a>(&self, value: &'a str) -> Cow<'a, str> {
        let value = self.strip(value);
        let already_lowercase = value
            .bytes()
            .all(|b| b.is_ascii() && !b.is_ascii_uppercase());
        if self.case_sensitive || already_lowercase {
            Cow::Borrowed(value)
        } else {
            Cow::Owned(value.to_lowercase())
        }
    }

    /// Whether two cells count as equal. Unlike comparing `normalize` results
    /// this never allocates, which matters inside parallel loops.
    pub fn equal(&self, a: &str, b: &str) -> bool {
        let (a, b) = (self.strip(a), self.strip(b));
        if self.case_sensitive {
            return a == b;
        }
        a.chars()
            .flat_map(char::to_lowercase)
            .eq(b.chars().flat_map(char::to_lowercase))
    }

    /// The whitespace and empty-value rules, everything but letter case
    fn strip<'a>(&self, value: &'a str) -> &'a str {
        let value = if self.ignore_whitespace {
            value.trim()
        } else {
            value
        };
        if self.ignore_empty_vs_null {
            let trimmed = value.trim();
            if trimmed.is_empty() || trimmed.eq_ignore_ascii_case("null") {
                return "";
            }
        }
        value
    }
}

#[cfg(test)]
pub(crate) fn test_options(mode: Mode, key_columns: &[&str]) -> CompareOptions {
    CompareOptions {
        mode,
        key_columns: key_columns.iter().map(|s| s.to_string()).collect(),
        excluded_columns: Vec::new(),
        case_sensitive: true,
        ignore_whitespace: true,
        ignore_empty_vs_null: false,
        has_headers: true,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn normalize_respects_every_flag() {
        let mut options = test_options(Mode::ContentMatch, &[]);
        assert_eq!(options.normalize("  Ab "), "Ab");
        options.ignore_whitespace = false;
        assert_eq!(options.normalize("  Ab "), "  Ab ");
        options.case_sensitive = false;
        assert_eq!(options.normalize("ÄB"), "äb");
        assert_eq!(options.normalize("NULL"), "null");
        options.ignore_empty_vs_null = true;
        assert_eq!(options.normalize("NULL"), "");
        assert_eq!(options.normalize("   "), "");
        assert!(options.equal("Äb", "äB") && options.equal("null", " "));
        options.case_sensitive = true;
        assert!(!options.equal("Äb", "äB"));
    }
}
