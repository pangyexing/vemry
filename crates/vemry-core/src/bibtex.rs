//! BibTeX in and out: a reference library as notes. An entry becomes a note whose
//! frontmatter carries the record (`citekey`, `authors`, `year`, `venue`, `doi`,
//! `source`, and every other field under its own BibTeX name), and a note that carries
//! such a record — or just a `source`, as a clipped page does — becomes an entry again.
//! The frontmatter is the record: nothing of an entry is kept anywhere else, so what
//! is edited in the note is what is exported.
//!
//! Pure text in, text out: no file is read here and nothing is fetched (a DOI is kept
//! as written and turned into its `https://doi.org/` address, never looked up).

use std::collections::{BTreeSet, HashMap};

use serde_yaml::{Mapping, Value};

/// One entry of a `.bib` file: `@kind{key, name = value, …}`, the values already
/// plain text (braces, quotes, `#` concatenation and LaTeX accents resolved).
#[derive(Clone, Debug, Default, PartialEq, Eq)]
pub struct BibEntry {
    /// Lower case: `article`, `inproceedings`, `misc`, …
    pub kind: String,
    pub key: String,
    /// In the order written, names lower case.
    pub fields: Vec<(String, String)>,
}

impl BibEntry {
    pub fn get(&self, name: &str) -> Option<&str> {
        self.fields.iter().find(|(k, _)| k == name).map(|(_, v)| v.as_str()).filter(|v| !v.is_empty())
    }
}

/// The folder imported references are written to.
pub const REFERENCES_DIR: &str = "references";

/// The frontmatter keys an entry's own fields are stored under when the name differs.
const AUTHORS: &str = "authors";
const VENUE: &str = "venue";
const SOURCE: &str = "source";
const CITEKEY: &str = "citekey";
const KIND: &str = "type";

/// BibTeX fields a note's frontmatter may carry under their own names, exported as they are.
const PASS_THROUGH: &[&str] = &[
    "volume", "number", "pages", "publisher", "editor", "series", "edition", "month", "isbn", "issn", "address", "institution", "school",
    "organization", "howpublished", "note", "eprint", "archiveprefix", "primaryclass", "keywords", "urldate", "language",
];

/// Every entry of a `.bib` text, in order. Forgiving, as the files in the wild need:
/// what cannot be read as an entry is skipped, not an error; `@comment` and
/// `@preamble` are passed over; `@string` abbreviations are expanded.
pub fn parse_bibtex(text: &str) -> Vec<BibEntry> {
    let mut p = Parser { chars: text.chars().collect(), at: 0, strings: HashMap::new() };
    let mut out = Vec::new();
    while p.seek('@') {
        p.at += 1;
        let kind = p.word().to_ascii_lowercase();
        p.space();
        let Some(close) = p.open() else { continue };
        match kind.as_str() {
            "comment" | "preamble" => p.skip_group(close),
            "string" => {
                if let Some((name, value)) = p.field(close) {
                    p.strings.insert(name, value);
                }
                p.skip_group(close);
            }
            "" => p.skip_group(close),
            _ => {
                let key = p.until(&[',', close]).trim().to_string();
                let mut fields = Vec::new();
                while p.peek() == Some(',') {
                    p.at += 1;
                    match p.field(close) {
                        Some((name, value)) => fields.push((name, clean(&value))),
                        None => break,
                    }
                }
                p.skip_group(close);
                if !key.is_empty() || !fields.is_empty() {
                    out.push(BibEntry { kind, key, fields });
                }
            }
        }
    }
    out
}

struct Parser {
    chars: Vec<char>,
    at: usize,
    strings: HashMap<String, String>,
}

impl Parser {
    fn peek(&self) -> Option<char> {
        self.chars.get(self.at).copied()
    }

    fn seek(&mut self, c: char) -> bool {
        while let Some(x) = self.peek() {
            if x == c {
                return true;
            }
            self.at += 1;
        }
        false
    }

