import { createHash } from 'node:crypto';
import sharp from 'sharp';
import { cleanArt } from '../../shared/src/art.ts';

// The same deterministic defaults as before, kept outside the browser's import graph.
const sourcePath = '../../scripts/art-sources/defaults.js';

const { defaultCrest, defaultPortrait } = (await import(sourcePath)) as {
  defaultCrest(seed: string): string;
  defaultPortrait(seed: string): string;
};

export function figureSource(params: URLSearchParams): string {
  const art = params.get('art');
  const seed = params.get('seed') || '';
  if (seed.length > 140) throw new Error('invalid_seed');
  const inner =
    art === null
      ? params.get('kind') === 'crest'
        ? defaultCrest(seed)
        : defaultPortrait(seed)
      : cleanArt(art);
  if (!inner) throw new Error('invalid_art');
  return (
    '<svg xmlns="http://www.w3.org/2000/svg" width="240" height="280" viewBox="0 0 120 140"><rect width="120" height="140" fill="#E8D58C"/>' +
    inner +
    '</svg>'
  );
}

// Bound memory use and share work for simultaneous requests for the same image.
export function createFigureRenderer() {
  const cache = new Map<string, Promise<Buffer>>();
  let active = 0;
  return {
    key: (source: string) => createHash('sha256').update(source).digest('hex'),
    async render(key: string, source: string): Promise<Buffer> {
      const hit = cache.get(key);
      if (hit) return hit;
      if (active >= 4) throw new Error('busy');
      active++;
      const pending = sharp(Buffer.from(source)).png({ palette: true, colours: 128 }).toBuffer();
      cache.set(key, pending);
      if (cache.size > 256) cache.delete(cache.keys().next().value!);
      try {
        return await pending;
      } catch (error) {
        cache.delete(key);
        throw error;
      } finally {
        active--;
      }
    },
  };
}
