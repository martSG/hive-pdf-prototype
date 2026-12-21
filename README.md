# The Hive: "Read issue" / "Download PDF" prototype

A static, self-contained prototype. Open `index.html` (the Issues list) on any static host or a local web server.
PDF.js needs the pages to be served over http(s), so opening the files with `file://` won't work.

## Pages

| File | What it is | What's new |
|---|---|---|
| `index.html` | Copy of the live **Issues** tab (`/search?tab=2`) | On the "Volume 2 - 2026, Issue 1" card: **Read issue** and **Download PDF**, next to the existing **Read more** |
| `issue.html` | Copy of the live issue page (`/issues/6936a2fee80c8a209e4dfdb0/detail`) | **Read issue** and **Download PDF** in the existing (empty) `.button-group` under the issue title, plus a "PDF · 40 pages · 2.6 MB" line |

Navigation between the two pages: **Issues** in the header/drawer → `index.html`; **Read more** on the demo card and the
"Volume 2 - 2026, Issue 1" link on each article → `issue.html`. All other links go to the live site. Nothing is written to it.

## New component (what to integrate)

Everything the team needs is in `assets/hive-pdf-viewer/`:

- `hive-pdf-viewer.js` is an ES module with no framework dependency. It loads PDF.js lazily on the first open.
- `hive-pdf-viewer.css` has every class prefixed with `hpv-` and reuses the site's colours and fonts.
- `pdfjs/` holds pdfjs-dist 4.10.38 (legacy build, for older Safari), Apache-2.0.

Trigger markup (the same on both pages):

```html
<button type="button" class="ant-btn ant-btn-primary hpv-btn-icon hpv-btn-read"
        data-hive-pdf-open
        data-pdf-src="/path/to/issue.pdf"
        data-pdf-title="Volume 2 - 2026, Issue 1"
        data-pdf-kicker="Issue June 2026"
        data-pdf-filename="The-Hive-Volume-2-2026-Issue-1.pdf">Read issue</button>
<a class="ant-btn ant-btn-default hpv-btn-icon hpv-btn-download" href="/path/to/issue.pdf" download>Download PDF</a>
```

In React (the live site uses React + Ant Design), import the module and call
`HivePdfViewer.open({ src, title, kicker, filename, returnFocus })` from the button's `onClick`.

The new markup in the HTML pages is wrapped in `<!-- ===== NEW ... ===== -->` comments.

### Behaviour

- Opens as a large modal over the current page. On phones it is full-screen.
- The toolbar shows the issue date and title, previous/next, a page field ("3 / 40") with a reading-progress line, zoom − / + / fit page, Download PDF, expand, and close.
- Pages render lazily as you scroll, at HiDPI resolution.
- You can close it with the ✕ button, Esc, a click on the dark backdrop, or the browser/phone **Back** button. The viewer adds a `#read-issue` history entry for this.
- After closing, the scroll position is restored and focus returns to the "Read issue" button.
- The focus stays inside the viewer while it is open. Arrow keys and PageUp/PageDown turn pages.
- `page.html#read-issue` opens the viewer straight away, so you can share a link that opens the issue.
- If the browser can't render the PDF, the viewer shows a Download PDF button instead.
- Both pages use the same component and the same PDF file.

## Prototype-only parts (do not integrate)

- `assets/css/the-hive-captured.css` holds the styles captured from the live pages.
- `assets/css/prototype-shell.css` and `assets/js/prototype-shell.js` copy what the live site does in JavaScript: switching between the desktop and mobile header at about 960px, and the mobile drawer. They also add the "Prototype" label.
- `assets/pdf/the-hive-vol2-2026-issue1.pdf` is a **demo** PDF. It has a generated cover, a contents page, and the first 4 article PDFs of the issue, which are public on the site. It is not an official issue file.

## Proposals (not confirmed details)

- No issue-level PDF exists on the site today. Where the file comes from (uploaded per issue in the admin, or generated from the article PDFs) still needs a decision.
- Button labels: "Read issue" opens the PDF, and "Read more" opens the issue page. The book and download icons are there to tell them apart.
- On the Issues list, the new actions are shown only on the demo issue. In production they would appear on every issue that has a PDF.
