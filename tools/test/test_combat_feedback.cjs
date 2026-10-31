'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const createFeedback = require('../../public/combat-feedback.js');

const STORAGE_KEY = 'silverwolf.feedback.v1';
const KINDS = ['shot', 'hit', 'cover', 'kill', 'hurt'];
const DEFAULTS = { volume: 0.45, muted: false, shake: true, intensity: 0.55 };

function eventTarget() {
  const listeners = new Map();
  return {
    addEventListener(type, listener) {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type).add(listener);
    },
    removeEventListener(type, listener) {
      listeners.get(type)?.delete(listener);
    },
    dispatchEvent(event) {
      for (const listener of [...(listeners.get(event.type) || [])]) listener.call(this, event);
      return true;
    },
  };
}

function audioParam() {
  return {
    value: 0,
    setValueAtTime(value) { this.value = value; return this; },
    linearRampToValueAtTime(value) { this.value = value; return this; },
    exponentialRampToValueAtTime(value) { this.value = value; return this; },
    cancelScheduledValues() { return this; },
  };
}

function fakeBrowser(options = {}) {
  let now = 10000;
  const contexts = [];
  const stored = new Map();
  if (Object.hasOwn(options, 'stored')) stored.set(STORAGE_KEY, options.stored);
  const document = Object.assign(eventTarget(), {
    hidden: false, visibilityState: 'visible',
    querySelectorAll: () => [],
    getElementById: () => null,
  });
  const root = Object.assign(eventTarget(), {
    document,
    performance: { now: () => now },
    matchMedia: () => ({ matches: !!options.reducedMotion }),
    localStorage: {
      getItem(key) {
        if (options.storageReadThrows) throw new Error('storage unavailable');
        return stored.get(key) ?? null;
      },
      setItem(key, value) {
        if (options.storageWriteThrows) throw new Error('storage unavailable');
        stored.set(key, String(value));
      },
    },
  });
  root.window = root;

  root.AudioContext = class FakeAudioContext {
    constructor() {
      this.state = 'suspended';
      this.currentTime = now / 1000;
      this.destination = {};
      this.oscillators = [];
      this.gains = [];
      this.resumeCalls = 0;
      contexts.push(this);
    }
    resume() {
      this.resumeCalls += 1;
      if (!options.deferResume) this.state = 'running';
      return Promise.resolve();
    }
    createGain() {
      const node = {
        gain: audioParam(), connections: [], disconnectCalls: 0,
        connect(destination) { this.connections.push(destination); return destination; },
        disconnect() { this.disconnectCalls += 1; this.connections = []; },
      };
      this.gains.push(node);
      return node;
    }
    createOscillator() {
      const node = Object.assign(eventTarget(), {
        frequency: audioParam(), type: 'sine', onended: null,
        connections: [], disconnectCalls: 0, startCalls: [], stopCalls: [],
        connect(destination) { this.connections.push(destination); return destination; },
        disconnect() { this.disconnectCalls += 1; this.connections = []; },
        start(time = 0) { this.startCalls.push(time); },
        // A scheduled stop does not synchronously fire ended in Web Audio.
        stop(time = 0) { this.stopCalls.push(time); },
        finish() {
          const event = { type: 'ended', target: this };
          if (typeof this.onended === 'function') this.onended(event);
          this.dispatchEvent(event);
        },
      });
      this.oscillators.push(node);
      return node;
    }
  };
  if (options.noAudio) delete root.AudioContext;
  if (options.storageAccessThrows) {
    Object.defineProperty(root, 'localStorage', {
      get() { throw new Error('storage access denied'); },
    });
  }

  return {
    root, contexts, stored,
    advance(seconds = 5) {
      now += seconds * 1000;
      for (const context of contexts) context.currentTime = now / 1000;
    },
    gesture(type = 'pointerdown', overrides = {}) {
      const event = { type, isTrusted: true, repeat: false, ...overrides };
      document.dispatchEvent(event);
      root.dispatchEvent(event);
    },
    hide() {
      document.hidden = true;
      document.visibilityState = 'hidden';
      document.dispatchEvent({ type: 'visibilitychange' });
    },
  };
}

async function unlocked(options) {
  const browser = fakeBrowser(options);
  const feedback = createFeedback(browser.root);
  browser.gesture();
  await new Promise(setImmediate);
  assert.equal(browser.contexts.length, 1);
  assert.equal(browser.contexts[0].state, 'running');
  return { ...browser, feedback, context: browser.contexts[0] };
}

