# daily-brief-viewers

Standalone HTML viewers for the Daily Almanac (Walter), the DSA Caucus Brief (Ephraim), and the AI Feature Brief (Morpheus). Hosted on GitHub Pages at <https://hhh-603.github.io/daily-brief-viewers/>.

Each viewer loads its latest edition on open. The file picker and drag-and-drop stay on the page when that fetch fails (missing file, offline, or `file://`) or when the JSON does not pass validation.

## Publishing contract

Bots commit JSON to the **repository root**, in the same directory as the viewer HTML. GitHub Pages serves that directory as the site root (`.nojekyll` is already present). Do not put the live files under `examples/`. The viewers never auto-load from there.

On each publish, write the dated archive and overwrite the latest file with the same JSON body.

| Viewer | Page | Latest file (loaded on open) | Dated archive |
| --- | --- | --- | --- |
| Walter | `walter-almanac-viewer.html` | `walter-almanac-latest.json` | `almanac-YYYY-MM-DD.json` |
| Ephraim | `ephraim-dsa-brief-viewer.html` | `ephraim-dsa-brief-latest.json` | `dsa-brief-YYYY-MM-DD.json` |
| Morpheus | `morpheus-ai-brief-viewer.html` | `morpheus-ai-brief-latest.json` | `ai-brief-YYYY-MM-DD.json` |

Resolved URLs:

- <https://hhh-603.github.io/daily-brief-viewers/walter-almanac-latest.json>
- <https://hhh-603.github.io/daily-brief-viewers/ephraim-dsa-brief-latest.json>
- <https://hhh-603.github.io/daily-brief-viewers/morpheus-ai-brief-latest.json>

The fetch is relative to the page, uses `cache: 'no-store'`, and adds a cache-busting `t` query so a fresh daily commit is picked up.

A specific file in that same directory can be opened with a `file` query, for example `walter-almanac-viewer.html?file=almanac-2026-12-06.json`. The value must be a plain filename ending in `.json` (letters, digits, `.`, `_`, `-`, and no `..` or slashes). Anything else is ignored and the latest file is loaded instead.

## JSON shape

All three viewers run the same checks. A picked file and a fetched file go through this validation unchanged.

```json
{
  "title": "required non-empty string",
  "date": "optional string",
  "type": "optional string",
  "sections": [
    {
      "heading": "required non-empty string",
      "content": "required string"
    }
  ]
}
```

- The root must be a JSON object.
- `title` is required and must be a non-empty string.
- `date` and `type` may be omitted. If present, each must be a string. They are shown in the header when non-empty.
- `sections` is required and must be an array. It may be empty.
- Each section must be an object with a non-empty string `heading` and a string `content` (`content` may be empty).
- `content` is Markdown, escaped before it is shown. A blank line starts a paragraph and a single newline is a line break. The viewers render `**bold**`, `*italic*`, headings (`#` through `######`, placed below the section heading), `>` blockquotes, ordered and unordered lists, inline code, `[text](url)` links, bare `http`/`https`/`mailto` URLs, and horizontal rules. Any other HTML in the JSON is shown as text. Links use only those three schemes and open with `rel="noopener"`.

`examples/` holds one valid fixture per viewer. Those files document the shape only. They are not the files the pages auto-load.
