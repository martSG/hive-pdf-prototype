# The Hive: inline issue PDF reader (prototype)

A static, self-contained prototype. Open `index.html` (the Issues list) on any static host or a local web server.
PDF.js needs the pages to be served over http(s), so opening the files with `file://` won't work.

## Pages

| File | What it is | What's new |
|---|---|---|
| `index.html` | Copy of the live **Issues** tab (`/search?tab=2`) | On the "Volume 2 - 2026, Issue 1" card, an inline PDF reader replaces the cover image. **Read more** stays as the link to the issue page |
| `issue.html` | Copy of the live issue page (`/issues/6936a2fee80c8a209e4dfdb0/detail`) | The same inline PDF reader replaces the cover image on the left |

Navigation between the two pages: **Issues** in the header/drawer → `index.html`; **Read more** on the demo card and the
"Volume 2 - 2026, Issue 1" link on each article → `issue.html`. All other links (header, footer, other issues, articles, social and mail links) open `stub.html`, a "not part of the prototype" page, so nobody lands on the live site by mistake. `assets/js/prototype-shell.js` also catches any remaining off-site link.

## New component (what to integrate)

Everything the team needs is in `assets/hive-pdf-viewer/`:

- `hive-pdf-viewer.js` is an ES module with no framework dependency. It loads PDF.js lazily on the first open.
- `hive-pdf-viewer.css` has every class prefixed with `hpv-` and reuses the site's colours and fonts.
- `pdfjs/` holds pdfjs-dist 4.10.38 (legacy build, for older Safari), Apache-2.0.

Inline reader markup (it goes where `<img class="issue-image">` was):

```html
<div data-hive-pdf-inline
     data-pdf-src="/path/to/issue.pdf"
     data-pdf-title="Volume 2 - 2026, Issue 1"
     data-pdf-kicker="Issue June 2026"
     data-pdf-filename="The-Hive-Volume-2-2026-Issue-1.pdf"
     data-pdf-poster="/path/to/cover.png"></div>
<script type="module" src="assets/hive-pdf-viewer/hive-pdf-viewer.js"></script>
```

In React, render the same `div` and mount it with the module. The module also exports
`HivePdfViewer.open({ src, title, kicker, filename, startPage })` for the full-screen view.

Layout note: the cover image used to stretch the issue page container, because of its intrinsic width.
The CSS keeps `.issue-main-content > .ant-row` at full width so the layout stays the same.

The new markup in the HTML pages is wrapped in `<!-- ===== NEW ... ===== -->` comments.

### Behaviour (modelled on the BOA flipbook example)

- **Inline reader** in place of the cover. It shows one page at a time. Before the PDF loads, it shows the cover image.
  - Page through it with the ‹ › arrows on the page, the keyboard (← →, when the reader has focus), or a swipe on touch screens.
  - The bottom bar has a "3 / 40" counter, a slider for jumping to any page, **Download PDF**, and **Full screen**.
  - The PDF loads only when the reader gets near the viewport. Neighbouring pages are pre-fetched.
- **Full screen** (the expand icon, or a click on the page) opens the large viewer at the same page. It has a continuous page scroll, zoom and Download PDF.
  - Close it with ✕, Esc, a click on the backdrop, or the browser/phone **Back** button.
  - After closing, the page keeps its scroll position, and the inline reader jumps to the page you were reading.
- Both pages use the same component and the same PDF. The PDF is loaded once and shared between the inline and full-screen views.
- `issue.html#read-issue` opens the full-screen view straight away, so you can share it as a link.

## Prototype-only parts (do not integrate)

- `assets/css/the-hive-captured.css` holds the styles captured from the live pages.
- `assets/css/prototype-shell.css` and `assets/js/prototype-shell.js` copy what the live site does in JavaScript: switching between the desktop and mobile header at about 960px, and the mobile drawer. They also add the "Prototype" label.
- `assets/pdf/the-hive-vol2-2026-issue1.pdf` is a **demo** PDF. It has a generated cover, a contents page, and the first 4 article PDFs of the issue, which are public on the site. It is not an official issue file.

## Proposals (not confirmed details)

- No issue-level PDF exists on the site today. Where the file comes from (uploaded per issue in the admin, or generated from the article PDFs) still needs a decision.
- On the Issues list, the reader replaces the cover only on the demo issue. In production it would do this on every issue that has a PDF, and show the plain cover for issues without one.
- The reader is the same width as the cover was (about 350px on desktop), so small text is readable only in full screen. A wider left column is an option, but it would change the current layout.
