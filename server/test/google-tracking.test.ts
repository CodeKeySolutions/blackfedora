import { test } from 'node:test';
import assert from 'node:assert/strict';

function browser() {
  const originals = ['document', 'window', 'localStorage'].map(name => [name, Object.getOwnPropertyDescriptor(globalThis, name)] as const);
  const controls = new Map<string, any>();
  for (const id of ['cookie-banner', 'cookie-accept', 'cookie-reject', 'cookie-save', 'cookie-review', 'cookie-withdraw', 'cookie-analytics', 'cookie-advertising', 'cookie-status', 'cookie-google-review']) {
    controls.set(id, { hidden: true, checked: false, textContent: '', events: new Map(),
      addEventListener(type: string, callback: () => void) { this.events.set(type, callback); }, focus() {}, scrollIntoView() {} });
  }
  const storage = new Map();
  const scripts: any[] = [], deleted: string[] = [];
  let reloads = 0;
  const fakeWindow: any = { dataLayer: [], addEventListener() {}, setInterval() {},
    location: { href: 'https://game.example/?session_id=private#private', origin: 'https://game.example', pathname: '/', reload() { reloads++; } },
    history: { replaceState() {} } };
  const fakeDocument = { getElementById: (id: string) => controls.get(id),
    createElement: () => ({}), head: { appendChild: (script: any) => scripts.push(script) },
    referrer: 'https://checkout.example/pay?private=secret',
    get cookie() { return '_ga=old; _ga_ABC=old; BlackFedora.session=private'; },
    set cookie(value: string) { deleted.push(value); } };
  Object.defineProperty(globalThis, 'document', { configurable: true, value: fakeDocument });
  Object.defineProperty(globalThis, 'window', { configurable: true, value: fakeWindow });
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => storage.set(key, value), removeItem: (key: string) => storage.delete(key),
  } });
  return { scripts, deleted, fakeWindow, controls, reloads: () => reloads,
    click: (id: string) => controls.get(id).events.get('click')(),
    restore() {
      for (const [name, descriptor] of originals) {
        if (descriptor) Object.defineProperty(globalThis, name, descriptor);
        else Reflect.deleteProperty(globalThis, name);
      }
    } };
}

test('direct GA4 loads only after analytics consent and withdrawal disables collection without touching the session', async () => {
  const cookiesPath = '../../client/core/cookies.js';
  const analyticsPath = '../../client/core/google-analytics.js';
  const cookies = await import(cookiesPath), analytics = await import(analyticsPath);
  const b = browser();
  let unsubscribe: undefined | (() => void);
  try {
    cookies.initializeCookieNotice();
    analytics.initializeGoogleAnalytics('not-an-id');
    assert.equal(b.scripts.length, 0);
    unsubscribe = analytics.initializeGoogleAnalytics('G-ABC123');
    assert.equal(b.scripts.length, 0);
    b.controls.get('cookie-advertising').checked = true;
    b.click('cookie-save');
    assert.equal(b.scripts.length, 0, 'advertising alone must not enable analytics');
    b.click('cookie-accept');
    assert.equal(b.scripts.length, 1);
    assert.match(b.scripts[0].src, /gtag\/js\?id=G-ABC123$/);
    const commands = b.fakeWindow.dataLayer.map((entry: any) => Array.from(entry));
    const config = commands.find((entry: any) => entry[0] === 'config')[2] as any;
    assert.equal(config.page_location, 'https://game.example/');
    assert.equal(config.page_referrer, 'https://checkout.example');
    assert.equal(config.allow_google_signals, false);
    assert.equal(config.allow_ad_personalization_signals, false);
    assert.equal(config.cookie_expires, 15552000);
    const initial = commands[0][2] as any;
    assert.equal(initial.ad_storage, 'denied');
    b.click('cookie-accept');
    assert.equal(b.scripts.length, 1, 'do not load a second copy');
    b.click('cookie-withdraw');
    assert.equal(b.fakeWindow['ga-disable-G-ABC123'], true);
    assert.equal(b.reloads(), 1);
    assert.equal(cookies.readCookieConsent().analytics, false, 'withdrawal must persist before reload');
    assert.ok(b.deleted.some(value => value.startsWith('_ga=')));
    assert.ok(b.deleted.every(value => !value.includes('BlackFedora.session')));
  } finally { unsubscribe?.(); b.restore(); }
});

