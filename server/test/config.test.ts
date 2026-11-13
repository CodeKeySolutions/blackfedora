import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadConfig } from '../src/config.ts';

test('Google tag defaults off and accepts GT and G identifiers only', () => {
  assert.equal(loadConfig({}).googleTagId, '');
  for (const id of ['GT-ABC123', 'G-ABC123']) {
    assert.equal(loadConfig({ GOOGLE_TAG_ID: ' ' + id + ' ' }).googleTagId, id);
  }
  for (const id of ['GTM-ABC123', 'AW-123', 'DC-123', 'GT-', 'https://example.com', 'GT-ABC?x=1']) {
    assert.throws(() => loadConfig({ GOOGLE_TAG_ID: id }), /GOOGLE_TAG_ID/);
  }
});

test('GA4 defaults off and accepts only public measurement IDs', () => {
  assert.equal(loadConfig({}).ga4MeasurementId, '');
  assert.equal(loadConfig({ GA4_MEASUREMENT_ID: ' G-ABC123 ' }).ga4MeasurementId, 'G-ABC123');
  assert.throws(() => loadConfig({ GA4_MEASUREMENT_ID: 'https://tracker.example' }), /GA4_MEASUREMENT_ID/);
});

// test('Tag Manager defaults off and accepts only container IDs', () => {
//   assert.equal(loadConfig({}).gtmContainerId, '');
//   assert.equal(loadConfig({ GTM_CONTAINER_ID: ' GTM-W8SN84LF ' }).gtmContainerId, 'GTM-W8SN84LF');
//   for (const invalid of ['not-an-id', 'GTM-', 'GTM-ABC?x=1', 'AW-123', 'https://tracker.example']) {
//     assert.throws(() => loadConfig({ GTM_CONTAINER_ID: invalid }), /GTM_CONTAINER_ID.*GOOGLE_TAG_ID/);
//   }
// });

test('direct Google tag IDs in the legacy container setting select the direct loader', () => {
  for (const id of ['G-ABC123', 'GT-ABC123']) {
    const config = loadConfig({ GTM_CONTAINER_ID: ' ' + id + ' ', GA4_MEASUREMENT_ID: 'G-OTHER' });
    assert.equal(config.gtmContainerId, '');
    assert.equal(config.googleTagId, id);
    assert.equal(config.ga4MeasurementId, 'G-OTHER');
  }
  const explicit = loadConfig({ GTM_CONTAINER_ID: 'GT-LEGACY', GOOGLE_TAG_ID: 'GT-EXPLICIT' });
  assert.equal(explicit.gtmContainerId, '');
  assert.equal(explicit.googleTagId, 'GT-EXPLICIT');
  const container = loadConfig({ GTM_CONTAINER_ID: 'GTM-ABC123', GOOGLE_TAG_ID: 'GT-EXPLICIT' });
  assert.equal(container.gtmContainerId, 'GTM-ABC123');
  assert.equal(container.googleTagId, 'GT-EXPLICIT');
});

test('Google CMP configuration requires the publisher-specific Google HTTPS tag', () => {
  assert.equal(loadConfig({}).googleCmpScriptUrl, '');
  const publisher = 'ca-pub-2291100587432740';
  const url = 'https://fundingchoicesmessages.google.com/i/pub-2291100587432740?ers=1';
  assert.equal(loadConfig({ ADSENSE_PUBLISHER_ID: publisher, GOOGLE_CMP_SCRIPT_URL: url }).googleCmpScriptUrl, url);
  for (const invalid of [url.replace('https:', 'http:'), url.replace('google.com', 'google.com.evil.test'), url.replace('2291100587432740', '0000000000000000'), 'javascript:alert(1)']) {
    assert.throws(() => loadConfig({ ADSENSE_PUBLISHER_ID: publisher, GOOGLE_CMP_SCRIPT_URL: invalid }), /GOOGLE_CMP_SCRIPT_URL/);
  }
  assert.throws(() => loadConfig({ GOOGLE_CMP_SCRIPT_URL: url }), /GOOGLE_CMP_SCRIPT_URL/);
});

test('production refuses test and invalid Stripe keys without exposing the key', () => {
  for (const key of ['sk_test_private', 'rk_test_private', ' sk_test_private ', 'pk_live_private', 'invalid_private', 'sk_live_']) {
    assert.throws(
      () => loadConfig({ NODE_ENV: 'production', STRIPE_SECRET_KEY: key }),
      (error: unknown) => error instanceof Error &&
        error.message.includes('NODE_ENV=production') && !error.message.includes('private'),
    );
  }
});

test('production accepts live secret and restricted keys, or disabled purchases', () => {
  for (const key of ['sk_live_example', 'rk_live_example', '', '   ']) {
    assert.equal(loadConfig({ NODE_ENV: 'production', STRIPE_SECRET_KEY: key }).stripeSecretKey, key.trim());
  }
});

test('development and test environments still allow Stripe test keys', () => {
  for (const nodeEnv of ['development', 'test', undefined]) {
    for (const key of ['sk_test_example', 'rk_test_example']) {
      assert.equal(loadConfig({ NODE_ENV: nodeEnv, STRIPE_SECRET_KEY: key }).stripeSecretKey, key);
    }
  }
});