function tryMutating(object, key, value) {
  try { object[key] = value; } catch (error) { assert.ok(error instanceof TypeError); }
}

function assertVoicesDisconnected(context) {
  for (const oscillator of context.oscillators) {
    assert.ok(oscillator.disconnectCalls > 0, 'oscillator must be disconnected');
    assert.equal(oscillator.connections.length, 0);
  }
  for (const gain of context.gains) {
    assert.ok(gain.disconnectCalls > 0, 'gain must be disconnected');
    assert.equal(gain.connections.length, 0);
  }
}

test('default settings respect reduced motion without creating an audio context', () => {
  for (const reducedMotion of [false, true]) {
    const browser = fakeBrowser({ reducedMotion });
    const feedback = createFeedback(browser.root);
    assert.deepEqual(feedback.settings, { ...DEFAULTS, shake: !reducedMotion });
    assert.equal(browser.contexts.length, 0);
    assert.deepEqual(Object.keys(feedback.stats).sort(), ['active', 'attempts', 'contextState', 'played', 'suppressed']);
    assert.equal(feedback.stats.attempts, 0);
    assert.equal(feedback.stats.played, 0);
    assert.equal(feedback.stats.suppressed, 0);
    assert.equal(feedback.stats.active, 0);
    assert.equal(typeof feedback.stats.contextState, 'string');
  }
});

test('settings and stats are snapshots that cannot mutate internal state', () => {
  const feedback = createFeedback(fakeBrowser().root);
  const settings = feedback.settings;
  const stats = feedback.stats;
  tryMutating(settings, 'volume', 0);
  tryMutating(stats, 'attempts', 999);
  assert.equal(feedback.settings.volume, 0.45);
  assert.equal(feedback.stats.attempts, 0);
  feedback.setSettings({ volume: 0.7 });
  feedback.play('shot');
  assert.notEqual(settings.volume, 0.7, 'old settings snapshot must not track later changes');
  assert.notEqual(stats.attempts, 1, 'old stats snapshot must not track later changes');
  assert.equal(feedback.settings.volume, 0.7);
  assert.equal(feedback.stats.attempts, 1);
});

test('play before a trusted gesture neither creates audio nor queues delayed sounds', async () => {
  const browser = fakeBrowser();
  const feedback = createFeedback(browser.root);
  assert.equal(feedback.play('shot'), false);
  assert.equal(feedback.play('hit'), false);
  assert.equal(browser.contexts.length, 0);
  assert.equal(feedback.stats.attempts, 2);
  assert.equal(feedback.stats.suppressed, 2);
  browser.gesture();
  await Promise.resolve();
  assert.equal(browser.contexts.length, 1);
  assert.equal(browser.contexts[0].oscillators.length, 0);
  assert.equal(feedback.stats.played, 0);
  assert.equal(feedback.play('shot'), true);
});

test('untrusted, repeated, unrelated, and hidden input cannot unlock audio', async () => {
  const browser = fakeBrowser();
  createFeedback(browser.root);
  browser.gesture('pointerdown', { isTrusted: false });
  browser.gesture('keydown', { isTrusted: false });
  browser.gesture('keydown', { repeat: true });
  browser.gesture('pointerdown', { repeat: true });
  browser.gesture('mousemove');
  browser.gesture('keyup');
  browser.hide();
  browser.gesture('pointerdown');
  browser.gesture('keydown');
  await Promise.resolve();
  assert.equal(browser.contexts.length, 0);
});

test('either trusted pointer or key input unlocks one reusable context', async () => {
  for (const type of ['pointerdown', 'keydown']) {
    const browser = fakeBrowser();
    const feedback = createFeedback(browser.root);
    browser.gesture(type);
    await Promise.resolve();
    assert.equal(browser.contexts.length, 1);
    assert.equal(feedback.stats.contextState, 'running');
    browser.gesture(type);
    await Promise.resolve();
    assert.equal(browser.contexts.length, 1);
  }
});

