// Ajan Ofisi arayüzü. Sunucudan SSE ile gelen görüntüyü çizer; sahneye (scene.js) veri
// window.officeActors = { project, actors, boards } ile gider. innerHTML kullanılmaz.

const $ = (id) => document.getElementById(id);
function el(tag, cls, text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text !== undefined && text !== null) n.textContent = text;
  return n;
}

/* ================================================================ tema */

const themeBtn = $('theme');
function setTheme(name) {
  if (name) document.documentElement.dataset.theme = name;
  else delete document.documentElement.dataset.theme;
  const dark = (name ?? (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')) === 'dark';
  themeBtn.textContent = dark ? '☾' : '☀';
  themeBtn.title = dark ? 'Açık temaya geç' : 'Koyu temaya geç';
  themeBtn.setAttribute('aria-label', themeBtn.title);
}
setTheme(localStorage.getItem('theme'));
themeBtn.addEventListener('click', () => {
  const now = document.documentElement.dataset.theme ?? (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
  const next = now === 'dark' ? 'light' : 'dark';
  localStorage.setItem('theme', next);
  setTheme(next);
});

/* ================================================================ Markdown → DOM (innerHTML yok) */

const FENCE_RE = /^\s{0,3}(`{3,}|~{3,})\s*([\w#+.-]*)\s*$/;
const HEAD_RE = /^\s{0,3}(#{1,6})\s+(.*?)\s*#*\s*$/;
const HR_RE = /^\s{0,3}([-*_])(?:\s*\1){2,}\s*$/;
const QUOTE_RE = /^\s{0,3}>\s?(.*)$/;
const LIST_RE = /^(\s*)([-*+]|\d{1,9}[.)])\s+(.*)$/;
const TABLE_SEP = /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/;

const leading = (l) => l.match(/^\s*/)[0].length;
const isTable = (lines, i) => lines[i].includes('|') && i + 1 < lines.length && lines[i + 1].includes('-') && TABLE_SEP.test(lines[i + 1]);
const isBlockStart = (lines, i) => {
  const l = lines[i];
  return FENCE_RE.test(l) || HEAD_RE.test(l) || HR_RE.test(l) || QUOTE_RE.test(l) || LIST_RE.test(l) || isTable(lines, i);
};

function renderMarkdown(src) {
  const frag = document.createDocumentFragment();
  const lines = String(src ?? '')
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((l) => l.replace(/^\t+/, (t) => '    '.repeat(t.length)));
  blocks(lines, frag, 0);
  return frag;
}

function blocks(lines, out, depth) {
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) {
      i++;
      continue;
    }
    let m;
    if (depth > 8) {
      // Aşırı iç içe yapı: düz metin olarak göster.
      out.append(el('p', '', lines.slice(i).join('\n')));
      return;
    }
    if ((m = FENCE_RE.exec(line))) {
      const close = new RegExp(`^\\s{0,3}${m[1][0] === '`' ? '`' : '~'}{${m[1].length},}\\s*$`);
      const body = [];
      i++;
      while (i < lines.length && !close.test(lines[i])) body.push(lines[i++]);
      i++;
      out.append(codeBlock(body.join('\n'), m[2]));
      continue;
    }
    if ((m = HEAD_RE.exec(line))) {
      const h = el(`h${Math.min(6, m[1].length + 2)}`);
      inline(m[2], h);
      out.append(h);
      i++;
      continue;
    }
    if (HR_RE.test(line)) {
      out.append(el('hr'));
      i++;
      continue;
    }
    if (QUOTE_RE.test(line)) {
      const inner = [];
      while (i < lines.length && (m = QUOTE_RE.exec(lines[i]))) {
        inner.push(m[1]);
        i++;
      }
      const q = el('blockquote');
      blocks(inner, q, depth + 1);
      out.append(q);
      continue;
    }
    if (isTable(lines, i)) {
      i = table(lines, i, out);
      continue;
    }
    if (LIST_RE.test(line)) {
      i = list(lines, i, out, depth);
      continue;
    }
    const para = [line.trim()];
    i++;
    while (i < lines.length && lines[i].trim() && !isBlockStart(lines, i)) para.push(lines[i++].trim());
    const p = el('p');
    inline(para.join('\n'), p);
    out.append(p);
  }
}

function list(lines, i, out, depth) {
  const first = LIST_RE.exec(lines[i]);
  const indent = first[1].length;
  const ordered = /\d/.test(first[2]);
  const root = el(ordered ? 'ol' : 'ul');
  if (ordered && parseInt(first[2], 10) !== 1) root.start = parseInt(first[2], 10);
  while (i < lines.length) {
    const m = LIST_RE.exec(lines[i]);
    if (!m || m[1].length !== indent || /\d/.test(m[2]) !== ordered) break;
    let text = m[3];
    const child = [];
    i++;
    while (i < lines.length) {
      const l = lines[i];
      if (!l.trim()) {
        let j = i;
        while (j < lines.length && !lines[j].trim()) j++;
        if (j < lines.length && leading(lines[j]) > indent) {
          child.push('');
          i++;
          continue;
        }
        break;
      }
      if (leading(l) > indent) {
        child.push(l);
        i++;
        continue;
      }
      if (!child.length && !isBlockStart(lines, i)) {
        text += `\n${l.trim()}`;
        i++;
        continue;
      }
      break;
    }
    const li = el('li');
    const task = /^\[([ xX])\]\s+([\s\S]*)$/.exec(text);
    if (task) {
      li.className = 'task';
      const box = el('input');
      box.type = 'checkbox';
      box.disabled = true;
      box.checked = task[1] !== ' ';
      li.append(box);
      text = task[2];
    }
    const span = el('span');
    inline(text, span);
    li.append(span);
    const filled = child.filter((s) => s.trim());
    if (filled.length) {
      const min = Math.min(...filled.map(leading));
      blocks(child.map((s) => s.slice(min)), li, depth + 1);
    }
    root.append(li);
    // Aynı listenin maddeleri arasındaki boş satırları atla.
    let j = i;
    while (j < lines.length && !lines[j].trim()) j++;
    if (j > i && j < lines.length) {
      const n = LIST_RE.exec(lines[j]);
      if (n && n[1].length === indent && /\d/.test(n[2]) === ordered) i = j;
    }
  }
  out.append(root);
  return i;
}

function splitRow(line) {
  let s = line.trim();
  if (s.startsWith('|')) s = s.slice(1);
  if (s.endsWith('|') && !s.endsWith('\\|')) s = s.slice(0, -1);
  const cells = [];
  let cur = '';
  let code = false;
  for (let k = 0; k < s.length; k++) {
    const c = s[k];
    if (c === '\\' && s[k + 1] === '|') {
      cur += '|';
      k++;
      continue;
    }
    if (c === '`') code = !code;
    if (c === '|' && !code) {
      cells.push(cur.trim());
      cur = '';
      continue;
    }
    cur += c;
  }
  cells.push(cur.trim());
  return cells;
}

function table(lines, i, out) {
  const head = splitRow(lines[i]);
  const align = splitRow(lines[i + 1]).map((c) => (c.startsWith(':') && c.endsWith(':') ? 'center' : c.endsWith(':') ? 'right' : c.startsWith(':') ? 'left' : ''));
  i += 2;
  const wrap = el('div', 'table-wrap');
  const t = el('table');
  const thead = el('thead');
  const hr = el('tr');
  head.forEach((c, k) => {
    const th = el('th');
    if (align[k]) th.style.textAlign = align[k];
    inline(c, th);
    hr.append(th);
  });
  thead.append(hr);
  const tbody = el('tbody');
  while (i < lines.length && lines[i].trim() && lines[i].includes('|')) {
    const tr = el('tr');
    const cells = splitRow(lines[i]);
    head.forEach((_, k) => {
      const td = el('td');
      if (align[k]) td.style.textAlign = align[k];
      inline(cells[k] ?? '', td);
      tr.append(td);
    });
    tbody.append(tr);
    i++;
  }
  t.append(thead, tbody);
  wrap.append(t);
  out.append(wrap);
  return i;
}

function safeUrl(raw) {
  try {
    const u = new URL(raw);
    return u.protocol === 'http:' || u.protocol === 'https:' ? u.href : null;
  } catch {
    return null;
  }
}

function link(label, href, out, raw = false) {
  const url = safeUrl(href);
  if (!url) {
    // Güvensiz ya da göreli bağlantı: yalnız metni göster.
    const span = el('span', 'bad-link');
    span.title = 'Yalnız http/https bağlantıları açılır';
    if (raw) span.textContent = label;
    else inline(label, span, true);
    out.append(span);
    return;
  }
  const a = el('a');
  a.href = url;
  a.target = '_blank';
  a.rel = 'noopener noreferrer';
  a.title = url;
  if (raw) a.textContent = label;
  else inline(label, a, true);
  out.append(a);
}

const WORD = /[\p{L}\p{N}]/u;
// noLinks: bağlantı metninin içinde yeniden bağlantı kurulmasın.
function inline(src, out, noLinks = false) {
  let buf = '';
  const flush = () => {
    if (buf) out.append(buf);
    buf = '';
  };
  let i = 0;
  while (i < src.length) {
    const c = src[i];
    const rest = src.slice(i);
    let m;
    if (c === '\n') {
      flush();
      out.append(el('br'));
      i++;
      continue;
    }
    if (c === '\\' && /[\\`*_[\]()#+\-.!|~>]/.test(src[i + 1] ?? '')) {
      buf += src[i + 1];
      i += 2;
      continue;
    }
    if (c === '`' && (m = /^(`+)([\s\S]+?)\1(?!`)/.exec(rest))) {
      flush();
      out.append(el('code', '', m[2].replace(/^ (.*) $/, '$1')));
      i += m[0].length;
      continue;
    }
    if (c === '[' && !noLinks && (m = /^\[((?:\\.|[^\]\\])+)\]\(\s*<?([^)\s>]+)>?(?:\s+"[^"]*")?\s*\)/.exec(rest))) {
      flush();
      link(m[1], m[2], out);
      i += m[0].length;
      continue;
    }
    if (c === '<' && !noLinks && (m = /^<(https?:\/\/[^>\s]+)>/.exec(rest))) {
      flush();
      link(m[1], m[1], out, true);
      i += m[0].length;
      continue;
    }
    if (c === 'h' && !noLinks && !WORD.test(src[i - 1] ?? '') && (m = /^https?:\/\/[^\s<>"]+/.exec(rest))) {
      const url = m[0].replace(/[.,;:!?)'"]+$/, '');
      flush();
      link(url, url, out, true);
      i += url.length;
      continue;
    }
    if (c === '*' && (m = /^\*\*\*(?=\S)([\s\S]*?\S)\*\*\*/.exec(rest))) {
      flush();
      const s = el('strong');
      const e = el('em');
      inline(m[1], e, noLinks);
      s.append(e);
      out.append(s);
      i += m[0].length;
      continue;
    }
    if ((c === '*' && (m = /^\*\*(?=\S)([\s\S]*?\S)\*\*/.exec(rest))) || (c === '_' && !WORD.test(src[i - 1] ?? '') && (m = /^__(?=\S)([\s\S]*?\S)__(?![\p{L}\p{N}])/u.exec(rest)))) {
      flush();
      const s = el('strong');
      inline(m[1], s, noLinks);
      out.append(s);
      i += m[0].length;
      continue;
    }
    if (c === '~' && (m = /^~~(?=\S)([\s\S]*?\S)~~/.exec(rest))) {
      flush();
      const s = el('del');
      inline(m[1], s, noLinks);
      out.append(s);
      i += m[0].length;
      continue;
    }
    if ((c === '*' && (m = /^\*([^\s*](?:[^*]*?[^\s*])?)\*(?!\*)/.exec(rest))) || (c === '_' && !WORD.test(src[i - 1] ?? '') && (m = /^_([^\s_](?:[^_]*?[^\s_])?)_(?![\p{L}\p{N}])/u.exec(rest)))) {
      flush();
      const s = el('em');
      inline(m[1], s, noLinks);
      out.append(s);
      i += m[0].length;
      continue;
    }
    buf += c;
    i++;
  }
  flush();
}

const KEYWORDS = 'const|let|var|function|return|if|else|for|while|of|in|import|from|export|default|async|await|new|class|extends|try|catch|finally|throw|null|undefined|true|false|this|typeof|def|self|None|True|False|elif|lambda|fn|pub|struct|impl|use|mut';
function highlight(code, lang, out) {
  const hashComments = /^(py|python|sh|bash|zsh|shell|yaml|yml|rb|ruby|toml)$/i.test(lang);
  const re = new RegExp(
    `(${hashComments ? '#[^\\n]*' : '\\/\\/[^\\n]*|\\/\\*[\\s\\S]*?\\*\\/'})|("(?:\\\\.|[^"\\\\\\n])*"|'(?:\\\\.|[^'\\\\\\n])*'|\`(?:\\\\.|[^\`\\\\])*\`)|\\b(\\d+(?:\\.\\d+)?)\\b|\\b(${KEYWORDS})\\b`,
    'g',
  );
  let last = 0;
  for (const m of code.matchAll(re)) {
    if (m.index > last) out.append(code.slice(last, m.index));
    const cls = m[1] ? 'tok-com' : m[2] ? 'tok-str' : m[3] ? 'tok-num' : 'tok-key';
    out.append(el('span', cls, m[0]));
    last = m.index + m[0].length;
  }
  if (last < code.length) out.append(code.slice(last));
}

function codeBlock(code, lang) {
  const box = el('div', 'codeblock');
  const bar = el('div', 'codebar');
  bar.append(el('span', '', lang || 'metin'));
  const copy = el('button', 'mini', 'Kopyala');
  copy.type = 'button';
  copy.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(code);
      copy.textContent = 'Kopyalandı';
    } catch {
      copy.textContent = 'Kopyalanamadı';
    }
    setTimeout(() => (copy.textContent = 'Kopyala'), 1400);
  });
  bar.append(copy);
  const pre = el('pre');
  const c = el('code');
  highlight(code, lang, c);
  pre.append(c);
  box.append(bar, pre);
  return box;
}

/* ================================================================ durum */

const STATUS = { running: 'çalışıyor', waiting: 'izin bekliyor', completed: 'bitti', failed: 'hata', idle: 'boşta' };
const CAT = { lead: 'Paşa', backend: 'Kömür', frontend: 'Pamuk', test: 'Duman', codex: 'Siyam', agy: 'Cimcime' };
const MODEL_NAMES = { sonnet: 'Sonnet · çalışkan', opus: 'Opus · derin düşünür', haiku: 'Haiku · eli çabuk' };
const MODE_NAMES = { default: 'Her şeyi bana sor', acceptEdits: 'Dosyaları sormadan düzenle', auto: 'Otomatik pilot' };
const TODO = { pending: 'sırada', in_progress: 'sürüyor', completed: 'bitti' };

let state = {};
let current = localStorage.getItem('project') ?? '';
let stream = null;
let selectedAgent = null;
let openBoard = null; // { kind: 'todos'|'tasks'|'git'|'report', id? }
let modelFor = '';
let modeFor = '';
const drawn = {};

// Yenilemede tıklanan düğme kaybolmasın: yalnız değişen kutu çizilir.
function draw(id, data, build) {
  const key = JSON.stringify(data);
  if (drawn[id] === key) return;
  drawn[id] = key;
  $(id).replaceChildren(...build());
}

function button(cls, text, onclick) {
  const b = el('button', cls, text);
  b.type = 'button';
  if (onclick) b.addEventListener('click', onclick);
  return b;
}

let toastTimer = 0;
function toast(text) {
  const t = $('toast');
  t.textContent = text;
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (t.hidden = true), 4000);
}

async function post(action, extra = {}) {
  const res = await fetch(`/${action}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ project: current, ...extra }),
  });
  if (!res.ok) toast(`Hata: ${res.status} ${await res.text()}`);
  return res;
}

function connect() {
  stream?.close();
  stream = new EventSource(`/events?project=${encodeURIComponent(current)}`);
  stream.onmessage = (e) => {
    state = JSON.parse(e.data);
    render();
  };
  stream.onerror = () => setStatus('off', 'Sunucuya bağlanılamıyor');
}

function selectProject(path) {
  current = path;
  localStorage.setItem('project', path);
  selectedAgent = null;
  openBoard = null;
  $('board').close();
  for (const k of Object.keys(drawn)) delete drawn[k];
  connect();
}

const ago = (ms) => {
  const m = Math.round((Date.now() - ms) / 60000);
  if (m < 1) return 'az önce';
  if (m < 60) return `${m} dk önce`;
  if (m < 1440) return `${Math.round(m / 60)} saat önce`;
  return `${Math.round(m / 1440)} gün önce`;
};
const clock = (ms) => new Date(ms).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
const baseName = (p) => p.split(/[\\/]/).filter(Boolean).at(-1) ?? p;

function avatar(role) {
  const a = el('span', 'avatar');
  a.dataset.role = role;
  return a;
}

const waitingFor = (lead, agentID) => lead.approvals.some((x) => x.agentID === agentID);

// Alt ajanlar ve Codex/agy çalışmaları tek listede.
function crew(lead) {
  if (!lead) return [];
  return [
    ...lead.agents.map((a) => ({
      id: a.id,
      role: a.type,
      name: a.type,
      desc: a.description,
      status: waitingFor(lead, a.id) ? 'waiting' : ['failed', 'stopped', 'killed'].includes(a.status) ? 'failed' : a.status === 'completed' ? 'completed' : 'running',
      meta: `${a.tools} araç · ${Math.round(a.tokens / 1000)}k token`,
      activity: a.activity,
      since: a.startedAt ?? 0,
      tools: a.tools,
      report: a.report ?? '',
      steps: a.steps ?? [],
    })),
    ...lead.sidekicks.map((r) => ({
      id: `run:${r.name}`,
      role: r.agent,
      name: r.agent,
      desc: r.name,
      status: r.status,
      meta: r.model,
      activity: '',
      report: r.report ?? '',
      steps: [],
    })),
  ];
}

const gitFiles = (git) => (git?.files ?? []).map((f) => [f.slice(0, 2).trim(), f.slice(3)]);

/* ================================================================ çizim */

function setStatus(kind, text) {
  const st = $('status');
  st.dataset.state = kind;
  st.textContent = text;
  st.title = text;
}

function renderTop() {
  const lead = state.lead;
  $('where-text').textContent = lead ? lead.name : 'Klasör seçilmedi';
  $('where').title = lead?.name ?? '';
  $('office-title').textContent = lead ? baseName(lead.name) : 'Ofis';

  const model = $('model');
  if (!model.options.length) model.replaceChildren(...state.models.map((m) => new Option(MODEL_NAMES[m] ?? m, m)));
  const mode = $('mode');
  if (!mode.options.length) mode.replaceChildren(...Object.entries(state.modes).map(([v, t]) => new Option(MODE_NAMES[v] ?? t, v)));
  if (lead && lead.name !== modelFor) {
    model.value = lead.model;
    modelFor = lead.name;
  }
  if (lead && `${lead.name}:${lead.mode}` !== modeFor) {
    mode.value = lead.mode;
    modeFor = `${lead.name}:${lead.mode}`;
  }

  // Tek düğme: müdür yoksa işe alır, varsa kovar.
  const start = $('start');
  start.disabled = !lead;
  start.className = lead?.running ? 'fire' : 'primary';
  start.querySelector('.label').textContent = lead?.running ? 'Müdürü kov' : 'Müdür işe al';
  start.title = lead?.running ? 'Oturumu kapatır; sonra geri çağırabilirsin' : 'Yeni bir oturum başlatır';
  $('resume').disabled = !lead || lead.running || !lead.canResume;
  $('interrupt').disabled = !lead?.busy;
  $('text').disabled = !lead?.running;
  $('text').placeholder = lead?.running ? "Müdüre yaz… (Enter gönderir, Shift+Enter alt satır)" : 'Önce bir müdür işe al';

  const waiting = lead?.approvals.length ?? 0;
  if (lead?.error) setStatus('off', `Hata: ${lead.error}`);
  else if (lead?.rateLimit?.status === 'rejected') setStatus('off', 'Claude limiti doldu');
  else if (!lead?.running) setStatus('off', 'Müdür koltuğu boş');
  else if (waiting) setStatus('waiting', `${waiting} cevap bekliyor`);
  else setStatus(lead.busy ? 'running' : 'idle', lead.busy ? 'Müdür çalışıyor' : 'Müdür seni bekliyor');
}

function renderSide() {
  const lead = state.lead;
  draw('projects', [state.projects, current], () => [
    ...state.projects.map((p) => {
      const b = button(`item${p.path === current ? ' selected' : ''}`, undefined, () => selectProject(p.path));
      const txt = el('span', 'grow');
      txt.append(el('span', 'name', p.name), el('small', '', p.waiting ? 'cevap bekliyor' : p.running ? 'müdür işte' : p.path));
      b.append(el('i', `dot ${p.waiting ? 'waiting' : p.running ? 'running' : 'off'}`), txt);
      b.title = p.path;
      return b;
    }),
    ...(state.projects.some((p) => p.path === current && p.added && !p.running)
      ? [button('item muted', 'Seçili klasörü listeden çıkar', async () => (await post('removeFolder')).ok && selectProject(''))]
      : []),
  ]);

  const sessions = lead?.sessions ?? [];
  draw('sessions', [current, sessions.map((s) => [s.id, s.title, ago(s.at)]), lead?.sessionId, lead?.running], () =>
    sessions.length
      ? sessions.map((s) => {
          const b = button(`item${s.id === lead.sessionId ? ' selected' : ''}`, undefined, () => post('open', { sessionId: s.id }));
          const txt = el('span', 'grow');
          txt.append(el('span', 'name', s.title), el('small', '', ago(s.at)));
          b.append(txt);
          b.disabled = lead.running && s.id !== lead.sessionId;
          b.title = b.disabled ? 'Başka oturuma geçmek için önce açık olanı kapat' : 'Konuşmayı göster';
          return b;
        })
      : [el('div', 'muted', lead ? 'Kayıtlı oturum yok' : 'Önce proje seç')],
  );

  draw('git', [current, lead?.git, !!lead], () => gitNodes(lead));
}

function gitNodes(lead) {
  const g = lead?.git;
  if (!g) return [el('div', 'muted', lead ? 'Git deposu değil' : 'Önce proje seç')];
  const head = el('div', 'branch');
  head.append(el('span', 'mono', g.branch));
  const out = [head, el('div', 'muted', g.count ? `${g.count} değişen dosya` : 'Çalışma alanı temiz')];
  for (const [k, f] of gitFiles(g)) {
    const row = el('div', 'gitfile');
    row.append(el('b', `st st-${k === '??' ? 'new' : k}`, k), el('span', 'mono', f));
    out.push(row);
  }
  const commits = el('div', 'commits');
  for (const [hash, subject, when] of g.commits) {
    const row = el('div', 'commit');
    row.append(el('span', 'mono hash', hash), el('span', 'subject', subject));
    row.title = when;
    commits.append(row);
  }
  out.push(commits);
  return out;
}

function renderActivity() {
  const rows = crew(state.lead);
  $('agent-count').textContent = String(rows.filter((r) => r.status !== 'completed').length);
  draw('agents', [rows.map((r) => [r.id, r.name, r.desc, r.status, r.meta]), selectedAgent], () =>
    rows.length
      ? rows.map((r) => {
          const b = button(`agent${selectedAgent === r.id ? ' selected' : ''}`, undefined, () =>
            window.dispatchEvent(new CustomEvent('office:select', { detail: r.id })),
          );
          const txt = el('span', 'grow');
          const top = el('span', 'name');
          top.append(el('b', '', r.name), el('span', 'cat', CAT[r.role] ?? ''));
          txt.append(top, el('small', '', r.desc));
          const right = el('span', 'right');
          right.append(el('span', `pill ${r.status}`, STATUS[r.status] ?? r.status), el('small', '', r.meta));
          b.append(avatar(r.role), txt, right);
          return b;
        })
      : [el('div', 'muted', 'Açık ajan yok')],
  );
  const events = state.lead?.events ?? [];
  draw('events', [current, events.length, events.at(-1)?.at], () =>
    events.length
      ? [...events].reverse().map((e) => {
          const row = el('div', 'event');
          const dot = el('i', 'dot');
          dot.dataset.role = e.text.split(/[: ]/)[0].replace('müdür', 'lead');
          row.append(el('time', 'mono', clock(e.at)), dot, el('span', '', e.text));
          return row;
        })
      : [el('div', 'muted', 'Henüz olay yok')],
  );
}

function renderLimits() {
  const limits = state.limits;
  draw('limit-rows', limits, () => {
    if (!limits.providers.length) return [el('div', 'muted', limits.loading ? 'Okunuyor…' : 'Limit okunamadı (giriş yapıldı mı?)')];
    return limits.providers.map((p) => {
      const row = el('div', 'limit');
      row.append(el('span', `prov prov-${p.name}`, p.name));
      for (const [key, label] of [['short', '5 saat'], ['week', 'hafta']]) {
        const w = p[key];
        if (!w) continue;
        // Sıfırlanma zamanı geçtiyse eski yüzde geçerli değildir.
        const stale = Date.parse(w.resetsAt) < Date.now();
        const used = stale ? 0 : Math.round(w.used);
        const cell = el('div', 'bar');
        cell.dataset.level = used >= 80 ? 'high' : used >= 60 ? 'mid' : 'low';
        const fill = el('i');
        fill.style.width = `${used}%`;
        const track = el('span', 'track');
        track.append(fill);
        const cap = el('span', 'cap');
        cap.append(el('span', '', label), el('b', '', stale ? '?' : `%${used}`));
        cell.append(cap, track);
        cell.title = w.resetsAt ? `Sıfırlanma: ${new Date(w.resetsAt).toLocaleString('tr-TR')}` : 'Henüz kullanılmadı';
        row.append(cell);
      }
      return row;
    });
  });
  $('limit-time').textContent = limits.updatedAt ? `güncellendi ${clock(limits.updatedAt)}` : '';
}

let lastLogKey = '';
function renderLog() {
  const lead = state.lead;
  const log = lead?.log ?? [];
  const typing = !!lead?.busy && !lead.approvals.length;
  const key = `${current}:${lead?.sessionId}:${log.length}:${log.at(-1)?.at}:${typing}:${!!lead?.running}`;
  if (key === lastLogKey) return;
  lastLogKey = key;
  const out = log.map((m) => {
    if (m.who === 'tool') {
      const row = el('div', 'msg tool');
      const [name, ...rest] = m.text.split(' ');
      row.append(el('b', '', name), el('span', '', rest.join(' ')));
      return row;
    }
    const mine = m.who === 'mete';
    const wrap = el('article', `msg ${mine ? 'user' : 'lead'}`);
    const meta = el('header');
    if (!mine) meta.append(avatar('lead'));
    meta.append(el('b', '', mine ? 'Sen' : 'Müdür'));
    // Eski oturumdan yüklenen satırlarda saat yoktur.
    if (m.at > 1e12) meta.append(el('time', '', clock(m.at)));
    const body = el('div', 'md');
    body.append(renderMarkdown(m.text));
    wrap.append(meta, body);
    return wrap;
  });
  if (!out.length) {
    const e = el('div', 'chat-empty');
    e.append(el('strong', '', lead?.running ? 'Müdür hazır' : 'Henüz konuşma yok'), el('span', '', lead?.running ? 'İlk mesajını yaz.' : 'Proje seçip bir müdür işe al.'));
    out.push(e);
  }
  if (typing) {
    const t = el('div', 'msg typing');
    t.append(avatar('lead'), el('span', '', 'Müdür çalışıyor'), el('i'), el('i'), el('i'));
    out.push(t);
  }
  $('log').replaceChildren(...out);
  $('log').scrollTop = $('log').scrollHeight;
}

function diffLines(toolName, input) {
  const lines = (sign, text) => String(text ?? '').split('\n').map((l) => [sign, l]);
  let out;
  if (toolName === 'Edit') out = [...lines('-', input.old_string), ...lines('+', input.new_string)];
  else if (toolName === 'Write') out = lines('+', input.content);
  else if (toolName === 'Bash') out = lines('$', input.command);
  else out = lines('#', JSON.stringify(input, null, 2));
  return out.length > 40 ? [...out.slice(0, 40), ['#', `… ${out.length - 40} satır daha`]] : out;
}

function answer(id, extra) {
  post('answer', { id, ...extra });
}

function approvalCard(ap, lead) {
  const agent = lead.agents.find((a) => a.id === ap.agentID);
  const role = agent?.type ?? 'lead';
  const who = agent?.type ?? (ap.agentID ? 'alt ajan' : 'Müdür');
  const isQuestion = ap.toolName === 'AskUserQuestion';
  const card = el('section', 'approval');
  const head = el('header');
  const title = el('div', 'grow');
  const target = ap.input.file_path ?? ap.input.description ?? '';
  title.append(el('strong', '', isQuestion ? `${who} soruyor` : `${who} izin istiyor`), el('small', '', isQuestion ? '' : `${ap.toolName}${target ? ` · ${target}` : ''}`));
  head.append(avatar(role), title, el('span', 'pill waiting', 'bekliyor'));
  card.append(head);

  const inputs = [];
  if (isQuestion) {
    for (const q of ap.input.questions) {
      const set = el('fieldset', 'question');
      set.append(el('legend', '', q.question));
      const fields = q.options.map((o) => {
        const label = el('label');
        const input = el('input');
        input.type = q.multiSelect ? 'checkbox' : 'radio';
        input.name = `${ap.id}-${q.question}`;
        input.value = o.label;
        label.append(input, ` ${o.label}${o.description ? ` — ${o.description}` : ''}`);
        set.append(label);
        return input;
      });
      const other = el('input', 'other');
      other.placeholder = 'Başka cevap';
      set.append(other);
      card.append(set);
      inputs.push({ q, fields, other });
    }
  } else {
    const pre = el('pre', 'diff');
    for (const [sign, text] of diffLines(ap.toolName, ap.input)) {
      pre.append(el('span', `d-${sign === '+' ? 'add' : sign === '-' ? 'del' : sign === '#' ? 'com' : 'cmd'}`, `${sign} ${text}`), '\n');
    }
    card.append(pre);
  }

  const actions = el('div', 'actions');
  const yes = button('primary', isQuestion ? 'Cevapla' : 'İzin ver', () => {
    const answers = {};
    for (const { q, fields, other } of inputs) {
      answers[q.question] = other.value.trim() || fields.filter((f) => f.checked).map((f) => f.value).join(', ');
      if (!answers[q.question]) return toast('Önce bir cevap seç ya da yaz.');
    }
    answer(ap.id, { allow: true, answers });
  });
  actions.append(yes);
  if (!isQuestion && ap.remember?.length) {
    const always = button('', 'Bu oturumda sorma', () => answer(ap.id, { allow: true, remember: true }));
    always.title = JSON.stringify(ap.remember);
    actions.append(always);
  }
  actions.append(button('danger', 'Reddet', () => answer(ap.id, { allow: false })));
  card.append(actions);
  return card;
}

function renderApprovals() {
  const lead = state.lead;
  const list = lead?.approvals ?? [];
  // Yalnız liste değişince çizilir; yarım kalan cevap silinmesin.
  draw('approvals', [current, list.map((a) => a.id)], () => list.map((a) => approvalCard(a, lead)));
}

/* ================================================================ sahneye veri */

function publish() {
  const lead = state.lead;
  const actors = [];
  const approvalsOf = (agentID) =>
    (lead?.approvals ?? [])
      .filter((a) => a.agentID === agentID)
      .map((a) => ({
        id: a.id,
        question: a.toolName === 'AskUserQuestion',
        remember: !!a.remember?.length,
        text: a.toolName === 'AskUserQuestion' ? a.input.questions[0]?.question : `${a.toolName} ${a.input.file_path ?? a.input.command ?? ''}`.slice(0, 120),
      }));
  if (lead?.running) {
    actors.push({
      id: 'lead',
      kind: 'lead',
      role: 'lead',
      name: 'Müdür',
      status: waitingFor(lead, null) ? 'waiting' : lead.busy ? 'running' : 'idle',
      since: lead.busy ? lead.busySince : 0,
      lines: [lead.info && `Model: ${lead.info.model}`, `İzin modu: ${state.modes[lead.mode]}`, lead.log.filter((m) => m.who === 'tool').at(-1)?.text],
      approvals: approvalsOf(null),
      report: !!lead.log.findLast((m) => m.who === 'lead'),
    });
  }
  const rows = crew(lead);
  for (const r of rows) {
    actors.push({
      id: r.id,
      kind: 'agent',
      role: r.role,
      name: r.name,
      status: r.status,
      lines: [r.desc, r.activity?.slice(0, 160), r.meta],
      since: r.since ?? 0,
      tools: r.tools ?? 0,
      approvals: approvalsOf(r.id),
      report: !!(r.report || r.steps.length),
    });
  }
  window.officeActors = {
    project: current,
    actors,
    boards: {
      todos: lead?.todos ?? [],
      tasks: rows.map((r) => ({ name: r.name, desc: r.desc, status: r.status })),
      git: lead?.git ? { branch: lead.git.branch, count: lead.git.count, files: gitFiles(lead.git) } : null,
    },
  };
  $('crew').textContent = actors.length ? `${actors.length} kedi ofiste` : 'ofis boş';
}

/* ================================================================ panolar ve rapor */

const TITLES = { todos: 'Yapılacaklar', tasks: 'Görev panosu', git: 'Git durumu' };

function boardNodes(board) {
  const lead = state.lead;
  const none = (text) => [el('div', 'muted', text)];
  if (!lead) return none('Önce proje seç.');
  if (board.kind === 'git') return gitNodes(lead);
  if (board.kind === 'todos') {
    if (!lead.todos?.length) return none('Müdür henüz yapılacaklar listesi tutmadı. Çok adımlı bir iş verdiğinde burada görünür.');
    return lead.todos.map((t) => {
      const row = el('div', 'todo');
      row.append(el('span', `pill ${t.status === 'completed' ? 'completed' : t.status === 'in_progress' ? 'running' : 'idle'}`, TODO[t.status] ?? t.status), el('span', '', t.content));
      return row;
    });
  }
  const rows = crew(lead);
  if (board.kind === 'tasks') {
    if (!rows.length) return none('Henüz alt ajan açılmadı.');
    return [['running', 'Sürüyor'], ['waiting', 'Cevap bekliyor'], ['failed', 'Hata'], ['completed', 'Bitti']].flatMap(([status, label]) => {
      const group = rows.filter((r) => r.status === status);
      if (!group.length) return [];
      return [
        el('h3', '', `${label} (${group.length})`),
        ...group.map((r) => {
          const b = button('agent', undefined, () => {
            closeBoard();
            window.dispatchEvent(new CustomEvent('office:select', { detail: r.id }));
          });
          const txt = el('span', 'grow');
          txt.append(el('b', '', r.name), el('small', '', r.desc));
          b.append(avatar(r.role), txt);
          return b;
        }),
      ];
    });
  }
  // rapor
  const md = (text) => {
    const body = el('div', 'md');
    body.append(renderMarkdown(text));
    return body;
  };
  if (board.id === 'lead') return [md(lead.log.findLast((m) => m.who === 'lead')?.text ?? 'Henüz mesaj yok.')];
  const r = rows.find((x) => x.id === board.id);
  if (!r) return none('Bu ajan artık listede değil.');
  return [
    el('div', 'muted', `${r.desc} · ${STATUS[r.status] ?? r.status}`),
    ...(r.report ? [el('h3', '', 'Rapor'), md(r.report)] : []),
    ...(r.steps.length ? [el('h3', '', 'Son adımlar'), ...r.steps.map((s) => el('div', 'mono step', s))] : []),
  ];
}

function renderBoard() {
  if (!openBoard) return;
  $('board-title').textContent = openBoard.kind === 'report' ? `${crew(state.lead).find((r) => r.id === openBoard.id)?.name ?? 'Müdür'} raporu` : TITLES[openBoard.kind];
  const lead = state.lead;
  draw('board-body', [openBoard, lead?.todos, lead?.git, lead?.agents, lead?.sidekicks, openBoard.id === 'lead' && lead?.log.length], () => boardNodes(openBoard));
}

function showBoard(board) {
  openBoard = board;
  delete drawn['board-body'];
  renderBoard();
  $('board').showModal();
}

function closeBoard() {
  openBoard = null;
  $('board').close();
}

/* ================================================================ bildirim */

let seenState = null;
const bell = $('bell');

function bellLabel() {
  if (!('Notification' in window)) return (bell.hidden = true);
  const on = Notification.permission === 'granted' && localStorage.getItem('notify') !== 'off';
  bell.classList.toggle('off', !on);
  bell.title = on ? 'Bildirimler açık (kapatmak için tıkla)' : Notification.permission === 'denied' ? 'Tarayıcı bildirimleri engelliyor' : 'Bildirimleri aç';
  bell.setAttribute('aria-label', bell.title);
}

bell.addEventListener('click', async () => {
  if (Notification.permission === 'granted') localStorage.setItem('notify', localStorage.getItem('notify') === 'off' ? 'on' : 'off');
  else await Notification.requestPermission();
  bellLabel();
});

function notify(text) {
  if (!document.hidden || !('Notification' in window)) return;
  if (Notification.permission !== 'granted' || localStorage.getItem('notify') === 'off') return;
  new Notification('Ajan Ofisi', { body: text });
}

// Bir önceki görüntüyle karşılaştırıp yalnız yeni olanı haber verir.
function watch() {
  const lead = state.lead;
  const next = {
    project: current,
    waiting: state.projects.filter((p) => p.waiting).map((p) => p.path),
    approvals: (lead?.approvals ?? []).map((a) => a.id),
    busy: !!lead?.busy,
    done: crew(lead).filter((r) => r.status === 'completed').map((r) => r.id),
  };
  if (seenState) {
    for (const p of next.waiting) if (!seenState.waiting.includes(p)) notify(`${baseName(p)}: cevap bekliyor`);
    if (seenState.project === current && lead) {
      if (next.approvals.some((id) => !seenState.approvals.includes(id)) && seenState.waiting.includes(current)) notify(`${baseName(current)}: yeni onay isteği`);
      for (const r of crew(lead)) if (r.status === 'completed' && !seenState.done.includes(r.id)) notify(`${r.name} işini bitirdi: ${r.desc}`);
      if (seenState.busy && !next.busy && lead.running) notify(`${baseName(current)}: müdür yanıtını bitirdi`);
    }
  }
  seenState = next;
  document.title = next.waiting.length ? `(${next.waiting.length}) Ajan Ofisi` : 'Ajan Ofisi';
}

/* ================================================================ etkileşimler */

function render() {
  // Kayıtlı klasör artık yoksa seçimi bırak.
  if (current && !state.lead && !state.projects.some((p) => p.path === current)) return selectProject('');
  renderTop();
  renderSide();
  renderActivity();
  renderLimits();
  renderLog();
  renderApprovals();
  renderBoard();
  publish();
  watch();
}

window.addEventListener('office:selected', (e) => {
  selectedAgent = e.detail;
  if (state.projects) renderActivity();
});
window.addEventListener('office:board', (e) => showBoard({ kind: e.detail }));
window.addEventListener('office:compose', () => $('text').focus());
window.addEventListener('office:report', (e) => showBoard({ kind: 'report', id: e.detail }));
window.addEventListener('office:answer', (e) => {
  const { id, kind } = e.detail;
  if (kind === 'question') return $('approvals').scrollIntoView({ block: 'nearest' });
  answer(id, { allow: kind !== 'deny', remember: kind === 'always' });
});
$('board-close').addEventListener('click', closeBoard);
$('board').addEventListener('close', () => (openBoard = null));
for (const b of document.querySelectorAll('[data-board]')) b.addEventListener('click', () => showBoard({ kind: b.dataset.board }));

$('start').addEventListener('click', () => (state.lead?.running ? post('close') : post('start', { model: $('model').value, mode: $('mode').value, resume: false })));
$('resume').addEventListener('click', () => post('start', { model: $('model').value, mode: $('mode').value, resume: true }));
$('mode').addEventListener('change', () => state.lead?.running && post('mode', { mode: $('mode').value }));
$('interrupt').addEventListener('click', () => post('interrupt'));
$('form').addEventListener('submit', (e) => {
  e.preventDefault();
  const text = $('text').value.trim();
  if (!text || !state.lead?.running) return;
  post('send', { text });
  $('text').value = '';
});
$('text').addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
    e.preventDefault();
    $('form').requestSubmit();
  }
});
for (const [id, cmd] of [['zoom-in', 'in'], ['zoom-out', 'out'], ['zoom-home', 'home']])
  $(id).addEventListener('click', () => window.dispatchEvent(new CustomEvent('office:view', { detail: cmd })));

async function browse(dir = '') {
  const res = await fetch(`/dirs?path=${encodeURIComponent(dir)}`);
  if (!res.ok) return toast(await res.text());
  const data = await res.json();
  $('picker-path').textContent = data.path;
  $('picker-list').replaceChildren(
    ...(data.dirs.length
      ? data.dirs.map((n) => {
          const b = button('item', undefined, () => browse(`${data.path}/${n}`));
          b.append(el('span', 'folder'), el('span', 'name', n));
          return b;
        })
      : [el('div', 'muted', 'Alt klasör yok')]),
  );
  $('picker-up').disabled = !data.parent;
  $('picker-up').onclick = () => browse(data.parent);
  $('picker-add').onclick = async () => {
    const added = await post('addFolder', { path: data.path });
    if (!added.ok) return;
    $('picker').close();
    selectProject((await added.json()).path);
  };
}
$('add').addEventListener('click', () => {
  $('picker').showModal();
  browse();
});
$('picker-cancel').addEventListener('click', () => $('picker').close());

bellLabel();
connect();
