//! Jaro-Winkler similarity with caller-provided buffers. In threaded WASM every
//! allocation takes one global lock, so the fuzzy matching loop must not
//! allocate; `strsim` does on every call.

#[derive(Default)]
pub struct Scratch {
    a: Vec<char>,
    b: Vec<char>,
    b_taken: Vec<bool>,
    a_matches: Vec<char>,
}

/// Same result as `strsim::jaro_winkler`.
pub fn jaro_winkler(a: &str, b: &str, scratch: &mut Scratch) -> f64 {
    let jaro = jaro(a, b, scratch);
    if jaro <= 0.7 {
        return jaro;
    }
    let prefix = a
        .chars()
        .take(4)
        .zip(b.chars())
        .take_while(|(x, y)| x == y)
        .count();
    jaro + 0.1 * prefix as f64 * (1.0 - jaro)
}

fn jaro(a: &str, b: &str, scratch: &mut Scratch) -> f64 {
    let Scratch {
        a: x,
        b: y,
        b_taken,
        a_matches,
    } = scratch;
    x.clear();
    x.extend(a.chars());
    y.clear();
    y.extend(b.chars());

    if x.is_empty() || y.is_empty() {
        return if x.len() == y.len() { 1.0 } else { 0.0 };
    }
    // Characters match when equal and no further apart than this
    let range = (x.len().max(y.len()) / 2).saturating_sub(1);

    b_taken.clear();
    b_taken.resize(y.len(), false);
    a_matches.clear();
    for (i, &c) in x.iter().enumerate() {
        let window = i.saturating_sub(range)..(i + range + 1).min(y.len());
        if let Some(j) = window.into_iter().find(|&j| !b_taken[j] && y[j] == c) {
            b_taken[j] = true;
            a_matches.push(c);
        }
    }
    if a_matches.is_empty() {
        return 0.0;
    }

    let b_matches = y.iter().zip(b_taken.iter()).filter(|(_, taken)| **taken);
    let transpositions = a_matches
        .iter()
        .zip(b_matches)
        .filter(|(x, (y, _))| x != y)
        .count()
        / 2;

    let matches = a_matches.len() as f64;
    (matches / x.len() as f64
        + matches / y.len() as f64
        + (matches - transpositions as f64) / matches)
        / 3.0
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn agrees_with_strsim() {
        let mut words: Vec<String> = [
            "",
            "a",
            "ab",
            "ba",
            "abc",
            "martha",
            "marhta",
            "dwayne",
            "duane",
            "dixon",
            "dicksonx",
            "Jon Smith",
            "John Smith",
            "Jöhn",
            "note 12x",
            "note 21",
        ]
        .map(String::from)
        .into();
        // Short strings over a small alphabet exercise windows and transpositions
        for n in 0u32..200 {
            let length = n % 9;
            words.push(
                (0..length)
                    .map(|i| char::from(b'a' + ((n * 7 + i * i * 3 + i) % 4) as u8))
                    .collect(),
            );
        }
        let mut scratch = Scratch::default();
        for a in &words {
            for b in &words {
                let (ours, theirs) = (jaro_winkler(a, b, &mut scratch), strsim::jaro_winkler(a, b));
                assert!(
                    (ours - theirs).abs() < 1e-12,
                    "{a:?} {b:?}: {ours} != {theirs}"
                );
            }
        }
    }
}
