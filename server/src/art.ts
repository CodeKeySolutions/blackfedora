import type { ArtKind } from '../../shared/src/index.ts';
import { artFromReply, artPrompt, cleanDesc } from '../../shared/src/index.ts';

/** Returns clean SVG markup for a description, or null if the artist could not produce a usable drawing. */
export type ArtDrawer = (kind: ArtKind, desc: string) => Promise<string | null>;

/** Asks Claude (Anthropic Messages API) to draw it. Disabled when ANTHROPIC_API_KEY is not set. */
export function anthropicDrawer(apiKey: string, model: string): ArtDrawer {
  return async (kind, desc) => {
    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
        'content-type': 'application/json',
      },
      body: JSON.stringify({
        model,
        max_tokens: 1800,
        messages: [{ role: 'user', content: artPrompt(kind, cleanDesc(desc)) }],
      }),
      signal: AbortSignal.timeout(60000),
    });
    if (!res.ok) throw new Error('artist http ' + res.status);
    const j = (await res.json()) as {
      content?: {
        type: string;
        text?: string;
      }[];
    };
    const text = (j.content || [])
      .filter((b) => b.type === 'text')
      .map((b) => b.text)
      .join('');
    return artFromReply(text) || null;
  };
}