test('suspended context is resumed only by trusted input, with no queued playback', async () => {
  const browser = fakeBrowser({ deferResume: true });
  const feedback = createFeedback(browser.root);
  browser.gesture();
  await new Promise(setImmediate);
  const context = browser.contexts[0];
  const resumeCalls = context.resumeCalls;
  assert.equal(feedback.play('shot'), false);
  browser.gesture('keydown', { isTrusted: false });
  browser.gesture('keydown', { repeat: true });
  assert.equal(context.resumeCalls, resumeCalls);
  assert.equal(context.oscillators.length, 0);
  browser.gesture('keydown');
  await Promise.resolve();
  assert.ok(context.resumeCalls > resumeCalls);
  context.state = 'running';
  await Promise.resolve();
  assert.equal(context.oscillators.length, 0);
  assert.equal(feedback.play('shot'), true);
});

test('each supported sound plays and immediately repeating it is suppressed', async () => {
  for (const kind of KINDS) {
    const { feedback, context, advance } = await unlocked();
    assert.equal(feedback.play(kind), true, kind);
    assert.equal(context.oscillators.length, 1, kind);
    assert.equal(context.gains.length, 1, kind);
    assert.equal(context.oscillators[0].startCalls.length, 1, kind);
    assert.equal(feedback.play(kind), false, `${kind} must have a cooldown`);
    assert.equal(context.oscillators.length, 1);
    context.oscillators[0].finish();
    advance();
    assert.equal(feedback.play(kind), true, `${kind} must recover after its cooldown`);
    assert.equal(feedback.stats.attempts, 3);
    assert.equal(feedback.stats.played, 2);
    assert.equal(feedback.stats.suppressed, 1);
  }
});

test('different sound kinds do not suppress one another at the same instant', async () => {
  const { feedback } = await unlocked();
  for (const kind of KINDS) assert.equal(feedback.play(kind), true, kind);
  assert.equal(feedback.stats.active, KINDS.length);
});

test('voices never exceed the six-sound concurrency limit', async () => {
  const { feedback, context, advance } = await unlocked();
  let played = 0;
  for (let index = 0; index < 12; index += 1) {
    advance();
    if (feedback.play(KINDS[index % KINDS.length])) played += 1;
    assert.ok(feedback.stats.active <= 6);
    assert.ok(context.oscillators.filter(node => node.connections.length > 0).length <= 6);
  }
  assert.ok(played >= 6, 'six voices should fit before limiting concurrent audio');
  assert.equal(feedback.stats.played, played);
  assert.equal(feedback.stats.attempts, 12);
  assert.equal(feedback.stats.suppressed, 12 - played);
});

test('natural completion disconnects both nodes and releases its voice slot', async () => {
  const { feedback, context, advance } = await unlocked();
  assert.equal(feedback.play('shot'), true);
  assert.equal(feedback.stats.active, 1);
  context.oscillators[0].finish();
  assert.equal(feedback.stats.active, 0);
  assertVoicesDisconnected(context);
  advance();
  assert.equal(feedback.play('shot'), true);
  assert.equal(feedback.stats.active, 1);
});

test('silence immediately stops and disconnects every voice and tolerates late ended events', async () => {
  const { feedback, context } = await unlocked();
  for (const kind of KINDS) assert.equal(feedback.play(kind), true);
  const scheduledStops = context.oscillators.map(node => node.stopCalls.length);
  feedback.silence();
  assert.equal(feedback.stats.active, 0);
  context.oscillators.forEach((node, index) => {
    assert.ok(node.stopCalls.length > scheduledStops[index], 'silence must stop an already scheduled source');
    assert.ok(node.stopCalls.at(-1) <= context.currentTime, 'silence must stop immediately');
  });
  assertVoicesDisconnected(context);
  assert.doesNotThrow(() => feedback.silence());
  for (const node of context.oscillators) node.finish();
  assert.equal(feedback.stats.active, 0);
  assert.equal(feedback.stats.played, KINDS.length);
});

test('blur and a hidden document immediately clear active audio', async () => {
  for (const reason of ['blur', 'hidden']) {
    const browser = await unlocked();
    browser.feedback.play('shot');
    browser.feedback.play('hurt');
    if (reason === 'blur') browser.root.dispatchEvent({ type: 'blur' });
    else browser.hide();
    assert.equal(browser.feedback.stats.active, 0, reason);
    assertVoicesDisconnected(browser.context);
    if (reason === 'hidden') assert.equal(browser.feedback.play('kill'), false);
  }
});

