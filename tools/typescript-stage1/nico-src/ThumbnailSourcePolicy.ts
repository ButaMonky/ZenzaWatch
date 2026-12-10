/**
 * Canonical TypeScript source for packages/lib/src/nico/ThumbnailSourcePolicy.js (Task1179).
 */
/**
 * Values that come from raw API/DOM records or from modules that are still JS; this one
 * documented loose alias covers them.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Loose = any;
// legacy-to-ts: names provided by other bundled modules

const ThumbnailSourcePolicy = (() => {
  const getHost = (raw?: Loose) => {
    if (typeof raw !== 'string' || !raw.trim()) { return null; }
    try {
      const url = new URL(raw);
      return /^https?:$/.test(url.protocol) ? {host: url.hostname.toLowerCase(),
        secure: url.protocol === 'https:'} : null;
    } catch (_: Loose) { return null; }
  };
  const isDirectOriginalOgp = (raw?: Loose) => {
    const parsed = getHost(raw);
    return !!parsed && parsed.secure && parsed.host === 'img.cdn.nimg.jp';
  };
  const isKnownCompositedOgp = (raw?: Loose) => {
    const parsed = getHost(raw);
    return !!parsed && parsed.host === 'goptim.video.nimg.jp';
  };
  const select = (thumbnail?: Loose, fallback = [], options = {}) => {
    const thumb = thumbnail && typeof thumbnail === 'object' ? thumbnail : {};
    const others = Array.isArray(fallback) ? fallback : [];
    const mode = (options as Loose).mode === 'legacy' ? 'legacy' : 'smart';
    const ogp = thumb.ogp;
    const player = thumb.player;
    if (mode === 'legacy') { return [ogp, player, ...others]; }
    // img.cdn originals have been observed without overlays, while some
    // goptim social previews have a baked-in play icon. This is a known
    // delivery heuristic, not a universal pixel-level guarantee.
    const preferred = isDirectOriginalOgp(ogp) ? ogp : null;
    const backupOgp = (options as Loose).includeUnknownOgp && !isKnownCompositedOgp(ogp) ?
      ogp : null;
    return [preferred, player, ...others, backupOgp]
      .filter(value => !isKnownCompositedOgp(value));
  };
  return {select, isDirectOriginalOgp, isKnownCompositedOgp};
})();

export {ThumbnailSourcePolicy};
