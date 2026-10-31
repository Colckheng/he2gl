/* Short local combat sounds. Loading this file never starts an audio context. */
(function (root, createFeedback) {
  if (typeof module === 'object' && module.exports) module.exports = createFeedback;
  else if (!root.SilverWolfFeedback) root.SilverWolfFeedback = createFeedback(root);
})(globalThis, function createFeedback(root) {
  'use strict';
  const storageKey = 'silverwolf.feedback.v1';
  const document = root.document;
  const defaults = {
    volume: 0.45, muted: false,
    shake: !root.matchMedia?.('(prefers-reduced-motion: reduce)').matches,
    intensity: 0.55,
  };
  const sounds = Object.freeze({
    shot:  { type: 'triangle', from: 620, to: 110, duration: 0.075, gain: 0.10, gap: 0.035 },
    hit:   { type: 'sine', from: 1120, to: 480, duration: 0.070, gain: 0.12, gap: 0.040 },
    cover: { type: 'triangle', from: 240, to: 75, duration: 0.055, gain: 0.08, gap: 0.055 },
    kill:  { type: 'sine', from: 680, to: 1420, duration: 0.150, gain: 0.13, gap: 0.060 },
    hurt:  { type: 'triangle', from: 145, to: 55, duration: 0.160, gain: 0.13, gap: 0.090 },
  });
  const maxVoices = 6, voices = new Set(), lastPlayed = new Map();
  const counts = { attempts: 0, played: 0, suppressed: 0 };
  let context = null, unavailable = false, focused = true, resuming = false;
  let settings = Object.freeze({ ...defaults });

  function normalize(patch, previous) {
    const next = { ...previous };
    if (!patch || typeof patch !== 'object' || Array.isArray(patch)) return next;
    for (const key of ['volume', 'intensity']) {
      if (typeof patch[key] === 'number' && Number.isFinite(patch[key])) {
        next[key] = Math.max(0, Math.min(1, patch[key]));
      }
    }
    for (const key of ['muted', 'shake']) {
      if (typeof patch[key] === 'boolean') next[key] = patch[key];
    }
    return next;
  }
  try {
    settings = Object.freeze(normalize(JSON.parse(root.localStorage?.getItem(storageKey) || 'null'), defaults));
  } catch (_) { /* Storage can be unavailable in private or embedded browsing. */ }

  function releaseInput() {
    const demo = root.silverWolfActionDemo;
    for (const scene of new Set([demo?.getScene?.(), demo?.getLiveScene?.(), root.neonRelay?.getScene?.()])) {
      scene?.releaseInput?.();
    }
  }
  function removeVoice(voice, stop) {
    voices.delete(voice);
    if (voice.source) {
      voice.source.onended = null;
      if (stop) { try { voice.source.stop(context.currentTime); } catch (_) {} }
      try { voice.source.disconnect(); } catch (_) {}
    }
    try { voice.gain?.disconnect(); } catch (_) {}
  }
  function silence() {
    for (const voice of [...voices]) removeVoice(voice, true);
    lastPlayed.clear();
  }
  function updateControls() {
    for (const control of document?.querySelectorAll('[data-feedback-setting]') || []) {
      const key = control.dataset.feedbackSetting;
      if (control.type === 'checkbox') control.checked = settings[key];
      else {
        control.value = String(Math.round(settings[key] * 100));
        const output = document.getElementById(`${control.id}-value`);
        if (output) output.value = `${control.value}%`;
      }
    }
  }
  function setSettings(patch) {
    settings = Object.freeze(normalize(patch, settings));
    if (settings.muted || settings.volume === 0 || settings.intensity === 0) silence();
    try { root.localStorage?.setItem(storageKey, JSON.stringify(settings)); } catch (_) {}
    updateControls();
    releaseInput();
    if (root.CustomEvent) {
      root.dispatchEvent(new root.CustomEvent('silverwolf-feedback-change', { detail: { settings } }));
    }
    return settings;
  }
  function enabled() {
    return focused && !document?.hidden && !settings.muted && settings.volume > 0 && settings.intensity > 0;
  }
  function unlock(event) {
    if (!event.isTrusted || event.repeat || document?.hidden) return;
    focused = true;
    if (!enabled() || unavailable) return;
    if (!context) {
      const AudioContext = root.AudioContext || root.webkitAudioContext;
      if (!AudioContext) { unavailable = true; return; }
      try {
        context = new AudioContext();
        context.addEventListener?.('statechange', () => {
          if (context.state !== 'running') silence();
        });
      } catch (_) { unavailable = true; return; }
    }
    // Resume belongs to the trusted gesture, never to a sound request or timer.
    if (['suspended', 'interrupted'].includes(context.state) && !resuming) {
      resuming = true;
      try {
        Promise.resolve(context.resume()).catch(() => {}).finally(() => { resuming = false; });
      } catch (_) { resuming = false; }
    }
  }
  function play(kind) {
    counts.attempts++;
    const suppress = () => { counts.suppressed++; return false; };
    if (!Object.prototype.hasOwnProperty.call(sounds, kind) || !enabled() || context?.state !== 'running') return suppress();
    const sound = sounds[kind], now = context.currentTime;
    if (voices.size >= maxVoices || now - (lastPlayed.get(kind) ?? -Infinity) < sound.gap) return suppress();
    const voice = {};
    try {
      voice.source = context.createOscillator();
      voice.gain = context.createGain();
      voice.source.type = sound.type;
      voice.source.frequency.setValueAtTime(sound.from, now);
      voice.source.frequency.exponentialRampToValueAtTime(sound.to, now + sound.duration);
      const peak = sound.gain * settings.volume * settings.intensity;
      voice.gain.gain.setValueAtTime(0, now);
      voice.gain.gain.linearRampToValueAtTime(peak, now + 0.004);
      voice.gain.gain.exponentialRampToValueAtTime(0.00001, now + sound.duration);
      voice.gain.gain.linearRampToValueAtTime(0, now + sound.duration + 0.006);
      voice.source.connect(voice.gain);
      voice.gain.connect(context.destination);
      voice.source.onended = () => removeVoice(voice, false);
      voices.add(voice);
      voice.source.start(now);
      voice.source.stop(now + sound.duration + 0.008);
      lastPlayed.set(kind, now);
      counts.played++;
      return true;
    } catch (_) {
      removeVoice(voice, true);
      return suppress();
    }
  }

  root.addEventListener?.('pointerdown', unlock, true);
  root.addEventListener?.('keydown', unlock, true);
  root.addEventListener?.('blur', () => { focused = false; silence(); });
  root.addEventListener?.('focus', () => { focused = true; });
  root.addEventListener?.('pagehide', () => { focused = false; silence(); });
  document?.addEventListener('visibilitychange', () => { if (document.hidden) silence(); });
  for (const panel of document?.querySelectorAll('[data-feedback-panel]') || []) {
    for (const type of ['pointerdown', 'pointerup', 'click', 'keydown', 'keyup']) {
      panel.addEventListener(type, event => {
        releaseInput();
        // Keep pause and modal keyboard navigation available to the surrounding UI.
        if (event.key !== 'Escape' && event.key !== 'Tab') event.stopPropagation();
      });
    }
    panel.addEventListener('focusin', releaseInput);
    panel.addEventListener('input', event => {
      const control = event.target;
      if (!control.matches('[data-feedback-setting]')) return;
      const value = control.type === 'checkbox' ? control.checked : Number(control.value) / 100;
      setSettings({ [control.dataset.feedbackSetting]: value });
      event.stopPropagation();
    });
  }
  updateControls();
  return Object.freeze({
    get settings() { return settings; },
    get stats() {
      return Object.freeze({ ...counts, active: voices.size, contextState: context?.state || (unavailable ? 'unavailable' : 'uninitialized') });
    },
    play, silence, setSettings,
  });
});
