/* ==========================================================================
   Hive PDF Viewer — standalone component (prototype)

   One component, used by every page that offers "Read issue".

   Usage (no framework needed):
     <button data-hive-pdf-open
             data-pdf-src="assets/pdf/issue.pdf"
             data-pdf-title="Volume 2 - 2026, Issue 1"
             data-pdf-kicker="Issue June 2026"
             data-pdf-filename="the-hive-vol2-2026-issue1.pdf">Read issue</button>
     <script type="module" src="assets/hive-pdf-viewer/hive-pdf-viewer.js"></script>

   Or programmatically:
     import { HivePdfViewer } from './hive-pdf-viewer.js';
     HivePdfViewer.open({ src, title, kicker, filename, returnFocus });

   Behaviour
   - Opens a large modal reader above the current page (the page is not reloaded
     and its scroll position is kept), renders pages with PDF.js.
   - Close: ✕ button, Esc, click on the dark backdrop, or the browser Back button
     (the viewer adds a "#read-issue" history entry, so Back closes it on mobile).
   - Focus is trapped inside while open and returned to the trigger on close.
   - Download button always points to the same PDF file.
   ========================================================================== */

const PDFJS_URL = new URL('./pdfjs/pdf.min.mjs', import.meta.url).href;
const WORKER_URL = new URL('./pdfjs/pdf.worker.min.mjs', import.meta.url).href;
const HASH = '#read-issue';

let pdfjsPromise = null;
function loadPdfJs() {
  if (!pdfjsPromise) {
    pdfjsPromise = import(PDFJS_URL).then((lib) => {
      lib.GlobalWorkerOptions.workerSrc = WORKER_URL;
      return lib;
    });
  }
  return pdfjsPromise;
}

// One loaded document per URL, shared by the inline reader and the full-screen viewer.
const docCache = new Map();
function getDoc(src, onProgress) {
  if (!docCache.has(src)) {
    const p = loadPdfJs().then((pdfjs) => {
      const task = pdfjs.getDocument({ url: src });
      task.onProgress = (e) => onProgress && onProgress(e);
      return task.promise;
    });
    p.catch(() => docCache.delete(src));
    docCache.set(src, p);
  }
  return docCache.get(src);
}

const ICONS = {
  prev: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M15 18l-6-6 6-6"/></svg>',
  next: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M9 18l6-6-6-6"/></svg>',
  minus: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M5 12h14"/></svg>',
  plus: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>',
  fit: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>',
  expand: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/></svg>',
  shrink: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M4 14h6v6M20 10h-6V4M14 10l7-7M3 21l7-7"/></svg>',
  download: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M12 3v12M7 10l5 5 5-5M5 21h14"/></svg>',
  close: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>',
};

const ZOOM_STEPS = [0.5, 0.67, 0.8, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2, 2.5, 3];

class Viewer {
  constructor() {
    this.isOpen = false;
    this.doc = null;
    this.loadingTask = null;
    this.pages = [];          // { el, canvas, viewport1, rendered, renderTask }
    this.zoom = 1;            // multiplier of "fit width"
    this.current = 1;
    this.returnFocus = null;
    this.pushedHistory = false;
    this.renderQueue = new Set();
    this._build();
  }

