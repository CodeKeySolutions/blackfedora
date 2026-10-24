import { scenes } from './assets.js';
const SCENE_CAP = Object.fromEntries(Object.entries(scenes).map(([id, scene]) => [id, scene.caption]));
const sceneImage = (id) => {
  const scene = scenes[id] || scenes.street;
  return '<img src="' + scene.src + '" width="800" height="480" alt="' + scene.alt + '" decoding="async" loading="lazy">';
};
export { SCENE_CAP, sceneImage };
