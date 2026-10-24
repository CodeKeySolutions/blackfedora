import { SCENE_CAP, sceneImage } from "./scenes.js";

const withHeroPhoto = (sceneId, renderView) => () =>
  photo(sceneId, "hero") + renderView();

const photo = (id, className) =>
  '<figure class="photo ' +
  (className || "") +
  '"><div class="pic">' +
  sceneImage(id) +
  '<i class="gr"></i></div><figcaption>' +
  SCENE_CAP[id] +
  "</figcaption></figure>";

export { withHeroPhoto, photo };