test('GT Google tag loads once after consent and withdraws consent before reload', async () => {
  const cookiesPath = '../../client/core/cookies.js';
  const tagPath = '../../client/core/google-analytics.js?google-tag-test';
  const cookies = await import(cookiesPath), tag = await import(tagPath);
  const b = browser();
  let unsubscribe: undefined | (() => void);
  try {
    cookies.initializeCookieNotice();
    tag.initializeGoogleTag('GTM-INVALID');
    unsubscribe = tag.initializeGoogleTag('GT-ABC123');
    assert.equal(b.scripts.length, 0);
    b.click('cookie-reject');
    assert.equal(b.scripts.length, 0);
    b.click('cookie-accept');
    assert.equal(b.scripts.length, 1);
    assert.equal(b.scripts[0].src, 'https://www.googletagmanager.com/gtag/js?id=GT-ABC123');
    assert.equal(typeof b.fakeWindow.gtag, 'function');
    const commands = b.fakeWindow.dataLayer.map((entry: any) => Array.from(entry));
    assert.equal(commands.filter((entry: any) => entry[0] === 'config').length, 1);
    assert.equal(commands.find((entry: any) => entry[0] === 'config')[1], 'GT-ABC123');
    b.click('cookie-accept');
    assert.equal(b.scripts.length, 1);
    b.click('cookie-withdraw');
    assert.equal(b.fakeWindow.dataLayer.at(-1)[2].analytics_storage, 'denied');
    assert.equal(b.reloads(), 1);
    assert.equal(cookies.readCookieConsent().analytics, false);
  } finally { unsubscribe?.(); b.restore(); }
});

test('AdSense waits for local opt-in and live Google CMP consent, pauses during review, and stops on withdrawal', async () => {
  const cookiesPath = '../../client/core/cookies.js';
  const privacyPath = '../../client/core/google-privacy.js';
  const cookies = await import(cookiesPath), privacy = await import(privacyPath);
  const b = browser();
  let unsubscribe: undefined | (() => void);
  try {
    cookies.initializeCookieNotice();
    const publisher = 'ca-pub-2291100587432740';
    privacy.initializeGooglePrivacy(publisher, 'https://untrusted.example/script.js');
    assert.equal(b.scripts.length, 0);
    unsubscribe = privacy.initializeGooglePrivacy(publisher, 'https://fundingchoicesmessages.google.com/i/pub-2291100587432740?ers=1');
    assert.equal(b.scripts.length, 0);
    b.controls.get('cookie-advertising').checked = true;
    b.click('cookie-save');
    assert.equal(b.scripts.length, 1, 'load only the CMP at this point');
    assert.match(b.scripts[0].src, /fundingchoicesmessages/);
    let notify: (data: any, success: boolean) => void = () => assert.fail('TCF listener not installed');
    b.fakeWindow.__tcfapi = (command: string, version: number, callback: typeof notify) => {
      assert.equal(command, 'addEventListener');
      assert.equal(version, 0);
      notify = callback;
    };
    b.fakeWindow.googlefc.callbackQueue[0].CONSENT_API_READY();
    const granted = { cmpStatus: 'loaded', eventStatus: 'useractioncomplete', gdprApplies: true, tcString: 'mock-consent',
      vendor: { consents: { 755: true }, legitimateInterests: { 755: true } },
      purpose: { consents: { 1: true, 3: true, 4: true }, legitimateInterests: { 2: true, 7: true, 9: true, 10: true } } };
    notify(undefined, false);
    notify({ ...granted, eventStatus: 'cmpuishown' }, true);
    notify({ ...granted, vendor: { consents: { 755: false } } }, true);
    assert.equal(b.scripts.length, 1, 'pending and refused CMP states cannot load ads');
    notify(granted, true);
    assert.equal(b.scripts.length, 2);
    assert.match(b.scripts[1].src, /adsbygoogle.js\?client=ca-pub-2291100587432740$/);
    assert.equal(b.fakeWindow.adsbygoogle.requestNonPersonalizedAds, 0);
    let reviews = 0;
    b.fakeWindow.googlefc.showRevocationMessage = () => { reviews++; };
    b.click('cookie-google-review');
    b.fakeWindow.googlefc.callbackQueue.at(-1).CONSENT_API_READY();
    assert.equal(reviews, 1);
    assert.equal(b.scripts.length, 2, 'review must reuse the loaded CMP');
    notify({ ...granted, eventStatus: 'cmpuishown' }, true);
    assert.equal(b.fakeWindow.adsbygoogle.pauseAdRequests, 1);
    b.click('cookie-save');
    assert.equal(b.fakeWindow.adsbygoogle.pauseAdRequests, 1, 'local changes must not resume ads while CMP is open');
    assert.equal(b.reloads(), 0, 'opening settings must not destroy the CMP dialog');
    notify(granted, true);
    assert.equal(b.fakeWindow.adsbygoogle.pauseAdRequests, 0);
    b.click('cookie-withdraw');
    assert.equal(b.fakeWindow.adsbygoogle.pauseAdRequests, 1);
    assert.equal(b.reloads(), 1);
    assert.equal(cookies.readCookieConsent().advertising, false);
    notify(granted, true);
    assert.equal(b.scripts.length, 2, 'late CMP grants cannot override a local rejection');
  } finally { unsubscribe?.(); b.restore(); }
});

