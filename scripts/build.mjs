// Builds site/library.json from Tristan's tier list + Hacker News. Run: npm run build
import { writeFile, mkdir } from 'node:fs/promises';

const KEY = process.env.YOUTUBE_API_KEY;
if (!KEY) throw new Error('Set YOUTUBE_API_KEY in .env');

const MIN_POINTS = +process.env.HN_MIN_POINTS || 10;
const MIN_SECONDS = +process.env.MIN_SECONDS || 240; // drops Shorts / clips
const MIN_VIEWS = +process.env.MIN_VIEWS || 10000;
const PER_CHANNEL = { S: 1000, A: 1000, B: 500, C: 150, D: 50, X: 300, ALL: Infinity };
const BAD_CATEGORIES = new Set(['10', '20']); // Music, Gaming (HN-sourced only)
const TIER_URL = 'https://thume.ca/2026/11/01/youtube-tier-list-2026/';

import { readFile } from 'node:fs/promises';
const vids = new Map(); // id -> { tier?, hn? }
const add = (id, patch) => vids.set(id, { ...(vids.get(id) || {}), ...patch });
const j = async (url) => {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${r.status} ${url.replace(KEY, '***')}\n${await r.text()}`);
  return r.json();
};

// 1. Tier list -> channels
async function tierChannels() {
  const html = await (await fetch(TIER_URL)).text();
  const out = [];
  let tier = null;
  for (const m of html.matchAll(/<h1 id="tier-(\w)"|<h[23]><a href="https:\/\/www\.youtube\.com\/channel\/(UC[\w-]+)">(.*?)<\/a>/g)) {
    if (m[1]) tier = m[1].toUpperCase();
    else if (tier) out.push({ tier, id: m[2], name: m[3].replace(/&amp;/g, '&') });
  }
  return out;
}

async function channelUploads({ tier, id }) {
  const pl = 'UU' + id.slice(2);
  let token = '', n = 0;
  const max = PER_CHANNEL[tier] ?? 50;
  do {
    const d = await j(`https://www.googleapis.com/youtube/v3/playlistItems?part=contentDetails&maxResults=50&playlistId=${pl}&pageToken=${token}&key=${KEY}`).catch((e) => {
      console.warn('skip channel', id, e.message.split('\n')[0]);
      return null;
    });
    if (!d) return;
    for (const it of d.items) add(it.contentDetails.videoId, tier === 'X' || tier === 'ALL' ? { extra: true } : { tier });
    n += d.items.length;
    token = d.nextPageToken || '';
  } while (token && n < max);
}

// 2. Hacker News via Algolia, windows split until each fits in 1000 hits
const ytId = (u = '') => {
  const m = u.match(/(?:youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/|v\/)|youtu\.be\/)([\w-]{11})/);
  return m && m[1];
};
async function hnWindow(a, b) {
  const q = `https://hn.algolia.com/api/v1/search_by_date?query=youtube&tags=story&restrictSearchableAttributes=url&hitsPerPage=1000&numericFilters=points>=${MIN_POINTS},created_at_i>=${a},created_at_i<${b}`;
  const d = await j(q);
  if (d.nbHits > 1000 && b - a > 3600) {
    const mid = Math.floor((a + b) / 2);
    await hnWindow(a, mid);
    return hnWindow(mid, b);
  }
  for (const h of d.hits) {
    const id = ytId(h.url);
    if (id) add(id, { hn: Math.max(h.points || 0, vids.get(id)?.hn || 0), hnid: h.objectID });
  }
}

// 3. Metadata
const dur = (s) => {
  const m = s.match(/P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/);
  return (+m[1] || 0) * 86400 + (+m[2] || 0) * 3600 + (+m[3] || 0) * 60 + (+m[4] || 0);
};

