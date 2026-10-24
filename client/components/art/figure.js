import { cleanArt } from '../../shared/index.js';

function artFigure(kind, artMarkup, seed, caption, className) {
  const sanitizedArt = cleanArt(artMarkup);
  const source = '/art/figure.png?' + new URLSearchParams({
    kind: kind === 'crest' ? 'crest' : 'portrait',
    ...(sanitizedArt ? { art: sanitizedArt } : { seed: String(seed || '').slice(0, 140) }),
  }).toString();
  return '<figure class="photo pcard ' + (className || '') + (caption ? '' : ' nocap') +
    '"><div class="pic"><img width="240" height="280" decoding="async" loading="lazy" src="' + source.replaceAll('&', '&amp;') +
    '" alt="' + (kind === 'crest' ? 'Family crest' : 'Portrait') + '"><i class="gr"></i></div>' +
    (caption ? '<figcaption>' + caption + '</figcaption>' : '') + '</figure>';
}

export { cleanArt, artFigure };