    fn space(&mut self) {
        while self.peek().is_some_and(char::is_whitespace) {
            self.at += 1;
        }
    }

    fn word(&mut self) -> String {
        let start = self.at;
        while self.peek().is_some_and(|c| c.is_alphanumeric() || matches!(c, '_' | '-' | ':' | '.' | '+' | '/')) {
            self.at += 1;
        }
        self.chars[start..self.at].iter().collect()
    }

    /// The opening delimiter of an entry, answered with the one that closes it.
    fn open(&mut self) -> Option<char> {
        let close = match self.peek()? {
            '{' => '}',
            '(' => ')',
            _ => return None,
        };
        self.at += 1;
        Some(close)
    }

    fn until(&mut self, stops: &[char]) -> String {
        let start = self.at;
        while self.peek().is_some_and(|c| !stops.contains(&c)) {
            self.at += 1;
        }
        self.chars[start..self.at].iter().collect()
    }

    /// Past the end of the entry being read: the delimiter that closes it, braces balanced
    /// on the way. An `@` outside every value is the next entry beginning — this one broke
    /// off, and it is left where it is for the caller to read.
    fn skip_group(&mut self, close: char) {
        let mut depth = 0usize;
        while let Some(c) = self.peek() {
            if c == '@' && depth == 0 {
                return;
            }
            self.at += 1;
            match c {
                '{' => depth += 1,
                '}' if depth > 0 => depth -= 1,
                c if c == close && depth == 0 => return,
                _ => {}
            }
        }
    }

    /// `name = value`, the value's parts joined; None at the entry's end or on anything else.
    fn field(&mut self, close: char) -> Option<(String, String)> {
        self.space();
        if self.peek() == Some(close) {
            return None;
        }
        let name = self.word().to_ascii_lowercase();
        self.space();
        if name.is_empty() || self.peek() != Some('=') {
            return None;
        }
        self.at += 1;
        let mut value = String::new();
        loop {
            self.space();
            match self.peek()? {
                '{' => {
                    self.at += 1;
                    value.push_str(&self.braced());
                }
                '"' => {
                    self.at += 1;
                    value.push_str(&self.quoted());
                }
                _ => {
                    let word = self.word();
                    if word.is_empty() {
                        return None;
                    }
                    // A bare word is a number or an abbreviation; one nobody defined stands for itself (jan, feb, …)
                    value.push_str(self.strings.get(&word.to_ascii_lowercase()).map(String::as_str).unwrap_or(&word));
                }
            }
            self.space();
            if self.peek() == Some('#') {
                self.at += 1;
            } else {
                return Some((name, value));
            }
        }
    }

    /// The text of a `{…}` value, its inner braces kept for `clean` to read.
    fn braced(&mut self) -> String {
        let start = self.at;
        let mut depth = 0usize;
        while let Some(c) = self.peek() {
            match c {
                '{' => depth += 1,
                '}' if depth == 0 => break,
                '}' => depth -= 1,
                _ => {}
            }
            self.at += 1;
        }
        let text = self.chars[start..self.at].iter().collect();
        self.at += 1;
        text
    }

    /// The text of a `"…"` value; a quote inside braces does not end it.
    fn quoted(&mut self) -> String {
        let start = self.at;
        let mut depth = 0usize;
        while let Some(c) = self.peek() {
            match c {
                '{' => depth += 1,
                '}' if depth > 0 => depth -= 1,
                '"' if depth == 0 => break,
                _ => {}
            }
            self.at += 1;
        }
        let text = self.chars[start..self.at].iter().collect();
        self.at += 1;
        text
    }
}