test('Google ad permission fails closed and distinguishes basic and personalized consent', async () => {
  const privacyPath = '../../client/core/google-privacy.js';
  const { googleAdPermission } = await import(privacyPath);
  const base = { cmpStatus: 'loaded', eventStatus: 'tcloaded', gdprApplies: true, tcString: 'mock-consent',
    vendor: { consents: { 755: true }, legitimateInterests: { 755: true } },
    purpose: { consents: { 1: true }, legitimateInterests: { 2: true, 7: true, 9: true, 10: true } } };
  assert.deepEqual(googleAdPermission(base, true), { allowed: true, personalized: false });
  for (const data of [undefined, {}, { ...base, gdprApplies: undefined }, { ...base, tcString: '' },
    { ...base, cmpStatus: 'error' }, { ...base, eventStatus: 'cmpuishown' }, { ...base, purpose: {} },
    { ...base, vendor: { consents: { 755: true } } }]) {
    assert.equal(googleAdPermission(data, true).allowed, false);
  }
  assert.equal(googleAdPermission(base, false).allowed, false);
});

test('GTM container is blocked before opt-in and queues denied advertising plus sanitized page data', async () => {
  const cookiesPath = '../../client/core/cookies.js';
  const managerPath = '../../client/core/google-tag-manager.js';
  const cookies = await import(cookiesPath), manager = await import(managerPath);
  const b = browser();
  let unsubscribe: undefined | (() => void);
  try {
    cookies.initializeCookieNotice();
    unsubscribe = manager.initializeGoogleTagManager('GTM-W8SN84LF');
    b.click('cookie-reject');
    assert.equal(b.scripts.length, 0);
    b.controls.get('cookie-advertising').checked = true;
    b.click('cookie-save');
    assert.equal(b.scripts.length, 0);
    b.controls.get('cookie-analytics').checked = true;
    b.click('cookie-save');
    assert.equal(b.scripts.length, 1);
    assert.equal(b.scripts[0].src, 'https://www.googletagmanager.com/gtm.js?id=GTM-W8SN84LF');
    const denied = b.fakeWindow.dataLayer[0][2];
    assert.equal(denied.ad_storage, 'denied');
    assert.equal(denied.ad_user_data, 'denied');
    assert.equal(denied.ad_personalization, 'denied');
    const event = b.fakeWindow.dataLayer.find((entry: any) => entry.event === 'blackfedora_analytics_ready');
    assert.equal(event.blackfedora_page_location, 'https://game.example/');
    assert.equal(event.blackfedora_page_referrer, 'https://checkout.example');
    b.click('cookie-withdraw');
    assert.equal(b.reloads(), 1);
    assert.equal(cookies.readCookieConsent().analytics, false);
    assert.equal(b.scripts.length, 1);
  } finally { unsubscribe?.(); b.restore(); }
});
