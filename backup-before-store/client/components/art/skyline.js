import { skyline } from './assets.js';
const hero = (caption) =>
  '<figure class="photo hero skyline"><div class="pic">' +
  '<img src="' + skyline + '" width="2000" height="460" alt="The Marrow Bay skyline at dusk, searchlights and a parked sedan" decoding="async" fetchpriority="high">' +
  '<i class="gr"></i></div><figcaption>' + caption + '</figcaption></figure>';
export { hero };