/// A value as plain text: LaTeX accents and escapes as the characters they stand
/// for, formatting commands dropped around their argument, the braces that only
/// protect capitals removed, whitespace collapsed.
fn clean(raw: &str) -> String {
    let chars: Vec<char> = raw.chars().collect();
    let mut out = String::with_capacity(raw.len());
    let mut i = 0;
    while i < chars.len() {
        let c = chars[i];
        match c {
            '\\' => {
                i += 1;
                let Some(&next) = chars.get(i) else { break };
                if let Some(mark) = accent_mark(next) {
                    // \"o, \"{o}, \'{e}: the accent, then its letter with or without braces
                    i += 1;
                    while chars.get(i).is_some_and(|c| *c == '{' || c.is_whitespace()) {
                        i += 1;
                    }
                    if let Some(&letter) = chars.get(i) {
                        // \i and \j are the dotless letters an accent sits on
                        let letter = if letter == '\\' {
                            i += 1;
                            chars.get(i).copied().unwrap_or('i')
                        } else {
                            letter
                        };
                        out.push_str(&accented(letter, mark));
                        i += 1;
                    }
                } else if next.is_ascii_alphabetic() {
                    let start = i;
                    while chars.get(i).is_some_and(char::is_ascii_alphabetic) {
                        i += 1;
                    }
                    let name: String = chars[start..i].iter().collect();
                    match letter_command(&name) {
                        Some(text) => out.push_str(text),
                        // \c{c} and its kind take an argument; \textit{…}, \emph{…}, \url{…} leave theirs
                        None if name == "c" => {
                            while chars.get(i).is_some_and(|c| *c == '{' || c.is_whitespace()) {
                                i += 1;
                            }
                            if let Some(&letter) = chars.get(i) {
                                out.push_str(&accented(letter, '\u{0327}'));
                                i += 1;
                            }
                        }
                        None => {}
                    }
                    // the space that ends a command name is not text
                    if chars.get(i) == Some(&' ') && letter_command(&name).is_some() {
                        i += 1;
                    }
                } else {
                    // \& \% \_ \$ \# \{ \}: the character itself
                    out.push(next);
                    i += 1;
                }
            }
            '{' | '}' => i += 1,
            '~' => {
                out.push(' ');
                i += 1;
            }
            '-' if chars.get(i + 1) == Some(&'-') => {
                let em = chars.get(i + 2) == Some(&'-');
                out.push(if em { '—' } else { '–' });
                i += if em { 3 } else { 2 };
            }
            _ => {
                out.push(c);
                i += 1;
            }
        }
    }
    out.split_whitespace().collect::<Vec<_>>().join(" ")
}

/// The combining mark a LaTeX accent command stands for.
fn accent_mark(c: char) -> Option<char> {
    Some(match c {
        '"' => '\u{0308}',
        '\'' => '\u{0301}',
        '`' => '\u{0300}',
        '^' => '\u{0302}',
        '~' => '\u{0303}',
        '=' => '\u{0304}',
        '.' => '\u{0307}',
        _ => return None,
    })
}

/// A letter under a combining mark, composed where Unicode has the single character.
fn accented(letter: char, mark: char) -> String {
    use unicode_normalization::UnicodeNormalization;
    [letter, mark].iter().collect::<String>().nfc().collect()
}

/// The commands that are a letter of their own.
fn letter_command(name: &str) -> Option<&'static str> {
    Some(match name {
        "ss" => "ß",
        "o" => "ø",
        "O" => "Ø",
        "aa" => "å",
        "AA" => "Å",
        "ae" => "æ",
        "AE" => "Æ",
        "oe" => "œ",
        "OE" => "Œ",
        "l" => "ł",
        "L" => "Ł",
        "i" => "ı",
        _ => return None,
    })
}

/// The people of an `author` or `editor` field, each as "First Last": the field
/// lists them joined by " and ", most often as "Last, First".
pub fn people(field: &str) -> Vec<String> {
    let mut out = Vec::new();
    let mut rest = field;
    loop {
        // " and " in any case; a name cannot hold it
        let cut = rest.to_ascii_lowercase().find(" and ");
        let (one, more) = match cut {
            Some(i) => (&rest[..i], Some(&rest[i + 5..])),
            None => (rest, None),
        };
        let one = one.trim();
        if !one.is_empty() {
            out.push(match one.split_once(',') {
                Some((last, first)) if !first.trim().is_empty() => format!("{} {}", first.trim(), last.trim()),
                _ => one.trim_end_matches(',').to_string(),
            });
        }
        match more {
            Some(m) => rest = m,
            None => return out,
        }
    }
}