  /* ---------- DOM ---------- */
  _build() {
    const o = document.createElement('div');
    o.className = 'hpv-overlay';
    o.hidden = true;
    o.innerHTML = `
      <div class="hpv-dialog" role="dialog" aria-modal="true" aria-labelledby="hpv-title">
        <div class="hpv-toolbar">
          <div class="hpv-title-wrap">
            <span class="hpv-kicker" data-ref="kicker"></span>
            <h2 class="hpv-title" id="hpv-title" data-ref="title"></h2>
          </div>
          <div class="hpv-pager" role="group" aria-label="Page navigation">
            <button type="button" class="hpv-icon-btn" data-act="prev" aria-label="Previous page">${ICONS.prev}</button>
            <label class="hpv-page-field">
              <span class="hpv-sr-only">Page</span>
              <input class="hpv-page-input" data-ref="pageInput" type="text" inputmode="numeric" value="1" aria-label="Current page">
              <span>/ <span data-ref="pageCount">–</span></span>
            </label>
            <button type="button" class="hpv-icon-btn" data-act="next" aria-label="Next page">${ICONS.next}</button>
            <span class="hpv-sep hpv-hide-mobile" aria-hidden="true"></span>
            <button type="button" class="hpv-icon-btn" data-act="zoomOut" aria-label="Zoom out">${ICONS.minus}</button>
            <span class="hpv-zoom-label" data-ref="zoomLabel" aria-live="polite">100%</span>
            <button type="button" class="hpv-icon-btn" data-act="zoomIn" aria-label="Zoom in">${ICONS.plus}</button>
            <button type="button" class="hpv-icon-btn hpv-hide-mobile" data-act="fit" aria-label="Fit page" title="Fit page">${ICONS.fit}</button>
          </div>
          <div class="hpv-tools">
            <a class="hpv-text-btn" data-ref="download" href="#" download aria-label="Download PDF">${ICONS.download}<span class="hpv-label">Download PDF</span></a>
            <button type="button" class="hpv-icon-btn hpv-hide-mobile" data-act="fullscreen" aria-label="Expand viewer" title="Expand">${ICONS.expand}</button>
            <button type="button" class="hpv-icon-btn hpv-close" data-act="close" aria-label="Close viewer" title="Close (Esc)">${ICONS.close}</button>
          </div>
        </div>
        <div class="hpv-progress" aria-hidden="true"><div class="hpv-progress-bar" data-ref="progress"></div></div>
        <div class="hpv-scroller" data-ref="scroller" tabindex="-1">
          <div class="hpv-pages" data-ref="pages"></div>
          <div class="hpv-state" data-ref="loading"><div class="hpv-spinner"></div><span data-ref="loadingText">Loading issue…</span></div>
          <div class="hpv-state" data-ref="error" hidden>
            <span>The issue could not be displayed in the browser.</span>
            <a class="hpv-text-btn" data-ref="errorDownload" href="#" download>${ICONS.download}<span>Download PDF</span></a>
          </div>
        </div>
      </div>`;
    document.body.appendChild(o);
    this.root = o;
    this.dialog = o.querySelector('.hpv-dialog');
    this.ref = {};
    o.querySelectorAll('[data-ref]').forEach((el) => (this.ref[el.dataset.ref] = el));

    o.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-act]');
      if (btn) return this._action(btn.dataset.act);
      if (e.target === o) this.close(); // backdrop
    });
    this.ref.pageInput.addEventListener('change', () => {
      const n = parseInt(this.ref.pageInput.value, 10);
      if (!Number.isNaN(n)) this.goTo(n);
      else this.ref.pageInput.value = String(this.current);
    });
    this.ref.pageInput.addEventListener('focus', () => this.ref.pageInput.select());
    this.ref.scroller.addEventListener('scroll', () => this._onScroll(), { passive: true });
    o.addEventListener('keydown', (e) => this._onKey(e));
    window.addEventListener('resize', () => this.isOpen && this._relayout());
    window.addEventListener('popstate', () => {
      if (this.isOpen && location.hash !== HASH) this.close({ fromHistory: true });
      // Browsers may restore their own scroll value on history navigation; put the reader back.
      if (this.restoreY != null) {
        const y = this.restoreY;
        this.restoreY = null;
        window.scrollTo(0, y);
        requestAnimationFrame(() => window.scrollTo(0, y));
      }
    });
  }

  _action(act) {
    switch (act) {
      case 'prev': return this.goTo(this.current - 1);
      case 'next': return this.goTo(this.current + 1);
      case 'zoomIn': return this.setZoom(ZOOM_STEPS.find((z) => z > this.zoom + 0.001) ?? this.zoom);
      case 'zoomOut': return this.setZoom([...ZOOM_STEPS].reverse().find((z) => z < this.zoom - 0.001) ?? this.zoom);
      case 'fit': return this.setZoom(1);
      case 'fullscreen': return this.toggleExpanded();
      case 'close': return this.close();
    }
  }

  _onKey(e) {
    if (e.key === 'Escape') { e.preventDefault(); this.close(); return; }
    if (e.key === 'Tab') { this._trapFocus(e); return; }
    if (e.target === this.ref.pageInput) return;
    if (e.key === 'ArrowRight' || e.key === 'PageDown') { e.preventDefault(); this.goTo(this.current + 1); }
    else if (e.key === 'ArrowLeft' || e.key === 'PageUp') { e.preventDefault(); this.goTo(this.current - 1); }
    else if ((e.key === '+' || e.key === '=') && !e.metaKey && !e.ctrlKey) this._action('zoomIn');
    else if (e.key === '-' && !e.metaKey && !e.ctrlKey) this._action('zoomOut');
  }

  _trapFocus(e) {
    const f = [...this.dialog.querySelectorAll('button:not([disabled]), a[href], input, [tabindex="0"]')]
      .filter((el) => el.offsetParent !== null);
    if (!f.length) return;
    const first = f[0], last = f[f.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  }

  /* ---------- Open / close ---------- */
  async open({ src, title = '', kicker = '', filename = '', returnFocus = null, startPage = 1, onClose = null }) {
    this.onClose = onClose;
    if (this.isOpen) this.close({ silent: true });
    this.isOpen = true;
    this.returnFocus = returnFocus || document.activeElement;
    this.scrollY = window.scrollY;

    this.ref.title.textContent = title;
    this.ref.kicker.textContent = kicker;
    this.ref.title.title = title;
    for (const a of [this.ref.download, this.ref.errorDownload]) {
      a.href = src;
      a.setAttribute('download', filename || '');
    }
    this.ref.pages.innerHTML = '';
    this.ref.pageCount.textContent = '–';
    this.ref.pageInput.value = '1';
    this.ref.loading.hidden = false;
    this.ref.loadingText.textContent = 'Loading issue…';
    this.ref.error.hidden = true;
    this.zoom = 1;
    this.current = 1;
    this._updateZoomLabel();
    this._updateProgress();

    // Add a history entry first (so the browser remembers the current scroll
    // position for it), then lock the page behind the viewer.
    if (location.hash !== HASH) {
      history.pushState({ hpv: true }, '', HASH);
      this.pushedHistory = true;
    }
    document.documentElement.classList.add('hpv-locked');
    this.root.hidden = false;
    requestAnimationFrame(() => this.root.classList.add('hpv-open'));
    this.ref.scroller.scrollTop = 0;
    this.dialog.querySelector('[data-act="close"]').focus({ preventScroll: true });

    try {
      const doc = await getDoc(src, ({ loaded, total }) => {
        if (total) this.ref.loadingText.textContent = `Loading issue… ${Math.round((loaded / total) * 100)}%`;
      });
      if (!this.isOpen) return;
      this.doc = doc;
      await this._createPages();
      this.ref.loading.hidden = true;
      this._observe();
      if (startPage > 1) this.goTo(startPage, { instant: true });
    } catch (err) {
      if (!this.isOpen) return;
      console.error('[HivePdfViewer]', err);
      this.ref.loading.hidden = true;
      this.ref.error.hidden = false;
    }
  }

  close({ fromHistory = false, silent = false } = {}) {
    if (!this.isOpen) return;
    this.isOpen = false;
    this.observer?.disconnect();
    for (const p of this.pages) p.renderTask?.cancel();
    const lastPage = this.current;
    this.doc = null;
    this.pages = [];
    this.ref.pages.innerHTML = '';
    this.root.classList.remove('hpv-open', 'hpv-fullscreen');
    this.root.hidden = true;
    document.documentElement.classList.remove('hpv-locked');
    // Keep the reader exactly where they were on the page.
    const y = this.scrollY ?? window.scrollY;
    window.scrollTo(0, y);
    this.restoreY = y;

    if (this.pushedHistory && !fromHistory) {
      this.pushedHistory = false;
      history.back();
    } else if (fromHistory) {
      this.pushedHistory = false;
    } else {
      if (location.hash === HASH) history.replaceState(history.state, '', location.pathname + location.search);
      this.restoreY = null;
    }
    if (!silent && this.returnFocus && document.contains(this.returnFocus)) {
      this.returnFocus.focus({ preventScroll: true });
    }
    const cb = this.onClose; this.onClose = null;
    if (cb) cb(lastPage);
  }

  toggleExpanded() {
    const on = this.root.classList.toggle('hpv-fullscreen');
    const btn = this.dialog.querySelector('[data-act="fullscreen"]');
    btn.innerHTML = on ? ICONS.shrink : ICONS.expand;
    btn.setAttribute('aria-label', on ? 'Reduce viewer' : 'Expand viewer');
    this._relayout();
  }

  /* ---------- Pages ---------- */
  async _createPages() {
    const n = this.doc.numPages;
    this.ref.pageCount.textContent = String(n);
    const first = await this.doc.getPage(1);
    const base = first.getViewport({ scale: 1 });
    const frag = document.createDocumentFragment();
    for (let i = 1; i <= n; i++) {
      const el = document.createElement('div');
      el.className = 'hpv-page';
      el.dataset.page = String(i);
      el.setAttribute('role', 'img');
      el.setAttribute('aria-label', `Page ${i} of ${n}`);
      const num = document.createElement('span');
      num.className = 'hpv-page-num';
      num.textContent = String(i);
      el.appendChild(num);
      frag.appendChild(el);
      this.pages.push({ el, canvas: null, w: base.width, h: base.height, rendered: 0, renderTask: null, sized: i === 1 });
    }
    this.ref.pages.appendChild(frag);
    // Real sizes for pages that differ from page 1 are applied lazily on render.
    this._relayout();
  }

  // 100% = whole page visible on desktop (like a print issue), full width on phones.
  _fitWidth() {
    const s = this.ref.scroller;
    const mobile = window.innerWidth <= 768;
    const availW = s.clientWidth - (mobile ? 16 : 32);
    let w = Math.min(availW, 980);
    const ref = this.pages[0];
    if (!mobile && ref) w = Math.min(w, (s.clientHeight - 48) * (ref.w / ref.h));
    return Math.max(200, w);
  }

  _relayout() {
    if (!this.pages.length) return;
    const anchor = this.current;
    const width = this._fitWidth() * this.zoom;
    for (const p of this.pages) {
      const scale = width / p.w;
      p.el.style.width = `${Math.round(p.w * scale)}px`;
      p.el.style.height = `${Math.round(p.h * scale)}px`;
      p.cssScale = scale;
      if (p.rendered && Math.abs(p.rendered - scale) > 0.01) p.stale = true;
    }
    this.goTo(anchor, { instant: true });
    this._renderVisible();
  }

  _observe() {
    this.observer?.disconnect();
    this.observer = new IntersectionObserver((entries) => {
      for (const e of entries) {
        const idx = Number(e.target.dataset.page) - 1;
        if (e.isIntersecting) this.renderQueue.add(idx); else this.renderQueue.delete(idx);
      }
      this._renderVisible();
    }, { root: this.ref.scroller, rootMargin: '600px 0px' });
    this.pages.forEach((p) => this.observer.observe(p.el));
  }

  _renderVisible() {
    for (const idx of this.renderQueue) this._renderPage(idx);
  }

  async _renderPage(idx) {
    const p = this.pages[idx];
    if (!p || !this.doc) return;
    if (p.rendered && !p.stale) return;
    if (p.renderTask) { if (!p.stale) return; p.renderTask.cancel(); }
    const doc = this.doc;
    try {
      const page = await doc.getPage(idx + 1);
      if (doc !== this.doc) return;
      const vp1 = page.getViewport({ scale: 1 });
      if (!p.sized && (vp1.width !== p.w || vp1.height !== p.h)) {
        p.w = vp1.width; p.h = vp1.height; p.sized = true;
        const s = (this._fitWidth() * this.zoom) / p.w;
        p.el.style.width = `${Math.round(p.w * s)}px`;
        p.el.style.height = `${Math.round(p.h * s)}px`;
        p.cssScale = s;
      }
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const scale = p.cssScale;
      const vp = page.getViewport({ scale: scale * dpr });
      const canvas = document.createElement('canvas');
      canvas.width = Math.floor(vp.width);
      canvas.height = Math.floor(vp.height);
      p.stale = false;
      p.renderTask = page.render({ canvasContext: canvas.getContext('2d'), viewport: vp });
      await p.renderTask.promise;
      p.renderTask = null;
      if (doc !== this.doc) return;
      p.canvas?.remove();
      p.canvas = canvas;
      p.el.insertBefore(canvas, p.el.firstChild);
      p.rendered = scale;
    } catch (err) {
      p.renderTask = null;
      if (err?.name !== 'RenderingCancelledException') console.warn('[HivePdfViewer] page', idx + 1, err);
    }
  }

  /* ---------- Navigation ---------- */
  goTo(n, { instant = false } = {}) {
    if (!this.pages.length) return;
    n = Math.max(1, Math.min(this.pages.length, n));
    const el = this.pages[n - 1].el;
    const top = el.offsetTop - 16;
    this.ref.scroller.scrollTo({ top, behavior: instant ? 'auto' : 'smooth' });
    this._setCurrent(n);
  }

  setZoom(z) {
    this.zoom = Math.max(ZOOM_STEPS[0], Math.min(ZOOM_STEPS[ZOOM_STEPS.length - 1], z));
    this._updateZoomLabel();
    this._relayout();
  }

  _updateZoomLabel() {
    this.ref.zoomLabel.textContent = `${Math.round(this.zoom * 100)}%`;
  }

  _onScroll() {
    if (!this.pages.length) return;
    const s = this.ref.scroller;
    const mid = s.scrollTop + s.clientHeight * 0.35;
    // binary search on offsetTop
    let lo = 0, hi = this.pages.length - 1;
    while (lo < hi) {
      const m = (lo + hi + 1) >> 1;
      if (this.pages[m].el.offsetTop <= mid) lo = m; else hi = m - 1;
    }
    this._setCurrent(lo + 1);
  }

  _setCurrent(n) {
    this.current = n;
    if (document.activeElement !== this.ref.pageInput) this.ref.pageInput.value = String(n);
    const total = this.pages.length || 1;
    this.dialog.querySelector('[data-act="prev"]').disabled = n <= 1;
    this.dialog.querySelector('[data-act="next"]').disabled = n >= total;
    this._updateProgress();
  }

  _updateProgress() {
    const total = this.pages.length || 1;
    this.ref.progress.style.width = `${(this.current / total) * 100}%`;
  }
}


