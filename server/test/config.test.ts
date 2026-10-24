import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadConfig } from '../src/config.ts';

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