test('muting or setting volume or intensity to zero silences audio and prevents new voices', async () => {
  for (const patch of [{ muted: true }, { volume: 0 }, { intensity: 0 }]) {
    const { feedback, context, advance } = await unlocked();
    assert.equal(feedback.play('shot'), true);
    feedback.setSettings(patch);
    assert.equal(feedback.stats.active, 0);
    assertVoicesDisconnected(context);
    advance();
    assert.equal(feedback.play('hit'), false);
    assert.equal(context.oscillators.length, 1);
    feedback.setSettings({ muted: false, volume: 0.45, intensity: 0.55 });
    advance();
    assert.equal(feedback.play('hit'), true);
  }
});

test('settings clamp finite numeric ranges and accept only actual booleans', () => {
  const feedback = createFeedback(fakeBrowser().root);
  feedback.setSettings({ volume: 2, intensity: -1, muted: true, shake: false });
  assert.deepEqual(feedback.settings, { volume: 1, intensity: 0, muted: true, shake: false });
  feedback.setSettings({ volume: -2, intensity: 3, muted: false, shake: true });
  assert.deepEqual(feedback.settings, { volume: 0, intensity: 1, muted: false, shake: true });
  feedback.setSettings({ volume: 0.35, intensity: 0.65 });
  for (const value of [null, '0.8', NaN, Infinity, -Infinity, {}, []]) {
    feedback.setSettings({ volume: value, intensity: value });
    assert.equal(feedback.settings.volume, 0.35);
    assert.equal(feedback.settings.intensity, 0.65);
  }
  for (const value of [null, 'true', 0, 1, {}, []]) {
    feedback.setSettings({ muted: value, shake: value });
    assert.equal(feedback.settings.muted, false);
    assert.equal(feedback.settings.shake, true);
  }
});

test('settings persist under the documented storage key and restore on a new instance', () => {
  const browser = fakeBrowser();
  const feedback = createFeedback(browser.root);
  const expected = { volume: 0.25, muted: true, shake: false, intensity: 0.8 };
  feedback.setSettings(expected);
  const persisted = JSON.parse(browser.stored.get(STORAGE_KEY));
  for (const [key, value] of Object.entries(expected)) assert.equal(persisted[key], value);
  assert.deepEqual(createFeedback(fakeBrowser({ stored: browser.stored.get(STORAGE_KEY) }).root).settings, expected);
});

test('invalid saved data safely falls back while valid saved fields are normalized', () => {
  for (const stored of ['{broken', 'null', '[]', 'true', '"text"', '{"volume":"loud","muted":"false","shake":0,"intensity":null}']) {
    assert.deepEqual(createFeedback(fakeBrowser({ stored }).root).settings, DEFAULTS, stored);
  }
  const stored = JSON.stringify({ volume: 4, intensity: -3, muted: true, shake: false });
  assert.deepEqual(createFeedback(fakeBrowser({ stored }).root).settings,
    { volume: 1, intensity: 0, muted: true, shake: false });
});

test('denied storage access, reads, and writes leave feedback functional', async () => {
  for (const option of ['storageAccessThrows', 'storageReadThrows', 'storageWriteThrows']) {
    const { feedback } = await unlocked({ [option]: true });
    assert.deepEqual(feedback.settings, DEFAULTS);
    assert.doesNotThrow(() => feedback.setSettings({ volume: 0.2 }));
    assert.equal(feedback.settings.volume, 0.2);
    assert.equal(feedback.play('shot'), true);
  }
});

test('browsers without Web Audio safely suppress playback', () => {
  const browser = fakeBrowser({ noAudio: true });
  const feedback = createFeedback(browser.root);
  assert.doesNotThrow(() => browser.gesture());
  assert.equal(feedback.play('shot'), false);
  assert.equal(feedback.stats.active, 0);
  assert.equal(feedback.stats.suppressed, 1);
  assert.doesNotThrow(() => feedback.silence());
});

test('browser script exposes a lazy SilverWolfFeedback singleton', () => {
  const browser = fakeBrowser();
  const source = fs.readFileSync(path.join(__dirname, '../../public/combat-feedback.js'), 'utf8');
  vm.runInNewContext(source, browser.root, { filename: 'combat-feedback.js' });
  assert.equal(typeof browser.root.SilverWolfFeedback?.play, 'function');
  assert.equal(typeof browser.root.SilverWolfFeedback?.setSettings, 'function');
  assert.equal(typeof browser.root.SilverWolfFeedback?.silence, 'function');
  assert.equal(browser.contexts.length, 0);
  assert.equal(browser.root.SilverWolfFeedback.play('shot'), false);
  assert.equal(browser.contexts.length, 0);
});
