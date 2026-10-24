import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';
import sharp from 'sharp';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const repo = path.resolve(root, '..');
const config = JSON.parse((await fs.readFile(path.join(root, 'source/campaign.json'), 'utf8')).replace(/^\uFEFF/, ''));
const assetsOnly = process.argv.includes('--assets-only');
const ffmpeg = process.env.MARKETING_FFMPEG || 'ffmpeg';
const ffprobe = process.env.MARKETING_FFPROBE || (path.basename(ffmpeg).startsWith('ffmpeg') ? path.join(path.dirname(ffmpeg), process.platform === 'win32' ? 'ffprobe.exe' : 'ffprobe') : 'ffprobe');
const manifest = { campaign: config.tagline, generatedAt: new Date().toISOString(), images: [], videos: [], copyValidation: {} };
for (const dir of ['assets', 'video/frames', 'copy']) await fs.mkdir(path.join(root, dir), { recursive: true });
const esc = value => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
const csv = value => '"' + String(value).replaceAll('"', '""') + '"';
const run = (command, args) => new Promise((resolve, reject) => {
  const child = spawn(command, args, { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
  let out = '', err = '';
  child.stdout.on('data', chunk => { out += chunk; });
  child.stderr.on('data', chunk => { err = (err + chunk).slice(-12000); });
  child.on('error', reject);
  child.on('close', code => code === 0 ? resolve(out) : reject(new Error(`${command} exited ${code}: ${err}`)));
});

// Use only existing game scenery; SVG layouts embed the art for standalone editing.
const artFiles = await fs.readdir(path.join(repo, 'client/assets/art'));
const art = {};
for (const name of ['street', 'docks', 'market', 'backroom']) {
  const filename = artFiles.find(file => file.startsWith(name + '.') && file.endsWith('.png'));
  if (!filename) throw new Error(`Missing game artwork: ${name}`);
  art[name] = `data:image/png;base64,${(await fs.readFile(path.join(repo, 'client/assets/art', filename))).toString('base64')}`;
}

function layout(w, h, scene, { banner = false } = {}) {
  const vertical = h > w * 1.4;
  const square = w === h;
  const margin = vertical ? 128 : square ? 82 : 110;
  const imageY = vertical ? 850 : square ? 540 : banner ? 0 : 180;
  const imageH = vertical ? 780 : square ? 470 : banner ? h : 900;
  const titleX = margin;
  const titleY = vertical ? 490 : square ? 360 : banner ? 240 : 390;
  const font = vertical ? 94 : square ? 82 : banner ? 68 : 112;
  const lineHeight = font * 1.12;
  const brandSize = banner ? 48 : vertical ? 70 : square ? 62 : 70;
  const topY = banner ? 105 : vertical ? 310 : 125;
  const kickerY = titleY - (vertical ? 90 : 85);
  const detailY = titleY + scene.lines.length * lineHeight + 18;
  const detailSize = vertical ? 29 : square ? 28 : banner ? 24 : 32;
  const ctaY = vertical ? 1190 : square ? 936 : banner ? 425 : 888;
  const ctaWidth = banner ? 290 : 400;
  const ctaHeight = banner ? 54 : 72;
  const title = scene.lines.map((line, index) => `<tspan x="${titleX}" dy="${index ? lineHeight : 0}">${esc(line)}</tspan>`).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
  <defs>
    <linearGradient id="shade" x1="0" y1="0" x2="${vertical || square ? 0 : 1}" y2="${vertical || square ? 1 : 0}"><stop offset="0" stop-color="#100d09" stop-opacity="1"/><stop offset=".55" stop-color="#100d09" stop-opacity=".92"/><stop offset="1" stop-color="#100d09" stop-opacity=".10"/></linearGradient>
    <linearGradient id="fade" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#100d09"/><stop offset=".25" stop-color="#100d09" stop-opacity="0"/><stop offset=".8" stop-color="#100d09" stop-opacity=".1"/><stop offset="1" stop-color="#100d09"/></linearGradient>
  </defs>
  <rect width="${w}" height="${h}" fill="#100d09"/>
  <image x="${vertical || square ? 0 : w * .35}" y="${imageY}" width="${vertical || square ? w : w * .65}" height="${imageH}" preserveAspectRatio="xMidYMid slice" xlink:href="${art[scene.art]}"/>
  <rect width="${w}" height="${h}" fill="url(#shade)"/>
  ${vertical || square ? `<rect y="${imageY}" width="${w}" height="${imageH}" fill="url(#fade)"/>` : ''}
  <rect x="32" y="32" width="${w - 64}" height="${h - 64}" fill="none" stroke="#9c8050" stroke-opacity=".55"/>
  <path d="M${margin} ${topY + 35}H${w - margin}" stroke="#a48957" stroke-opacity=".7"/>
  <text x="${margin}" y="${topY}" fill="#ecdfc6" font-family="Georgia,serif" font-size="${brandSize}" font-weight="bold">${esc(config.brand)}</text>
  <text x="${margin}" y="${kickerY}" fill="#c3a26a" font-family="Arial,sans-serif" font-size="${banner ? 18 : 22}" letter-spacing="3">${esc(scene.kicker)}</text>
  <text x="${titleX}" y="${titleY}" fill="#f3e8d2" font-family="Georgia,serif" font-size="${font}" font-weight="bold">${title}</text>
  <text x="${margin}" y="${detailY}" fill="#d0c1a6" font-family="Arial,sans-serif" font-size="${detailSize}">${esc(scene.detail)}</text>
  <rect x="${margin}" y="${ctaY - ctaHeight + 12}" width="${ctaWidth}" height="${ctaHeight}" fill="#e6d5b4"/>
  <text x="${margin + ctaWidth / 2}" y="${ctaY - (banner ? 7 : 12)}" text-anchor="middle" fill="#21180f" font-family="Arial,sans-serif" font-size="${banner ? 22 : 29}" font-weight="bold">${esc(config.cta)}</text>
  ${!banner ? `<text x="${margin}" y="${vertical ? 1670 : h - 70}" fill="#a98e61" font-family="Arial,sans-serif" font-size="${vertical ? 24 : 19}" letter-spacing="2">JOBS / CRAFTING / TRADING / FAMILIES</text>` : ''}
  </svg>`;
}

async function saveImage(name, svg) {
  await fs.writeFile(path.join(root, name + '.svg'), svg);
  await sharp(Buffer.from(svg)).png().toFile(path.join(root, name + '.png'));
  const meta = await sharp(path.join(root, name + '.png')).metadata();
  manifest.images.push({ file: name + '.png', width: meta.width, height: meta.height, bytes: (await fs.stat(path.join(root, name + '.png'))).size });
}

const launch = { art: 'street', kicker: 'A PERSISTENT BROWSER MAFIA RPG', lines: ['Make your', 'name.'], detail: 'One city. No rounds. Marrow Bay.' };
await saveImage('assets/launch-square-1080', layout(1080, 1080, launch));
await saveImage('assets/market-square-1080', layout(1080, 1080, { ...config.scenes[2], lines: ['Craft. Trade.', 'Make your move.'] }));
await saveImage('assets/launch-landscape-1920x1080', layout(1920, 1080, launch));
await saveImage('assets/launch-vertical-1080x1920', layout(1080, 1920, launch));
await saveImage('assets/community-banner-1500x500', layout(1500, 500, { art: 'street', kicker: 'MARROW BAY / A PERSISTENT MAFIA CITY', lines: ['Make your name.'], detail: 'Jobs. Crafting. Trading. Families.' }, { banner: true }));
await saveImage('assets/avatar-512', `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512"><rect width="512" height="512" fill="#e6d5b4"/><rect x="35" y="35" width="442" height="442" fill="none" stroke="#21180f" stroke-width="3"/><text x="256" y="322" text-anchor="middle" font-family="Georgia,serif" font-weight="bold" font-size="225" fill="#21180f">BF</text></svg>`);

const rows = [['type', 'text', 'characters', 'limit']];
for (const [type, values, limit] of [['headline', config.headlines, 30], ['description', config.descriptions, 90]]) {
  for (const value of values) {
    if (value.length > limit) throw new Error(`${type} exceeds ${limit}: ${value}`);
    rows.push([type, value, value.length, limit]);
  }
}
manifest.copyValidation.google = { headlines: config.headlines.length, descriptions: config.descriptions.length, passed: true };
manifest.copyValidation.xCharacterCounts = config.xPosts.map(post => post.replace('{{GAME_URL}}', 'x'.repeat(23)).length);
if (manifest.copyValidation.xCharacterCounts.some(length => length > 280)) throw new Error('X copy exceeds 280 characters');
await fs.writeFile(path.join(root, 'copy/google-search-assets.csv'), rows.map(row => row.map(csv).join(',')).join('\n') + '\n');
const links = [['channel', 'placement', 'url_template']];
for (const [channel, medium, content] of [['discord', 'community', 'announcement'], ['x', 'organic_social', 'launch'], ['x', 'paid_social', 'persistence'], ['reddit', 'organic_social', 'developer_intro'], ['reddit', 'paid_social', 'trading'], ['tiktok', 'organic_social', '15s_vertical'], ['tiktok', 'paid_social', '15s_vertical'], ['youtube', 'organic_video', 'shorts'], ['youtube', 'paid_video', '15s_landscape'], ['google', 'cpc', 'search_persistence']]) {
  links.push([channel, medium, `{{GAME_URL}}?utm_source=${channel}&utm_medium=${medium}&utm_campaign=make_your_name&utm_content=${content}`]);
}
await fs.writeFile(path.join(root, 'copy/tracking-links.csv'), links.map(row => row.map(csv).join(',')).join('\n') + '\n');

const srt = config.scenes.map((scene, index) => `${index + 1}\n00:00:${String(index * 3).padStart(2, '0')},000 --> 00:00:${String((index + 1) * 3).padStart(2, '0')},000\n${scene.lines.join(' ')}\n${scene.detail}\n`).join('\n');
await fs.writeFile(path.join(root, 'video/blackfedora-15s.srt'), srt);

for (const [format, w, h] of [['vertical', 1080, 1920], ['landscape', 1920, 1080]]) {
  for (let index = 0; index < config.scenes.length; index++) {
    await saveImage(`video/frames/${format}-${index + 1}`, layout(w, h, config.scenes[index]));
  }
  if (!assetsOnly) {
    console.log(`Rendering ${format} video...`);
    const args = ['-hide_banner', '-loglevel', 'error', '-y'];
    for (let index = 0; index < config.scenes.length; index++) args.push('-loop', '1', '-framerate', '30', '-t', '3', '-i', path.join(root, `video/frames/${format}-${index + 1}.png`));
    // Original synthesized audio; no samples or licensed recordings.
    args.push('-f', 'lavfi', '-i', 'aevalsrc=0.032*sin(2*PI*110*t)+0.018*sin(2*PI*164.81*t)+0.012*sin(2*PI*220*t)+0.018*sin(2*PI*880*t)*exp(-22*mod(t\\,1.5)):s=48000:d=15');
    const filters = config.scenes.map((_, index) => `[${index}:v]zoompan=z='1.015+0.00022*on':x='iw/2-iw/zoom/2':y='ih/2-ih/zoom/2':d=1:s=${w}x${h}:fps=30,trim=duration=3,setpts=PTS-STARTPTS,setsar=1[v${index}]`);
    filters.push(config.scenes.map((_, index) => `[v${index}]`).join('') + 'concat=n=5:v=1:a=0,format=yuv420p[v]');
    filters.push('[5:a]afade=t=in:st=0:d=0.5,afade=t=out:st=14:d=1,pan=stereo|c0=c0|c1=c0[a]');
    const output = path.join(root, `video/blackfedora-15s-${format}.mp4`);
    args.push('-filter_complex', filters.join(';'), '-map', '[v]', '-map', '[a]', '-t', '15', '-c:v', 'libx264', '-preset', 'fast', '-crf', '21', '-r', '30', '-threads', '4', '-c:a', 'aac', '-b:a', '128k', '-movflags', '+faststart', output);
    await run(ffmpeg, args);
    const probe = JSON.parse(await run(ffprobe, ['-v', 'error', '-show_streams', '-show_format', '-of', 'json', output]));
    const video = probe.streams.find(stream => stream.codec_type === 'video');
    const audio = probe.streams.find(stream => stream.codec_type === 'audio');
    if (video.width !== w || video.height !== h || video.codec_name !== 'h264' || audio?.codec_name !== 'aac' || Math.abs(Number(probe.format.duration) - 15) > .1) throw new Error(`Unexpected video metadata: ${format}`);
    manifest.videos.push({ file: `video/blackfedora-15s-${format}.mp4`, width: video.width, height: video.height, fps: video.avg_frame_rate, duration: probe.format.duration, codec: video.codec_name, audioCodec: audio.codec_name, bytes: Number(probe.format.size) });
    console.log(`Finished ${format}: ${(Number(probe.format.size) / 1048576).toFixed(2)} MB`);
  }
}

await fs.writeFile(path.join(root, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
console.log(`Marketing kit built: ${manifest.images.length} PNGs, ${manifest.videos.length} videos. Copy checks passed.`);
