(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.MoodGlowSettings = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const SETTINGS_VERSION = '3';

  function readSlider(raw, fallback, min, max) {
    const fallbackNumber = Number(fallback);
    const lower = Number(min);
    const upper = Number(max);
    const safeFallback = Number.isFinite(fallbackNumber) ? fallbackNumber : lower;
    if (!Number.isFinite(lower) || !Number.isFinite(upper) || lower > upper || !Number.isFinite(safeFallback)) return 0;
    if (raw == null) return safeFallback;
    const text = String(raw).trim();
    if (text === '') return safeFallback;
    const value = Number(text);
    if (!Number.isFinite(value)) return safeFallback;
    return Math.min(upper, Math.max(lower, value));
  }

  function readMode(raw, paletteKeys, fallback) {
    const keys = Array.isArray(paletteKeys) ? paletteKeys : Object.keys(paletteKeys || {});
    return keys.includes(raw) ? raw : fallback;
  }

  function resolveStoredMode(version, storedMode, paletteKeys) {
    const keys = Array.isArray(paletteKeys) ? paletteKeys : Object.keys(paletteKeys || {});
    const fallback = keys.includes('lava') ? 'lava' : (keys[0] || '');
    if (version !== SETTINGS_VERSION) return fallback;
    return readMode(storedMode, keys, fallback);
  }

  function isPlayableAudio(file, accept) {
    if (!file || typeof file !== 'object') return false;
    const type = String(file.type || '').toLowerCase();
    if (type.startsWith('audio/')) return true;
    const name = String(file.name || '').toLowerCase();
    if (!name) return false;
    const extensions = String(accept || '')
      .split(',')
      .map((part) => part.trim().toLowerCase())
      .filter((part) => part.startsWith('.') && part.length > 1);
    return extensions.some((extension) => name.endsWith(extension));
  }

  return { SETTINGS_VERSION, readSlider, readMode, resolveStoredMode, isPlayableAudio };
});