console.log('Reading tier list...');
const chans = await tierChannels();
console.log(chans.length, 'channels');
// extra AI / engineering / LLM / robotics channels, resolved by handle (1 quota unit each)
const fullChannels = [
  'UC8butISFwT-Wl7EV0hUK0BQ', '@Fireship', '@NVIDIADeveloper', '@theo',
  '@claude', 'UCXZCJLdBC09xxGZ6gcdrc6A', '@NintendoAmerica', 'UCUMZ7gohGI9HcU9VNsr2FJQ',
  '@TheBuilders_Kscope', '@DwarkeshPatel', '@joerogan',
  '@digikey', '@neuralink', '@fdotinc', '@NotJustBikes', '@RealLifeLore',
  '@ThePrimeagenHighlights', '@ThePrimeTimeagen', '@ThePrimeagen',
  '@DesigningGoodIdeas', '@a16z', '@AndrejKarpathy', '@tesla',
  'UCtI0Hodo5o5dUb67FeUjDeA', 'UCUpmmT1Gm_raVpqSvQYyd2Q', '@Tech-Europe',
  '@dzumq', '@SuperfastMatt', '@TheRetroFuture',
];
for (const id of ['3xf3A6VSyqA', 'r3b5VowdjmU', 'Oa1cVFzrQKw', '_CB6Ya_Bdzs']) add(id, { extra: true });
const fullSet = new Set([...fullChannels.map((h) => h.toLowerCase()), '@openai']);
const handles = JSON.parse(await readFile('scripts/extra-channels.json', 'utf8')).filter((h) => !fullSet.has(h.toLowerCase()));
const extras = [];
for (const [tier, list] of [['ALL', fullChannels], ['X', handles]]) {
  for (const h of list) {
    if (h.startsWith('UC')) { extras.push({ tier, id: h, name: h }); continue; }
    let d = await j('https://www.googleapis.com/youtube/v3/channels?part=id&forHandle=' + encodeURIComponent(h) + '&key=' + KEY).catch(() => null);
    if (!d?.items?.length) d = await j('https://www.googleapis.com/youtube/v3/channels?part=id&forUsername=' + encodeURIComponent(h.replace(/^@/, '')) + '&key=' + KEY).catch(() => null);
    if (d?.items?.length) extras.push({ tier, id: d.items[0].id, name: h }); else console.warn('handle not found', h);
  }
}
chans.push(...extras);
for (const [i, c] of chans.entries()) {
  await channelUploads(c);
  if (i % 10 === 9) console.log(`  channels ${i + 1}/${chans.length}, ${vids.size} videos`);
}

console.log('Reading Hacker News...');
const nowS = Math.floor(Date.now() / 1000);
const step = 90 * 86400;
for (let a = 1160000000; a < nowS; a += step) await hnWindow(a, Math.min(a + step, nowS));
console.log(vids.size, 'candidate videos');

const ids = [...vids.keys()];
const chName = new Map(chans.map((c) => [c.id, c.name]));
const lib = [];
for (let i = 0; i < ids.length; i += 50) {
  const d = await j(`https://www.googleapis.com/youtube/v3/videos?part=snippet,contentDetails,status,statistics&id=${ids.slice(i, i + 50).join(',')}&key=${KEY}`);
  for (const v of d.items) {
    const meta = vids.get(v.id);
    if (!v.contentDetails?.duration) continue;
    const d_ = dur(v.contentDetails.duration);
    if (d_ < MIN_SECONDS || v.status.embeddable === false) continue;
    if (Number(v.statistics?.viewCount || 0) < MIN_VIEWS) continue;
    if (/^vice news$/i.test(v.snippet.channelTitle)) continue;
    if (!meta.tier && !meta.extra && BAD_CATEGORIES.has(v.snippet.categoryId)) continue;
    const o = { id: v.id, t: v.snippet.title, c: v.snippet.channelTitle, d: d_, p: v.snippet.publishedAt.slice(0, 10) };
    if (meta.tier) o.tier = meta.tier;
    if (meta.extra) o.x = 1;
    if (meta.hn !== undefined) { o.hn = meta.hn; o.hnid = meta.hnid; }
    lib.push(o);
  }
  if ((i / 50) % 20 === 19) console.log(`  metadata ${i + 50}/${ids.length}`);
}
lib.sort((a, b) => (b.p > a.p) - (b.p < a.p));
await mkdir('docs', { recursive: true });
await writeFile('docs/library.json', JSON.stringify({ built: new Date().toISOString(), videos: lib }));
console.log('Wrote docs/library.json with', lib.length, 'videos');
