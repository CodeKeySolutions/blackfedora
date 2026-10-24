import { icons } from './assets.js';
const icon = (name) => '<span class="ic" aria-hidden="true"><i style="--icon:url(' + (icons[name] || icons.unknown) + ')"></i></span>';
export { icon };