/// The note an entry becomes: its file stem (the cite key, made a legal file name)
/// and its Markdown. The frontmatter is the record; the body is the title, one line
/// of who, where and when, and the abstract as a quotation when there is one.
pub fn reference_note(entry: &BibEntry) -> (String, String) {
    let title = entry.get("title").unwrap_or(&entry.key).to_string();
    let authors = entry.get("author").map(people).unwrap_or_default();
    let venue = entry.get("journal").or_else(|| entry.get("booktitle")).map(str::to_string);
    let doi = entry.get("doi").map(|d| d.trim_start_matches("https://doi.org/").trim_start_matches("http://dx.doi.org/").to_string());
    let source = entry.get("url").map(str::to_string).or_else(|| doi.as_ref().map(|d| format!("https://doi.org/{d}")));

    let mut fm = Mapping::new();
    let mut put = |key: &str, value: Value| {
        fm.insert(Value::String(key.into()), value);
    };
    put("title", Value::String(title.clone()));
    if !authors.is_empty() {
        put(AUTHORS, Value::Sequence(authors.iter().cloned().map(Value::String).collect()));
    }
    if let Some(year) = entry.get("year") {
        // A year that is a number is one; "in press" stays the words it is
        put("year", year.parse::<u64>().map(|y| Value::Number(y.into())).unwrap_or_else(|_| Value::String(year.into())));
    }
    if let Some(v) = &venue {
        put(VENUE, Value::String(v.clone()));
    }
    if let Some(d) = &doi {
        put("doi", Value::String(d.clone()));
    }
    if let Some(s) = &source {
        put(SOURCE, Value::String(s.clone()));
    }
    if !entry.key.is_empty() {
        put(CITEKEY, Value::String(entry.key.clone()));
    }
    put(KIND, Value::String(entry.kind.clone()));
    for (name, value) in &entry.fields {
        if PASS_THROUGH.contains(&name.as_str()) && !value.is_empty() {
            put(name, Value::String(value.clone()));
        }
    }
    put("tags", Value::Sequence(vec![Value::String("reference".into())]));

    let yaml = serde_yaml::to_string(&fm).unwrap_or_default();
    let mut line = Vec::new();
    if !authors.is_empty() {
        line.push(join_people(&authors));
    }
    match (&venue, entry.get("year")) {
        (Some(v), Some(y)) => line.push(format!("*{v}*, {y}")),
        (Some(v), None) => line.push(format!("*{v}*")),
        (None, Some(y)) => line.push(y.to_string()),
        (None, None) => {}
    }
    let mut body = format!("# {title}\n");
    if !line.is_empty() || source.is_some() {
        body.push('\n');
        body.push_str(&line.join(". "));
        if let Some(s) = &source {
            if !line.is_empty() {
                body.push_str(". ");
            }
            body.push_str(&format!("<{s}>"));
        }
        body.push('\n');
    }
    if let Some(abs) = entry.get("abstract") {
        body.push_str(&format!("\n> {abs}\n"));
    }
    let stem = crate::sanitize_filename(if entry.key.is_empty() { &title } else { &entry.key });
    (stem, format!("---\n{yaml}---\n\n{body}"))
}

fn join_people(names: &[String]) -> String {
    match names {
        [] => String::new(),
        [one] => one.clone(),
        [init @ .., last] => format!("{} and {last}", init.join(", ")),
    }
}

/// A YAML scalar or list as the strings it holds.
fn strings(value: &Value) -> Vec<String> {
    match value {
        Value::String(s) => vec![s.trim().to_string()],
        Value::Number(n) => vec![n.to_string()],
        Value::Sequence(items) => items.iter().flat_map(strings).collect(),
        _ => vec![],
    }
    .into_iter()
    .filter(|s| !s.is_empty())
    .collect()
}