/* ==========================================================================
   Inline reader: a page-by-page PDF window placed where the issue cover was.
   Markup:
     <div data-hive-pdf-inline data-pdf-src="…" data-pdf-title="…"
          data-pdf-kicker="…" data-pdf-filename="…" data-pdf-poster="cover.png"></div>
   ========================================================================== */
class InlineReader {
  constructor(host) {
    this.host = host;
    this.src = host.dataset.pdfSrc;
    this.opts = {
      src: this.src,
      title: host.dataset.pdfTitle || '',
      kicker: host.dataset.pdfKicker || '',
      filename: host.dataset.pdfFilename || '',
    };
    this.doc = null;
    this.page = 1;
    this.total = 0;
    this.renderToken = 0;
    this._build();
    this._lazyLoad();
  }

  _build() {
    const h = this.host;
    const label = this.opts.title ? `Read ${this.opts.title}` : 'Read issue';
    h.classList.add('hpv-inline');
    h.setAttribute('role', 'region');
    h.setAttribute('aria-roledescription', 'PDF reader');
    h.setAttribute('aria-label', label);
    const poster = h.dataset.pdfPoster;
    h.innerHTML = `
      <div class="hpv-inline-stage" data-ref="stage" tabindex="0" aria-live="polite">
        <div class="hpv-inline-sheet" data-ref="sheet">
          ${poster ? `<img class="hpv-inline-poster" data-ref="poster" alt="" src="${poster}">` : ''}
        </div>
        <div class="hpv-inline-loading" data-ref="loading"><div class="hpv-spinner"></div></div>
        <button type="button" class="hpv-inline-nav hpv-inline-prev" data-act="prev" aria-label="Previous page">${ICONS.prev}</button>
        <button type="button" class="hpv-inline-nav hpv-inline-next" data-act="next" aria-label="Next page">${ICONS.next}</button>
      </div>
      <div class="hpv-inline-bar">
        <span class="hpv-inline-count" data-ref="count">1 / –</span>
        <input class="hpv-inline-range" data-ref="range" type="range" min="1" max="1" value="1" aria-label="Go to page">
        <a class="hpv-inline-tool" data-ref="download" href="${this.src}" download="${this.opts.filename}" aria-label="Download PDF" title="Download PDF">${ICONS.download}</a>
        <button type="button" class="hpv-inline-tool" data-act="expand" aria-label="Open full screen" title="Full screen">${ICONS.expand}</button>
      </div>`;
    this.ref = {};
    h.querySelectorAll('[data-ref]').forEach((el) => (this.ref[el.dataset.ref] = el));

    h.addEventListener('click', (e) => {
      const b = e.target.closest('[data-act]');
      if (!b) return;
      e.preventDefault();
      e.stopPropagation();
      if (b.dataset.act === 'prev') this.show(this.page - 1, -1);
      else if (b.dataset.act === 'next') this.show(this.page + 1, 1);
      else if (b.dataset.act === 'expand') this.expand(b);
    });
    // Click on the page itself also opens the large viewer (like a flipbook's zoom).
    this.ref.sheet.addEventListener('click', () => this.doc && this.expand(this.ref.stage));
    this.ref.range.addEventListener('input', () => this.show(Number(this.ref.range.value), 0));
    this.ref.stage.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowRight') { e.preventDefault(); this.show(this.page + 1, 1); }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); this.show(this.page - 1, -1); }
      else if (e.key === 'Enter') { e.preventDefault(); this.expand(this.ref.stage); }
    });
    // Swipe on touch screens
    let x0 = null, y0 = null;
    this.ref.stage.addEventListener('touchstart', (e) => { x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; }, { passive: true });
    this.ref.stage.addEventListener('touchend', (e) => {
      if (x0 == null) return;
      const dx = e.changedTouches[0].clientX - x0, dy = e.changedTouches[0].clientY - y0;
      x0 = null;
      if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy) * 1.5) this.show(this.page + (dx < 0 ? 1 : -1), dx < 0 ? 1 : -1);
    }, { passive: true });
    let rt;
    window.addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(() => this.doc && this.show(this.page, 0, true), 150); });
    this._updateUi();
  }

  _lazyLoad() {
    const start = () => { io && io.disconnect(); this.load(); };
    const io = 'IntersectionObserver' in window
      ? new IntersectionObserver((en) => en.some((x) => x.isIntersecting) && start(), { rootMargin: '400px' })
      : null;
    if (io) io.observe(this.host); else start();
  }

  async load() {
    if (this.loading) return;
    this.loading = true;
    try {
      this.doc = await getDoc(this.src);
      this.total = this.doc.numPages;
      this.ref.range.max = String(this.total);
      const first = await this.doc.getPage(1);
      const vp = first.getViewport({ scale: 1 });
      this.ref.stage.style.setProperty('--hpv-ratio', `${vp.width} / ${vp.height}`);
      await this.show(1, 0, true);
    } catch (err) {
      console.error('[HivePdfViewer inline]', err);
      this.ref.loading.innerHTML = '<span class="hpv-inline-error">Preview unavailable. Use Download PDF.</span>';
    }
  }

  async show(n, dir = 0, force = false) {
    if (!this.doc) return;
    n = Math.max(1, Math.min(this.total, n));
    if (n === this.page && !force) return;
    this.page = n;
    this._updateUi();
    const token = ++this.renderToken;
    const page = await this.doc.getPage(n);
    if (token !== this.renderToken) return;
    const sheet = this.ref.sheet;
    const cssW = sheet.clientWidth || this.ref.stage.clientWidth;
    const vp1 = page.getViewport({ scale: 1 });
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const vp = page.getViewport({ scale: (cssW / vp1.width) * dpr });
    const canvas = document.createElement('canvas');
    canvas.width = Math.floor(vp.width);
    canvas.height = Math.floor(vp.height);
    canvas.className = 'hpv-inline-canvas';
    try {
      await page.render({ canvasContext: canvas.getContext('2d'), viewport: vp }).promise;
    } catch (e) { return; }
    if (token !== this.renderToken) return;
    if (dir) canvas.classList.add(dir > 0 ? 'hpv-enter-next' : 'hpv-enter-prev');
    sheet.querySelectorAll('canvas, .hpv-inline-poster').forEach((el) => el.remove());
    sheet.appendChild(canvas);
    this.ref.loading.hidden = true;
    // warm up neighbours
    [n + 1, n - 1].forEach((k) => k >= 1 && k <= this.total && this.doc.getPage(k));
  }

  _updateUi() {
    const t = this.total || '–';
    this.ref.count.textContent = `${this.page} / ${t}`;
    this.ref.range.value = String(this.page);
    this.host.querySelector('[data-act="prev"]').disabled = this.page <= 1;
    this.host.querySelector('[data-act="next"]').disabled = !this.total || this.page >= this.total;
    const pct = this.total > 1 ? ((this.page - 1) / (this.total - 1)) * 100 : 0;
    this.ref.range.style.setProperty('--hpv-fill', `${pct}%`);
  }

  expand(returnFocus) {
    HivePdfViewer.open({
      ...this.opts,
      returnFocus,
      startPage: this.page,
      onClose: (lastPage) => lastPage && this.show(lastPage, 0),
    });
  }
}

