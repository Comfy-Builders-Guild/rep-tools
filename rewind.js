// rewind.js : shared bits for the Architect Rewind Tool pages
//
// The rewind list and the era settings come from the Architect Rewind Tool Google Sheet.
// The Sheet's Refresh writes a "Web" tab, and only that tab is published to the web as CSV.
// Paste that published CSV link into RT_WEB_URL below.

const RT_WEB_URL = 'https://docs.google.com/spreadsheets/d/e/2PACX-1vS6BA28dNw5t8JVApo4ZsRWWEzTxNnjz37w44BzBm2U6Dx_mzTd2aiiz-n8qlXOOKN5DVQXw_tYiUQn/pub?gid=2031694097&single=true&output=csv';   // File > Share > Publish to web > "Web" tab > Comma-separated values (.csv) > Publish > copy the link

// Used until the Sheet is connected (or if it can't be reached)
const RT_DEFAULTS = {
  era: 'E18', swap: '!ArchitectSwap_', sub: 'builderse18\\PlayerRewinds', refreshed: '', start: '2026-11-14',
  // Item stand rules by week of the era: boss trophies and biome items allowed, added each week (up to and including)
  weeks: [
    { w: 1, boss: '', biome: '' },
    { w: 2, boss: 'Eikthyr, Elder, Bonemass', biome: 'Meadows, Black Forest, Swamp' },
    { w: 3, boss: 'Moder', biome: 'Mountain' },
    { w: 4, boss: 'Yagluth', biome: 'Plains' },
    { w: 5, boss: 'The Queen', biome: 'Mistlands' },
    { w: 6, boss: 'Fader', biome: 'Ashlands' },
    { w: 7, boss: '', biome: 'Deep North' }
  ],
  counts: []   // [{ prefab, note }] for the /count-prefab commands
};
const RT_SEP = '  ·  ';   // "Player  ·  file name" in the pick lists

// ---------- data ----------
function rtParseCSV(text) {
  const rows = []; let row = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; }
      else cell += c;
    } else if (c === '"') q = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; }
    else cell += c;
  }
  if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
  return rows;
}

// Returns { settings, files, ok, msg }. files: [{ era, player, ticket, cleaned, file, url }]
async function rtLoad() {
  const out = { settings: JSON.parse(JSON.stringify(RT_DEFAULTS)), files: [], ok: false, msg: '' };
  if (!RT_WEB_URL) { out.msg = 'The rewind list isn\'t connected yet, so type the file name yourself. Commands still work.'; return out; }
  const key = 'rtWeb', now = Date.now();
  let text = '';
  try {
    const c = JSON.parse(sessionStorage.getItem(key) || 'null');
    if (c && now - c.t < 5 * 60 * 1000) text = c.text;   // reuse for 5 minutes while moving between pages
  } catch (e) {}
  if (!text) {
    try {
      const r = await fetch(RT_WEB_URL, { cache: 'no-store' });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      text = await r.text();
      try { sessionStorage.setItem(key, JSON.stringify({ t: now, text: text })); } catch (e) {}
    } catch (e) {
      out.msg = 'Couldn\'t load the rewind list right now. Type the file name yourself, or try again in a minute.';
      return out;
    }
  }
  const weeks = [], counts = [];
  rtParseCSV(text).forEach(function (r) {
    const kind = (r[0] || '').trim();
    if (kind === 'Setting') {
      const k = (r[1] || '').trim(), v = (r[2] || '').trim();
      if (k === 'Era' && v) out.settings.era = v;
      if (k === 'Swap replay name starts with' && v) out.settings.swap = v;
      if (k === 'Usual rewind subfolder' && v) out.settings.sub = v;
      if (k === 'Last refreshed') out.settings.refreshed = v;
      if (k === 'Era start date' && v) out.settings.start = v;
    } else if (kind === 'Week' && Number(r[1])) {
      weeks.push({ w: Number(r[1]), boss: (r[2] || '').trim(), biome: (r[3] || '').trim() });
    } else if (kind === 'Count' && (r[1] || '').trim()) {
      counts.push({ prefab: (r[1] || '').trim(), note: (r[2] || '').trim() });
    } else if (kind === 'File' && (r[5] || '').trim()) {
      out.files.push({ era: (r[1] || '').trim(), player: (r[2] || '').trim(), ticket: (r[3] || '').trim(),
        cleaned: (r[4] || '').trim(), file: (r[5] || '').trim(), url: (r[6] || '').trim() });
    }
  });
  if (weeks.length) out.settings.weeks = weeks.sort(function (a, b) { return a.w - b.w; });
  if (counts.length) out.settings.counts = counts;
  out.ok = true;
  out.msg = out.files.length + ' player rewinds' + (out.settings.refreshed ? ' · list refreshed ' + out.settings.refreshed : '');
  return out;
}

