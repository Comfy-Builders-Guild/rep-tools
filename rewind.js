// rewind.js : shared bits for the Architect Rewind Tool pages
//
// The rewind list and the era settings come from the Architect Rewind Tool Google Sheet.
// The Sheet's Refresh writes a "Web" tab, and only that tab is published to the web as CSV.
// Paste that published CSV link into RT_WEB_URL below.

const RT_WEB_URL = 'https://docs.google.com/spreadsheets/d/e/2PACX-1vS6BA28dNw5t8JVApo4ZsRWWEzTxNnjz37w44BzBm2U6Dx_mzTd2aiiz-n8qlXOOKN5DVQXw_tYiUQn/pub?gid=2031694097&single=true&output=csv';   // File > Share > Publish to web > "Web" tab > Comma-separated values (.csv) > Publish > copy the link

// Used until the Sheet is connected (or if it can't be reached)
const RT_DEFAULTS = { era: 'E18', swap: '!ArchitectSwap_', sub: 'builderse18\\PlayerRewinds', refreshed: '' };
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
  const out = { settings: Object.assign({}, RT_DEFAULTS), files: [], ok: false, msg: '' };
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
  rtParseCSV(text).forEach(function (r) {
    const kind = (r[0] || '').trim();
    if (kind === 'Setting') {
      const k = (r[1] || '').trim(), v = (r[2] || '').trim();
      if (k === 'Era' && v) out.settings.era = v;
      if (k === 'Swap replay name starts with' && v) out.settings.swap = v;
      if (k === 'Usual rewind subfolder' && v) out.settings.sub = v;
      if (k === 'Last refreshed') out.settings.refreshed = v;
    } else if (kind === 'File' && (r[5] || '').trim()) {
      out.files.push({ era: (r[1] || '').trim(), player: (r[2] || '').trim(), ticket: (r[3] || '').trim(),
        cleaned: (r[4] || '').trim(), file: (r[5] || '').trim(), url: (r[6] || '').trim() });
    }
  });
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
function rtRound(n) { return Math.round(n * 100) / 100; }
