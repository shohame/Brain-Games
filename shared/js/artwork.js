/**
 * Graceful optional artwork loader.
 * Never enters retry loops and hides broken images cleanly so CSS/SVG fallbacks show.
 */

export function applyOptionalImage(imgEl, src, fallbackEl = null) {
  if (!imgEl) return;
  if (!src || typeof src !== 'string') {
    imgEl.hidden = true;
    if (fallbackEl) fallbackEl.hidden = false;
    return;
  }

  let handled = false;
  const showFallback = () => {
    if (handled) return;
    handled = true;
    imgEl.hidden = true;
    imgEl.removeAttribute('src');
    if (fallbackEl) fallbackEl.hidden = false;
  };

  imgEl.addEventListener('error', showFallback, { once: true });
  imgEl.addEventListener(
    'load',
    () => {
      if (imgEl.naturalWidth === 0) {
        showFallback();
        return;
      }
      imgEl.hidden = false;
      if (fallbackEl) fallbackEl.hidden = true;
    },
    { once: true },
  );

  imgEl.src = src;
}
