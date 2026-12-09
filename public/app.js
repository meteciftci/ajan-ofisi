const $ = (id) => document.getElementById(id);
const el = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text !== undefined) n.textContent = text;
  return n;
};
let state = {};
let stream = null;
let approvalKey = '';
let logKey = '';
let modelFor = '';
let modeFor = '';
let current = localStorage.getItem('project') ?? '';
const drawn = {};

// 3 saniyelik yenilemede tıklanan düğme kaybolmasın: yalnız değişen kutu çizilir.
function draw(id, data, build) {
  const key = JSON.stringify(data);
  if (drawn[id] === key) return;
  drawn[id] = key;
  $(id).replaceChildren(...build());
}

async function post(action, extra = {}) {
  const res = await fetch(`/${action}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ project: current, ...extra }),
  });
  if (!res.ok) $('status').textContent = `Hata: ${res.status} ${await res.text()}`;
  return res;
}

function connect(project) {
  stream?.close();
  logKey = approvalKey = '';
  stream = new EventSource(`/events?project=${encodeURIComponent(project)}`);
  stream.onmessage = (e) => render(JSON.parse(e.data));
  stream.onerror = () => ($('status').textContent = 'Sunucuya bağlanılamıyor');
}

function fill(select, values) {
  if (select.options.length === values.length) return;
  select.replaceChildren(...values.map((v) => new Option(v, v)));
}

function select(project) {
  current = project;
  localStorage.setItem('project', project);
  for (const k of Object.keys(drawn)) delete drawn[k];
  connect(project);
}

function item(label, sub, cls, onclick) {
  const b = el('button', cls);
  b.append(el('span', '', label));
  if (sub) b.append(el('small', '', sub));
  b.onclick = onclick;
  return b;
}

function ago(ms) {
  const m = Math.round((Date.now() - ms) / 60000);
  if (m < 1) return 'az önce';
  if (m < 60) return `${m} dk önce`;
  if (m < 1440) return `${Math.round(m / 60)} saat önce`;
  return `${Math.round(m / 1440)} gün önce`;
}

function renderSide(next) {
  const lead = next.lead;
  draw('projects', [next.projects, current], () => [
    ...next.projects.map((p) => {
      const mark = p.waiting ? 'cevap bekliyor' : p.running ? 'lead açık' : '';
      const b = item(p.name, mark, p.path === current ? 'selected' : '', () => select(p.path));
      b.title = p.path;
      return b;
    }),
    ...(next.projects.some((p) => p.path === current && p.added && !p.running)
      ? [item('Seçili klasörü listeden çıkar', '', 'dim', async () => (await post('removeFolder')).ok && select(''))]
      : []),
  ]);
  const sessions = lead?.sessions ?? [];
  draw('sessions', [sessions.map((x) => [x.id, x.title, ago(x.at)]), lead?.sessionId, lead?.running], () =>
    sessions.length
      ? sessions.map((x) => {
          const b = item(x.title, ago(x.at), x.id === lead.sessionId ? 'selected' : '', () => post('open', { sessionId: x.id }));
          b.disabled = lead.running && x.id !== lead.sessionId;
          b.title = lead.running ? 'Başka oturuma geçmek için önce açık olanı kapat' : 'Konuşmayı göster';
          return b;
        })
      : [el('div', 'dim', lead ? 'Kayıtlı oturum yok' : 'Önce proje seç')],
  );
  const git = lead?.git;
  draw('git', [git, !!lead], () => {
    if (!git) return [el('div', 'dim', lead ? 'Git deposu değil' : 'Önce proje seç')];
    return [
      el('div', 'mono', git.branch),
      el('div', 'dim', git.count ? `${git.count} değişen dosya` : 'Temiz'),
      ...git.files.map((f) => el('div', 'mono dim', f)),
      ...git.commits.map(([hash, subject, when]) => {
        const row = el('div', 'commit', `${hash} ${subject}`);
        row.title = when;
        return row;
      }),
    ];
  });
}

function renderActivity(lead) {
  const agents = [...(lead?.agents ?? []), ...(lead?.sidekicks ?? []).map((r) => ({ type: r.agent, description: r.name, status: r.status }))];
  draw('agents', agents.map((a) => [a.type, a.description, a.status]), () =>
    agents.length
      ? agents.map((a) => {
          const row = el('div', 'agent');
          row.append(el('span', '', `${a.type} · ${a.description}`), el('small', a.status, STATUS[a.status] ?? a.status));
          return row;
        })
      : [el('div', 'dim', 'Açık ajan yok')],
  );
  const events = lead?.events ?? [];
  draw('events', events.at(-1)?.at ?? 0, () =>
    events.length
      ? [...events].reverse().map((e) => el('div', 'mono dim', `${new Date(e.at).toLocaleTimeString('tr-TR')} ${e.text}`))
      : [el('div', 'dim', 'Henüz olay yok')],
  );
}

async function browse(dir = '') {
  const res = await fetch(`/dirs?path=${encodeURIComponent(dir)}`);
  if (!res.ok) return ($('picker-path').textContent = await res.text());
  const data = await res.json();
  $('picker-path').textContent = data.path;
  $('picker-list').replaceChildren(...data.dirs.map((n) => item(n, '', '', () => browse(`${data.path}/${n}`))));
  $('picker-up').disabled = !data.parent;
  $('picker-up').onclick = () => browse(data.parent);
  $('picker-add').onclick = async () => {
    const added = await post('addFolder', { path: data.path });
    if (!added.ok) return;
    $('picker').close();
    select((await added.json()).path);
  };
}

function room(cls, title, lines) {
  const n = el('div', `room ${cls}`);
  n.append(el('h3', '', title));
  for (const [text, c] of lines) if (text) n.append(el('p', c ?? '', text));
  return n;
}

const STATUS = { running: 'çalışıyor', completed: 'bitti', failed: 'hata', stopped: 'durduruldu', killed: 'durduruldu', pending: 'bekliyor', paused: 'duraklatıldı' };

// 3D sahnenin (office.js) okuduğu oyuncu listesi.
function publish(lead) {
  const waiting = (id) => lead.approvals.some((a) => a.agentID === id);
  const actors = [];
  if (lead?.running) {
    actors.push({
      id: 'lead',
      kind: 'lead',
      role: 'lead',
      name: 'Lead',
      status: waiting(null) ? 'waiting' : lead.busy ? 'running' : 'idle',
      lines: [lead.info?.model, lead.log.filter((m) => m.who === 'tool').at(-1)?.text],
    });
  }
  for (const a of lead?.agents ?? []) {
    actors.push({
      id: a.id,
      kind: 'agent',
      role: a.type,
      name: a.type,
      status: waiting(a.id) ? 'waiting' : ['failed', 'stopped', 'killed'].includes(a.status) ? 'failed' : a.status === 'completed' ? 'completed' : 'running',
      lines: [a.description, a.activity, `${a.tools} araç · ${Math.round(a.tokens / 1000)}k token`],
    });
  }
  for (const r of lead?.sidekicks ?? []) {
    actors.push({ id: `run:${r.name}`, kind: 'agent', role: r.agent, name: `${r.agent} · ${r.name}`, status: r.status, lines: [r.model] });
  }
  window.officeActors = { project: current, actors };
}

function renderRooms(lead) {
  if (!lead || (!lead.running && !lead.agents.length && !lead.sidekicks.length)) {
    $('rooms').replaceChildren(room('lead', 'Boş ofis', [['Bir proje seç ve lead başlat.', 'dim']]));
    return;
  }
  const waiting = (id) => lead.approvals.some((a) => a.agentID === id);
  const rooms = [
    room(`lead ${waiting(null) ? 'waiting' : lead.busy ? 'running' : ''}`, 'Lead', [
      [!lead.running ? 'Kapalı' : waiting(null) ? 'Senden cevap bekliyor' : lead.busy ? 'Çalışıyor' : 'Mesajını bekliyor'],
      [lead.log.filter((m) => m.who === 'tool').at(-1)?.text, 'dim'],
      [lead.info && `${lead.info.model} · eklentiler: ${lead.info.plugins.join(', ') || 'yok'}`, 'dim'],
    ]),
    ...lead.agents.map((a) =>
      room(waiting(a.id) ? 'waiting' : a.status, a.type, [
        [a.description],
        [a.activity, 'dim'],
        [`${waiting(a.id) ? 'onay bekliyor' : STATUS[a.status] ?? a.status} · ${a.tools} araç · ${Math.round(a.tokens / 1000)}k token`, 'dim'],
      ]),
    ),
    ...lead.sidekicks.map((r) =>
      room(r.status, `${r.agent} · ${r.name}`, [[r.model, 'dim'], [STATUS[r.status], 'dim']]),
    ),
  ];
  $('rooms').replaceChildren(...rooms);
}

function renderLimits(limits) {
  const box = $('limits');
  box.replaceChildren(el('strong', '', 'Limitler'));
  if (!limits) return box.append(el('div', 'dim', 'ai-limits kaydı bulunamadı'));
  for (const p of limits.providers) {
    for (const [key, label] of [['short', '5 saat'], ['week', 'hafta']]) {
      const w = p[key];
      if (!w) continue;
      // Sıfırlanma zamanı geçtiyse eski yüzde geçerli değildir.
      const stale = Date.parse(w.resetsAt) < Date.now();
      const row = el('div', 'limit');
      const meter = el('meter');
      Object.assign(meter, { min: 0, max: 100, high: 80, optimum: 0, low: 60, value: stale ? 0 : w.used });
      row.title = `Sıfırlanma: ${new Date(w.resetsAt).toLocaleString('tr-TR')}`;
      row.append(el('span', '', `${p.name} ${label}`), meter, el('span', '', stale ? '?' : `%${Math.round(w.used)}`));
      box.append(row);
    }
  }
  box.append(el('div', 'dim', `Son güncelleme: ${new Date(limits.updatedAt).toLocaleTimeString('tr-TR')}`));
}

function renderLog(log) {
  const key = `${current}:${state.lead?.sessionId}:${log.length}:${log.at(-1)?.at}`;
  if (key === logKey) return;
  logKey = key;
  $('log').replaceChildren(...log.map((m) => el('div', `msg ${m.who}`, m.text)));
  $('log').scrollTop = $('log').scrollHeight;
}

// Cevap verilirken kart yeniden çizilmesin diye yalnız liste değişince güncellenir.
function renderApprovals(lead) {
  const list = lead?.approvals ?? [];
  const key = list.map((a) => a.id).join();
  if (key === approvalKey) return;
  approvalKey = key;
  $('approvals').replaceChildren(...list.map((a) => approvalCard(a, lead)));
}

function approvalCard(a, lead) {
  const card = el('div', 'approval');
  const who = a.agentID ? lead.agents.find((x) => x.id === a.agentID)?.type ?? 'alt ajan' : 'Lead';
  const isQuestion = a.toolName === 'AskUserQuestion';
  card.append(el('strong', '', isQuestion ? `${who} soruyor` : `${who} izin istiyor: ${a.toolName}`));
  const inputs = [];
  if (isQuestion) {
    for (const q of a.input.questions) {
      card.append(el('p', '', q.question));
      const fields = q.options.map((o) => {
        const label = el('label');
        const input = el('input');
        input.type = q.multiSelect ? 'checkbox' : 'radio';
        input.name = `${a.id}-${q.question}`;
        input.value = o.label;
        label.append(input, ` ${o.label} — ${o.description}`);
        card.append(label);
        return input;
      });
      const other = el('input');
      other.placeholder = 'Başka cevap';
      card.append(other);
      inputs.push({ q, fields, other });
    }
  } else {
    card.append(el('pre', '', JSON.stringify(a.input, null, 2)));
  }
  const yes = el('button', '', isQuestion ? 'Cevapla' : 'İzin ver');
  yes.onclick = () => {
    const answers = {};
    for (const { q, fields, other } of inputs) {
      answers[q.question] = other.value.trim() || fields.filter((f) => f.checked).map((f) => f.value).join(', ');
      if (!answers[q.question]) return;
    }
    post('answer', { id: a.id, allow: true, answers });
  };
  const always = el('button', '', 'Bu oturumda sorma');
  always.title = JSON.stringify(a.remember, null, 1);
  always.onclick = () => post('answer', { id: a.id, allow: true, remember: true });
  const no = el('button', '', 'Reddet');
  no.onclick = () => post('answer', { id: a.id, allow: false });
  card.append(el('br'), yes, ...(!isQuestion && a.remember?.length ? [always] : []), no);
  return card;
}

function render(next) {
  state = next;
  fill($('model'), next.models);
  const lead = next.lead;
  // Proje açılınca o lead'in son modeli seçili gelsin.
  if (lead && lead.name !== modelFor) {
    $('model').value = lead.model;
    modelFor = lead.name;
  }
  // Sunucu eski sürümse mod listesi gelmez; seçici gizli kalır.
  if (next.modes) {
    const select = $('mode');
    if (!select.options.length) select.replaceChildren(...Object.entries(next.modes).map(([v, t]) => new Option(t, v)));
    select.hidden = false;
    if (lead && `${lead.name}:${lead.mode}` !== modeFor) {
      select.value = lead.mode;
      modeFor = `${lead.name}:${lead.mode}`;
    }
  }
  $('start').disabled = !lead || lead.running;
  $('resume').disabled = !lead || lead.running || !lead.canResume;
  $('interrupt').disabled = !lead?.busy;
  $('close').disabled = !lead?.running;
  $('text').disabled = !lead?.running;
  $('status').textContent = lead?.error ? `Hata: ${lead.error}` : lead?.rateLimit?.status === 'rejected' ? 'Claude limiti doldu' : '';
  $('where').textContent = lead ? lead.name : 'Klasör seçilmedi';
  renderSide(next);
  renderActivity(lead);
  renderRooms(lead);
  publish(lead);
  renderLimits(next.limits);
  renderLog(lead?.log ?? []);
  renderApprovals(lead);
}

$('add').onclick = () => {
  $('picker').showModal();
  browse();
};
$('picker-cancel').onclick = () => $('picker').close();
$('start').onclick = () => post('start', { model: $('model').value, mode: $('mode').value, resume: false });
$('resume').onclick = () => post('start', { model: $('model').value, mode: $('mode').value, resume: true });
$('mode').onchange = () => state.lead?.running && post('mode', { mode: $('mode').value });
$('interrupt').onclick = () => post('interrupt');
$('close').onclick = () => post('close');
$('form').onsubmit = (e) => {
  e.preventDefault();
  const text = $('text').value.trim();
  if (!text || !state.lead?.running) return;
  post('send', { text });
  $('text').value = '';
};
$('text').onkeydown = (e) => {
  if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
    e.preventDefault();
    $('form').requestSubmit();
  }
};
connect(current);