// A pick-list label, and the file name back out of one (or the text as typed)
function rtLabel(f) { return f.player + RT_SEP + f.file; }
function rtFileOf(v) {
  v = String(v || '').trim();
  const i = v.lastIndexOf('·');
  return i === -1 ? v : v.slice(i + 1).trim();
}
function rtFind(files, name) {
  const n = String(name || '').toLowerCase();
  return files.find(function (f) { return f.file.toLowerCase() === n; }) || null;
}
// Fills a <datalist> with every rewind, player first, so typing a name finds it
function rtFillList(dl, files) {
  dl.innerHTML = '';
  files.slice().sort(function (a, b) { return a.player.localeCompare(b.player) || b.era.localeCompare(a.era); })
    .forEach(function (f) { const o = document.createElement('option'); o.value = rtLabel(f); dl.appendChild(o); });
}

// ---------- page helpers ----------
function rtToast(msg) {
  let t = document.querySelector('.toast');
  if (!t) { t = document.createElement('div'); t.className = 'toast'; t.setAttribute('role', 'status'); document.body.appendChild(t); }
  t.textContent = msg; t.hidden = false;
  clearTimeout(rtToast.h); rtToast.h = setTimeout(function () { t.hidden = true; }, 1800);
}
async function rtCopy(text) {
  try { await navigator.clipboard.writeText(text); }
  catch (e) {
    const ta = document.createElement('textarea'); ta.value = text; document.body.appendChild(ta); ta.select();
    try { document.execCommand('copy'); } catch (e2) {}
    ta.remove();
  }
  rtToast('Copied');
}
// Sets a command box: text to show, and whether it's a real command (copyable) or a "fill this in first" note
function rtCmd(box, text, ready) {
  box.querySelector('code').textContent = text;
  box.classList.toggle('wait', !ready);
}
// Every .cmd box on the page gets a Copy button that copies whatever it shows
function rtWireCopy() {
  document.querySelectorAll('.cmd').forEach(function (box) {
    if (box.querySelector('button')) return;
    const b = document.createElement('button'); b.type = 'button'; b.textContent = 'Copy';
    b.addEventListener('click', function () { rtCopy(box.querySelector('code').textContent); });
    box.appendChild(b);
  });
}
// Which week of the era a date is in, and everything allowed on item stands up to that week
function rtDate(v) {
  v = String(v || '').trim();
  let m = v.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) return new Date(+m[1], +m[2] - 1, +m[3]);
  m = v.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})/);
  if (m) return new Date(+m[3] < 100 ? 2000 + +m[3] : +m[3], +m[1] - 1, +m[2]);
  return null;
}
function rtWeek(settings, today) {
  const start = rtDate(settings.start) || rtDate(RT_DEFAULTS.start);
  const t = today || new Date();
  const d0 = new Date(t.getFullYear(), t.getMonth(), t.getDate());
  const day = Math.floor((d0 - start) / 86400000) + 1;
  const week = day < 1 ? 0 : Math.floor((day - 1) / 7) + 1;
  const ws = settings.weeks || [];
  const last = ws.length ? ws[ws.length - 1].w : 1;
  const upTo = Math.min(week, last);
  const split = function (v) { return String(v || '').split(',').map(function (x) { return x.trim(); }).filter(function (x) { return x && x.toLowerCase() !== 'x'; }); };
  const boss = [], biome = [];
  ws.forEach(function (x) { if (x.w <= upTo) { boss.push.apply(boss, split(x.boss)); biome.push.apply(biome, split(x.biome)); } });
  return { day: day, week: week, start: start, boss: boss, biome: biome, maxed: week >= last };
}

function rtRound(n) { return Math.round(n * 100) / 100; }