/// The entry a note stands for, read off its frontmatter: a note is a source when it
/// carries a `citekey`, a `doi` or a `source` — an imported reference, a paper under
/// study, a clipped page. None for every other note. `title` is the note's title,
/// `extra` the frontmatter keys the index does not interpret.
pub fn entry_of_note(title: &str, extra: &Mapping) -> Option<BibEntry> {
    let get = |key: &str| extra.get(Value::String(key.into())).map(strings).unwrap_or_default();
    let one = |key: &str| get(key).into_iter().next();
    let (citekey, doi, source) = (one(CITEKEY), one("doi"), one(SOURCE));
    if citekey.is_none() && doi.is_none() && source.is_none() {
        return None;
    }
    let authors = get(AUTHORS);
    let year = one("year");
    let venue = one(VENUE);
    let kind = one(KIND).map(|k| k.to_ascii_lowercase()).filter(|k| !k.is_empty() && k.chars().all(|c| c.is_ascii_alphabetic()));
    // What the record does not say is read off what it has: a venue makes an article, a bare address a web page
    let kind = kind.unwrap_or_else(|| if venue.is_some() { "article".into() } else { "misc".into() });
    let mut fields: Vec<(String, String)> = vec![("title".into(), title.to_string())];
    if !authors.is_empty() {
        fields.push(("author".into(), authors.join(" and ")));
    }
    if let Some(y) = &year {
        fields.push(("year".into(), y.clone()));
    }
    if let Some(v) = venue {
        let name = if matches!(kind.as_str(), "inproceedings" | "incollection" | "conference") { "booktitle" } else { "journal" };
        fields.push((name.into(), v));
    }
    if let Some(d) = doi {
        fields.push(("doi".into(), d));
    }
    if let Some(s) = source {
        fields.push(("url".into(), s));
    }
    for name in PASS_THROUGH {
        if let Some(v) = one(name) {
            fields.push(((*name).into(), v));
        }
    }
    // A clipped page says when it was read: the day of its `clipped` stamp
    if !fields.iter().any(|(k, _)| k == "urldate") {
        if let Some(day) = one("clipped").and_then(|c| c.get(..10).map(str::to_string)) {
            fields.push(("urldate".into(), day));
        }
    }
    let key = citekey.unwrap_or_else(|| make_key(&authors, year.as_deref(), title));
    Some(BibEntry { kind, key, fields })
}

/// A cite key for a record that has none: the first author's family name, the year,
/// the first word of the title that says something — `vaswani2017attention`.
fn make_key(authors: &[String], year: Option<&str>, title: &str) -> String {
    let ascii = |s: &str| -> String {
        use unicode_normalization::UnicodeNormalization;
        s.nfd().filter(char::is_ascii_alphanumeric).collect::<String>().to_ascii_lowercase()
    };
    // "Vaswani et al." names its first author first; "Ashish Vaswani" names the family last
    let family = authors
        .first()
        .and_then(|a| if a.to_ascii_lowercase().contains(" et al") { a.split_whitespace().next() } else { a.split_whitespace().last() })
        .map(ascii)
        .unwrap_or_default();
    let word = title
        .split(|c: char| !c.is_alphanumeric())
        .map(ascii)
        .find(|w| w.len() > 3 && !matches!(w.as_str(), "with" | "from" | "that" | "this" | "what" | "when" | "source"))
        .unwrap_or_default();
    let key = format!("{family}{}{word}", year.map(ascii).unwrap_or_default());
    if key.is_empty() { "ref".into() } else { key }
}

