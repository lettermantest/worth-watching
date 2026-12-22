const $ = (id) => document.getElementById(id);
const PAGE = 60;
let all = [], view = [], shown = 0, cur = -1;
const seen = new Set(JSON.parse(localStorage.seen || '[]'));
const fmt = (s) => { const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = s % 60; return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(x).padStart(2, '0'); };
const ytId = (u) => (u.match(/(?:v=|youtu\.be\/|shorts\/|embed\/)([\w-]{11})/) || (/^[\w-]{11}$/.test(u) ? [0, u] : []))[1];
const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

fetch('library.json').then((r) => r.json()).then((d) => {
  all = d.videos;
  const years = [...new Set(all.map((v) => v.p.slice(0, 4)))].sort().reverse();
  $('year').insertAdjacentHTML('beforeend', years.map((y) => `<option>${y}</option>`).join(''));
  apply();
  const v = new URLSearchParams(location.search).get('v');
  if (v) play(v);
}).catch(() => { $('grid').textContent = 'No library.json yet. Run: npm run build'; });

function apply() {
  const q = $('q').value.toLowerCase(), src = $('src').value, tier = $('tier').value, year = $('year').value;
  const [lo, hi] = ($('len').value || '0-999999').split('-').map(Number);
  view = all.filter((v) =>
    (!q || (v.t + ' ' + v.c).toLowerCase().includes(q)) &&
    (!src || (src === 'hn' ? v.hn !== undefined : src === 'extra' ? v.x : v.tier)) &&
    (!tier || v.tier === tier) && (!year || v.p.startsWith(year)) &&
    v.d >= lo && v.d < hi && !($('unseen').checked && seen.has(v.id)));
  const s = $('sort').value;
  if (s === 'old') view.reverse();
  else if (s === 'hn') view.sort((a, b) => (b.hn || 0) - (a.hn || 0));
  else if (s === 'rand') view.sort(() => Math.random() - .5);
  $('count').textContent = view.length.toLocaleString() + ' videos';
  $('grid').innerHTML = ''; shown = 0; more();
}

function more() {
  const frag = view.slice(shown, shown + PAGE).map((v, i) => {
    const tag = v.tier ? 'Tier ' + v.tier : '';
    return `<button class="card${seen.has(v.id) ? ' seen' : ''}" data-i="${shown + i}"><div class="th"><img loading="lazy" src="https://i.ytimg.com/vi/${v.id}/mqdefault.jpg" alt=""><span class="dur">${fmt(v.d)}</span>${tag ? `<span class="tag">${tag}</span>` : ''}</div><h3>${esc(v.t)}</h3><small>${esc(v.c)} · ${v.p.slice(0, 4)}${v.hn !== undefined ? ' · HN ' + v.hn : ''}</small></button>`;
  }).join('');
  $('grid').insertAdjacentHTML('beforeend', frag);
  shown = Math.min(shown + PAGE, view.length);
  $('more').hidden = shown >= view.length;
}

function play(id, i = view.findIndex((v) => v.id === id)) {
  cur = i;
  const v = all.find((x) => x.id === id);
  $('frame').src = `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0&modestbranding=1`;
  $('ptitle').textContent = v ? v.t : id;
  $('pmeta').textContent = v ? v.c + ' · ' + v.p : '';
  $('plink').href = 'https://www.youtube.com/watch?v=' + id;
  $('phn').hidden = !(v && v.hnid);
  if (v && v.hnid) $('phn').href = 'https://news.ycombinator.com/item?id=' + v.hnid;
  $('player').hidden = false;
  history.replaceState(null, '', '?v=' + id);
  seen.add(id); localStorage.seen = JSON.stringify([...seen]);
  document.querySelector(`[data-i="${i}"]`)?.classList.add('seen');
}
function close() { $('player').hidden = true; $('frame').src = ''; history.replaceState(null, '', location.pathname); }
function next() { if (cur >= 0 && view[cur + 1]) { if (cur + 1 >= shown) more(); play(view[cur + 1].id, cur + 1); } }

$('grid').onclick = (e) => { const c = e.target.closest('.card'); if (c) play(view[c.dataset.i].id, +c.dataset.i); };
$('more').onclick = more; $('close').onclick = close; $('next').onclick = next;
for (const id of ['src', 'tier', 'year', 'len', 'sort', 'unseen']) $(id).onchange = apply;
let t; $('q').oninput = () => { clearTimeout(t); t = setTimeout(apply, 150); };
$('paste').onkeydown = (e) => { if (e.key === 'Enter') { const id = ytId($('paste').value.trim()); if (id) { play(id, -1); $('paste').value = ''; } } };
document.onkeydown = (e) => { if (e.key === 'Escape' && !$('player').hidden) close(); else if (e.key === 'n' && !$('player').hidden) next(); };
