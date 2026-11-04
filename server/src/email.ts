/** Transactional email delivery. Credentials and provider errors stay on the server. */
export interface VerificationMailer {
  send(to: string, uid: string, token: string): Promise<void>;
  sendRecovery?(to: string, uid: string, token: string, username: string): Promise<void>;
}

export function createVerificationMailer(options: {
  apiKey: string;
  from: string;
  publicUrl: string;
  production?: boolean;
  fetch?: typeof fetch;
}): VerificationMailer | null {
  const { apiKey, from, publicUrl } = options;
  if (!apiKey) return null;
  if (
    !/^(?:[^<>\r\n]+ <)?[^\s<>@]+@[^\s<>@]+\.[^\s<>@]+>?$/.test(from) ||
    from.includes('<') !== from.endsWith('>')
  )
    throw new Error('EMAIL_FROM must be an email address or Name <address@example.com>.');
  let base: URL;
  try {
    base = new URL(publicUrl);
  } catch {
    throw new Error('PUBLIC_URL is required for verification emails.');
  }
  if (
    base.username ||
    base.password ||
    base.search ||
    base.hash ||
    base.pathname !== '/' ||
    !(
      base.protocol === 'https:' ||
      (!options.production &&
        base.protocol === 'http:' &&
        ['localhost', '127.0.0.1', '[::1]'].includes(base.hostname))
    )
  )
    throw new Error(
      'PUBLIC_URL must be an HTTPS origin (HTTP localhost is allowed in development).',
    );
  async function deliver(to: string, uid: string, token: string, username?: string) {
    const recovery = username !== undefined;
    const link = new URL(recovery ? '/recover-account.html' : '/verify-email.html', base);
    // Fragments are not sent to the web server or included in referrers.
    link.hash = new URLSearchParams({ uid, token }).toString();
    const response = await (options.fetch ?? fetch)('https://api.resend.com/emails', {
      method: 'POST',
      headers: { authorization: 'Bearer ' + apiKey, 'content-type': 'application/json' },
      signal: AbortSignal.timeout(10000),
      body: JSON.stringify({
        from,
        to: [to],
        subject: recovery ? 'Recover your BlackFedora account' : 'Verify your BlackFedora email',
        text: recovery
          ? 'Your BlackFedora username is: ' +
            username +
            '\n\nChoose a new password:\n\n' +
            link.href +
            '\n\nThis link expires in 30 minutes. If you did not request this, ignore this email. Your password has not changed.'
          : 'Confirm your email address for BlackFedora:\n\n' +
            link.href +
            '\n\nThis link expires in 24 hours. If you did not request this, ignore this email.',
      }),
    });
    if (!response.ok) {
      await response.body?.cancel();
      throw new Error('Email delivery failed.');
    }
    const body = (await response.json()) as {
      id?: string;
    };
    if (!body.id) throw new Error('Email delivery failed.');
  }
  return {
    send: (to, uid, token) => deliver(to, uid, token),
    sendRecovery: (to, uid, token, username) => deliver(to, uid, token, username),
  };
}
