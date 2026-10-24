import { test } from 'node:test';
import assert from 'node:assert/strict';

test('cookie choices require explicit opt-in and support independent categories, withdrawal and unavailable storage', async () => {
  const modulePath = '../../client/core/cookies.js';
  const cookies = await import(modulePath);
  const names = ['document', 'window', 'localStorage'];
  const originals = names.map(name => Object.getOwnPropertyDescriptor(globalThis, name));
  const elements = new Map<string, any>();
  for (const id of ['cookie-banner', 'cookie-accept', 'cookie-reject', 'cookie-save', 'cookie-review', 'cookie-withdraw', 'cookie-analytics', 'cookie-advertising', 'cookie-status']) {
    elements.set(id, {
      hidden: true, checked: false, textContent: '',
      events: new Map<string, () => void>(),
      addEventListener(type: string, callback: () => void) { this.events.set(type, callback); },
      focus() {}, scrollIntoView() {},
    });
  }
  const storage = new Map<string, string>([['BlackFedora.cookiesAcknowledged', '2026-10-24-v1']]);
  let blocked = false;
  const fakeStorage = {
    getItem(key: string) { if (blocked) throw new Error('blocked'); return storage.get(key) ?? null; },
    setItem(key: string, value: string) { if (blocked) throw new Error('blocked'); storage.set(key, value); },
    removeItem(key: string) { if (blocked) throw new Error('blocked'); storage.delete(key); },
  };
  const windowEvents = new Map<string, (event: any) => void>();
  Object.defineProperty(globalThis, 'document', { configurable: true, value: { getElementById: (id: string) => elements.get(id) } });
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: fakeStorage });
  Object.defineProperty(globalThis, 'window', { configurable: true, value: {
    addEventListener: (type: string, callback: (event: any) => void) => windowEvents.set(type, callback),
    setInterval() {}, location: { href: 'https://game.example/' }, history: { replaceState() {} },
  } });
  const click = (id: string) => elements.get(id).events.get('click')();
  const seen: any[] = [];
  const unsubscribe = cookies.onCookieConsentChange((choice: any) => seen.push(choice));
  try {
    cookies.initializeCookieNotice();
    assert.equal(elements.get('cookie-banner').hidden, false);
    assert.equal(cookies.hasCookieConsent('analytics'), false);
    assert.equal(cookies.hasCookieConsent('advertising'), false);
    assert.equal(cookies.hasCookieConsent('unrecognized'), false);
    assert.equal(cookies.hasCookieConsent('necessary'), true);

    click('cookie-reject');
    assert.equal(cookies.readCookieConsent(fakeStorage).analytics, false);
    assert.equal(cookies.readCookieConsent(fakeStorage).advertising, false);
    click('cookie-accept');
    assert.equal(cookies.hasCookieConsent('analytics'), true);
    assert.equal(cookies.hasCookieConsent('advertising'), true);
    const saved = cookies.readCookieConsent(fakeStorage);
    assert.ok(saved.updatedAt);
    assert.equal(storage.has('BlackFedora.cookiesAcknowledged'), false);

    click('cookie-review');
    const beforeEditing = seen.length;
    elements.get('cookie-advertising').checked = false;
    assert.equal(seen.length, beforeEditing);
    assert.equal(cookies.hasCookieConsent('advertising'), true);
    click('cookie-save');
    assert.equal(cookies.hasCookieConsent('analytics'), true);
    assert.equal(cookies.hasCookieConsent('advertising'), false);

    click('cookie-withdraw');
    assert.equal(cookies.hasCookieConsent('analytics'), false);
    assert.equal(cookies.hasCookieConsent('advertising'), false);
    assert.equal(seen.at(-1).analytics, false);
    assert.equal(cookies.readCookieConsent(fakeStorage, Date.now() + 181 * 86400000), null);
    storage.set('BlackFedora.cookieConsent', JSON.stringify({ ...saved, version: 'old-version' }));
    assert.equal(cookies.readCookieConsent(fakeStorage), null);
    storage.set('BlackFedora.cookieConsent', '{broken json');
    assert.equal(cookies.readCookieConsent(fakeStorage), null);

    click('cookie-accept');
    storage.delete('BlackFedora.cookieConsent');
    windowEvents.get('storage')!({ key: null });
    assert.equal(cookies.hasCookieConsent('analytics'), false);
    assert.equal(elements.get('cookie-banner').hidden, false);

    blocked = true;
    click('cookie-reject');
    assert.equal(cookies.hasCookieConsent('advertising'), false);
    assert.match(elements.get('cookie-status').textContent, /this visit/);
    Object.defineProperty(globalThis, 'localStorage', { configurable: true, get() { throw new Error('storage access denied'); } });
    assert.equal(cookies.readCookieConsent(), null);
  } finally {
    unsubscribe();
    names.forEach((name, index) => {
      if (originals[index]) Object.defineProperty(globalThis, name, originals[index]!);
      else Reflect.deleteProperty(globalThis, name);
    });
  }
});
