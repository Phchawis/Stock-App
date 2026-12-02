// Holding the reader's place in the page's scroll container (main.main-content)
// while the layout under them changes.
//
// Turning a tablet crosses the 768px breakpoint: in portrait each count row is
// a tall card, in landscape it is a table line, so the same scrollTop points at
// a completely different row afterwards — the browser either clamps it (lands
// near the end) or, on iOS, drops back to the top. The fix is to remember a row
// rather than a pixel offset, and put that row back where it was.

const MAIN = 'main.main-content';

export function scrollMain() {
  return document.querySelector(MAIN);
}

// Moves the scroll so that `el`'s top sits `y` px below the top of the
// scroll container. Clamped by the browser at either end, as any scroll is.
export function pinTo(el, y) {
  const main = scrollMain();
  if (!main || !el || !el.isConnected) return;
  const top = main.getBoundingClientRect().top;
  main.scrollTop += el.getBoundingClientRect().top - top - y;
}

// Keeps the first row in view (matching `selector`) in place across viewport
// width changes: rotation, split view, window resize. Returns the cleanup.
export function keepRowOnResize(selector) {
  const main = scrollMain();
  if (!main) return () => {};
  let anchor = null;                 // { el, y }
  let width = window.innerWidth;
  let settleUntil = 0;               // scroll events while the layout settles are not the reader's

  const record = () => {
    if (window.innerWidth !== width || performance.now() < settleUntil) return;
    const top = main.getBoundingClientRect().top;
    const rows = main.querySelectorAll(selector);
    let firstStarting = null, firstVisible = null;
    for (const el of rows) {
      const r = el.getBoundingClientRect();
      if (r.bottom <= top + 1) continue;
      if (!firstVisible) firstVisible = el;
      if (r.top >= top - 1) { firstStarting = el; break; }
    }
    const el = firstStarting || firstVisible;
    // A row that starts above the fold (a tall card) is pinned flush to the top.
    anchor = el ? { el, y: Math.max(0, el.getBoundingClientRect().top - top) } : null;
  };
  const restore = () => { if (anchor) pinTo(anchor.el, anchor.y); };
  const onResize = () => {
    if (window.innerWidth === width) return;   // height-only: toolbars, keyboard
    width = window.innerWidth;
    settleUntil = performance.now() + 900;
    // The layout and the browser's own scroll fix-ups land over several
    // frames (and later still on iOS after a rotation), so restore again.
    restore();
    requestAnimationFrame(restore);
    setTimeout(restore, 150);
    setTimeout(restore, 400);
    setTimeout(restore, 850);
  };

  record();
  main.addEventListener('scroll', record, { passive: true });
  window.addEventListener('resize', onResize);
  window.addEventListener('orientationchange', onResize);
  return () => {
    main.removeEventListener('scroll', record);
    window.removeEventListener('resize', onResize);
    window.removeEventListener('orientationchange', onResize);
  };
}