/// Entries as a `.bib` text. Keys are made unique (`key`, `keya`, `keyb`, …) and
/// values written in braces, with the characters LaTeX reads as commands escaped
/// everywhere but in an address.
pub fn format_bibtex(entries: &[BibEntry]) -> String {
    let mut taken: BTreeSet<String> = BTreeSet::new();
    let mut out = String::new();
    for e in entries {
        let mut key = e.key.clone();
        let mut suffix = b'a';
        while !taken.insert(key.to_ascii_lowercase()) {
            key = format!("{}{}", e.key, suffix as char);
            suffix = suffix.saturating_add(1);
        }
        out.push_str(&format!("@{}{{{key},\n", e.kind));
        for (name, value) in &e.fields {
            let verbatim = matches!(name.as_str(), "url" | "doi" | "eprint" | "urldate");
            let value = if verbatim { value.clone() } else { escape(value) };
            out.push_str(&format!("  {name} = {{{value}}},\n"));
        }
        out.push_str("}\n\n");
    }
    out
}

fn escape(value: &str) -> String {
    let mut out = String::with_capacity(value.len());
    for c in value.chars() {
        if matches!(c, '&' | '%' | '$' | '#' | '_') {
            out.push('\\');
        }
        // An unbalanced brace would end the value early
        if !matches!(c, '{' | '}') {
            out.push(c);
        }
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    const SAMPLE: &str = r#"
% a library export
@comment{ ignored {with braces} }
@string{nips = "Advances in Neural Information Processing Systems"}
@inproceedings{vaswani2017attention,
  title     = {Attention Is All You Need},
  author    = {Vaswani, Ashish and Shazeer, Noam and {\L}ukasz Kaiser},
  booktitle = nips,
  year      = 2017,
  pages     = {5998--6008},
  url       = {https://arxiv.org/abs/1706.03762},
  abstract  = {The dominant sequence transduction models are based on complex recurrent
               or convolutional neural networks.}
}

@article(ebbinghaus1885,
  author = "Ebbinghaus, Hermann",
  title = "{\"U}ber das Ged{\"a}chtnis: Untersuchungen zur experimentellen Psychologie",
  journal = "Duncker " # "\& Humblot",
  year = "1885",
  doi = {10.1000/xyz_123}
)
@misc{broken, title =
@misc{after, title = {Still read}, year = {in press}}
"#;

    #[test]
    fn entries_are_read_with_their_values_as_plain_text() {
        let entries = parse_bibtex(SAMPLE);
        let keys: Vec<&str> = entries.iter().map(|e| e.key.as_str()).collect();
        assert_eq!(keys, ["vaswani2017attention", "ebbinghaus1885", "broken", "after"]);
        let v = &entries[0];
        assert_eq!(v.kind, "inproceedings");
        assert_eq!(v.get("title"), Some("Attention Is All You Need"));
        assert_eq!(v.get("booktitle"), Some("Advances in Neural Information Processing Systems"), "a @string is expanded");
        assert_eq!(v.get("year"), Some("2017"));
        assert_eq!(v.get("pages"), Some("5998–6008"));
        assert!(v.get("abstract").unwrap().contains("recurrent or convolutional"), "a value's line breaks are spaces");
        assert_eq!(people(v.get("author").unwrap()), ["Ashish Vaswani", "Noam Shazeer", "Łukasz Kaiser"]);
        let e = &entries[1];
        assert_eq!(e.get("title"), Some("Über das Gedächtnis: Untersuchungen zur experimentellen Psychologie"));
        assert_eq!(e.get("journal"), Some("Duncker & Humblot"), "parts joined by # and an escaped ampersand");
        assert_eq!(entries[3].get("title"), Some("Still read"), "an entry that breaks off does not take the next one with it");
    }

    #[test]
    fn an_entry_becomes_a_note_whose_frontmatter_is_the_record() {
        let entries = parse_bibtex(SAMPLE);
        let (stem, note) = reference_note(&entries[0]);
        assert_eq!(stem, "vaswani2017attention");
        let parsed = crate::parser::parse_note(&note);
        assert_eq!(parsed.frontmatter.title.as_deref(), Some("Attention Is All You Need"));
        assert_eq!(parsed.frontmatter.tags, ["reference"]);
        let extra = &parsed.frontmatter.extra;
        assert_eq!(extra.get("year"), Some(&Value::Number(2017.into())));
        assert_eq!(extra.get("citekey"), Some(&Value::String("vaswani2017attention".into())));
        assert_eq!(extra.get("source"), Some(&Value::String("https://arxiv.org/abs/1706.03762".into())));
        assert_eq!(extra.get("pages"), Some(&Value::String("5998–6008".into())));
        assert!(note.contains("# Attention Is All You Need\n\nAshish Vaswani, Noam Shazeer and Łukasz Kaiser. *Advances in Neural Information Processing Systems*, 2017. <https://arxiv.org/abs/1706.03762>\n"));
        assert!(note.contains("\n> The dominant sequence transduction models"));
        // a DOI is its address, written without being looked up
        let (_, e) = reference_note(&entries[1]);
        assert!(e.contains("source: https://doi.org/10.1000/xyz_123"));
        // a year that is not a number stays words
        assert!(reference_note(&entries[3]).1.contains("year: in press"));
    }

    #[test]
    fn a_reference_note_exports_as_the_entry_it_came_from() {
        let entries = parse_bibtex(SAMPLE);
        let (_, note) = reference_note(&entries[0]);
        let parsed = crate::parser::parse_note(&note);
        let back = entry_of_note(parsed.frontmatter.title.as_deref().unwrap(), &parsed.frontmatter.extra).unwrap();
        assert_eq!(back.kind, "inproceedings");
        assert_eq!(back.key, "vaswani2017attention");
        assert_eq!(back.get("author"), Some("Ashish Vaswani and Noam Shazeer and Łukasz Kaiser"));
        assert_eq!(back.get("booktitle"), Some("Advances in Neural Information Processing Systems"));
        assert_eq!(back.get("pages"), Some("5998–6008"));
        let text = format_bibtex(&[back.clone(), back]);
        assert!(text.starts_with("@inproceedings{vaswani2017attention,\n  title = {Attention Is All You Need},\n"));
        assert!(text.contains("@inproceedings{vaswani2017attentiona,"), "a repeated key is told apart");
        // and the text reads back as the same record
        assert_eq!(parse_bibtex(&text)[0].get("booktitle"), Some("Advances in Neural Information Processing Systems"));
    }

    #[test]
    fn a_clipped_page_and_a_paper_under_study_are_sources_and_a_plain_note_is_not() {
        let clip = crate::parser::parse_note("---\ntitle: Memory, Chapter 7\nsource: https://example.org/memory7\nclipped: 2026-09-29T21:04:00+02:00\n---\n\ntext\n");
        let e = entry_of_note("Memory, Chapter 7", &clip.frontmatter.extra).unwrap();
        assert_eq!((e.kind.as_str(), e.key.as_str()), ("misc", "memory"));
        assert_eq!(e.get("url"), Some("https://example.org/memory7"));
        assert_eq!(e.get("urldate"), Some("2026-09-29"));
        let paper = crate::parser::parse_note("---\ntitle: Source — Attention Is All You Need\nauthors: Vaswani et al.\nyear: 2017\nsource: https://arxiv.org/abs/1706.03762\n---\n");
        let p = entry_of_note("Attention Is All You Need", &paper.frontmatter.extra).unwrap();
        assert_eq!(p.key, "vaswani2017attention");
        assert_eq!(p.get("author"), Some("Vaswani et al."));
        let plain = crate::parser::parse_note("---\ntitle: Journal\nstatus: draft\n---\n");
        assert!(entry_of_note("Journal", &plain.frontmatter.extra).is_none());
        assert_eq!(format_bibtex(&[BibEntry { kind: "misc".into(), key: "k".into(), fields: vec![("title".into(), "R&D at 50% {cost}".into()), ("url".into(), "https://a.b/c_d".into())] }]), "@misc{k,\n  title = {R\\&D at 50\\% cost},\n  url = {https://a.b/c_d},\n}\n\n");
    }
}