let instance = null;
export const HivePdfViewer = {
  open(opts) {
    instance ||= new Viewer();
    return instance.open(opts);
  },
  close() { instance?.close(); },
  preload() { return loadPdfJs(); },
};

/* ---------- Auto-binding of [data-hive-pdf-open] triggers ---------- */
function optsFrom(el) {
  return {
    src: el.dataset.pdfSrc,
    title: el.dataset.pdfTitle || '',
    kicker: el.dataset.pdfKicker || '',
    filename: el.dataset.pdfFilename || '',
    returnFocus: el,
  };
}

document.addEventListener('click', (e) => {
  const trigger = e.target.closest('[data-hive-pdf-open]');
  if (!trigger) return;
  e.preventDefault();
  e.stopPropagation(); // never let the click bubble to a card-level "open details" handler
  HivePdfViewer.open(optsFrom(trigger));
});

// Warm up PDF.js when the user shows intent (hover / focus / touch).
['pointerenter', 'focusin', 'touchstart'].forEach((type) =>
  document.addEventListener(type, (e) => {
    if (e.target instanceof Element && e.target.closest('[data-hive-pdf-open]')) HivePdfViewer.preload();
  }, { capture: true, passive: true }));

// Deep link: page.html#read-issue opens the viewer for the first trigger on the page.
if (location.hash === HASH) {
  const t = document.querySelector('[data-hive-pdf-open], [data-hive-pdf-inline]');
  if (t) {
    history.replaceState(null, '', location.pathname + location.search);
    HivePdfViewer.open(optsFrom(t));
  }
}

window.HivePdfViewer = HivePdfViewer;

// Mount inline readers
document.querySelectorAll('[data-hive-pdf-inline]').forEach((el) => new InlineReader(el));
