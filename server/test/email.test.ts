import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createVerificationMailer } from '../src/email.ts';

const config = { apiKey: 'private-key', from: 'BlackFedora <noreply@example.com>', publicUrl: 'https://game.example.com' };

test('email delivery: validates configuration and defaults to disabled', () => {
  assert.equal(createVerificationMailer({ apiKey: '', from: '', publicUrl: '' }), null);
  for (const publicUrl of ['', 'javascript:alert(1)', 'http://game.example.com', 'https://user:pass@example.com', 'https://example.com/path', 'https://example.com?x=1'])
    assert.throws(() => createVerificationMailer({ ...config, publicUrl }), /PUBLIC_URL/);
  for (const from of ['', 'BlackFedora <noreplyblackfedora.nl', 'noreply@example.com\r\nBcc: other@example.com'])
    assert.throws(() => createVerificationMailer({ ...config, from }), /EMAIL_FROM/);
  assert.ok(createVerificationMailer({ ...config, publicUrl: 'http://localhost:8787' }));
  assert.throws(() => createVerificationMailer({ ...config, publicUrl: 'http://localhost:8787', production: true }), /PUBLIC_URL/);
});

test('email delivery: sends a fragment link to Resend with a timeout and handles provider failures', async () => {
  let status = 200;
  const mailer = createVerificationMailer({ ...config, fetch: async (url, init) => {
    assert.equal(url, 'https://api.resend.com/emails');
    assert.equal(init!.method, 'POST');
    assert.equal((init!.headers as Record<string, string>).authorization, 'Bearer private-key');
    assert.ok(init!.signal);
    const body = JSON.parse(init!.body as string);
    assert.deepEqual(body.to, ['joe@example.com']);
    assert.equal(body.from, config.from);
    assert.match(body.text, /https:\/\/game.example.com\/verify-email.html#uid=player&token=secret/);
    return new Response(JSON.stringify(status === 200 ? { id: 'email-id' } : { message: 'provider secret' }), { status });
  } });
  await mailer!.send('joe@example.com', 'player', 'secret');
  status = 403;
  await assert.rejects(mailer!.send('joe@example.com', 'player', 'secret'), /^Error: Email delivery failed\.$/);
});

test('recovery email includes username and a 30-minute fragment link', async () => {
  const mailer = createVerificationMailer({ ...config, fetch: async (_url, init) => {
    const body = JSON.parse(init!.body as string);
    assert.equal(body.subject, 'Recover your BlackFedora account');
    assert.match(body.text, /username is: Joe/);
    assert.match(body.text, /https:\/\/game.example.com\/recover-account.html#uid=player&token=secret/);
    assert.match(body.text, /30 minutes/);
    return new Response(JSON.stringify({ id: 'reset-email' }));
  } });
  await mailer!.sendRecovery!('joe@example.com', 'player', 'secret', 'Joe');
});
