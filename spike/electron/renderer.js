/* global Terminal, FitAddon, meow */
const panes = {};

const el = (tag, className, text) => {
  const e = document.createElement(tag);
  if (className) e.className = className;
  if (text) e.textContent = text;
  return e;
};

function setStatus(agent, status) {
  const s = panes[agent].status;
  s.textContent = status;
  s.className = status === 'onay bekliyor' ? 'status wait' : 'status';
}

for (const [agent, title] of [['claude', 'Claude Code'], ['codex', 'Codex'], ['agy', 'Antigravity']]) {
  const section = el('section');
  const bar = el('div', 'bar');
  const status = el('span', 'status', 'kapalı');
  const start = el('button', '', 'Başlat');
  const stop = el('button', '', 'Durdur');
  bar.append(el('b', '', title), status, start, stop);
  const box = el('div', 'term');
  const cards = el('div');
  const log = el('div', 'log');
  section.append(bar, box, cards, log);
  document.querySelector('main').append(section);

  const term = new Terminal({ fontSize: 12, fontFamily: 'ui-monospace, Menlo, monospace' });
  const fit = new FitAddon.FitAddon();
  term.loadAddon(fit);
  term.open(box);
  fit.fit();
  term.onData((data) => meow.input(agent, data));
  term.onResize(({ cols, rows }) => meow.resize(agent, cols, rows));
  new ResizeObserver(() => fit.fit()).observe(box);

  start.onclick = async () => {
    term.reset();
    setStatus(agent, 'açılıyor');
    try {
      await meow.start(agent, term.cols, term.rows);
      term.focus();
    } catch (e) {
      setStatus(agent, 'açılamadı');
      term.write(String(e.message));
    }
  };
  stop.onclick = () => meow.stop(agent);
  panes[agent] = { term, status, cards, log };
}

meow.on('data', ({ agent, data }) => panes[agent].term.write(data));
meow.on('exit', ({ agent }) => setStatus(agent, 'kapalı'));
meow.on('hook', ({ agent, event, tool, detail, status }) => {
  const { log } = panes[agent];
  log.append(el('div', '', `${new Date().toLocaleTimeString('tr')} ${event} ${tool} ${detail}`.slice(0, 200)));
  while (log.childElementCount > 200) log.firstChild.remove();
  log.scrollTop = log.scrollHeight;
  if (status) setStatus(agent, status);
});
meow.on('approval', ({ id, agent, tool, detail }) => {
  const card = el('div', 'card');
  card.dataset.id = id;
  card.append(el('b', '', `Onay: ${tool}`), el('code', '', detail));
  for (const [label, decision] of [['İzin ver', 'allow'], ['Reddet', 'deny'], ['Terminale bırak', null]]) {
    const button = el('button', '', label);
    button.onclick = () => meow.answer(id, decision);
    card.append(button);
  }
  panes[agent].cards.append(card);
});
meow.on('closed', ({ id }) => document.querySelector(`.card[data-id="${id}"]`)?.remove());

document.getElementById('gate').onchange = (e) => meow.gate(e.target.checked);
document.getElementById('workspace').textContent = `Deneme klasörü: ${new URLSearchParams(location.search).get('workspace')}`;
