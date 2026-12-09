// Kullanım limitleri: her aracın kendisine sorulur, model çağrılmaz, eklenti gerekmez.
import { query } from '@anthropic-ai/claude-agent-sdk';
import { spawn } from 'node:child_process';

const EVERY_MS = 5 * 60_000;
const WIN = process.platform === 'win32';

// Windows'ta codex ve agy .cmd olabildiği için kabukla açılır (argümanlar sabittir).
const open = (command, args, cwd) =>
  WIN ? spawn([command, ...args].join(' '), { cwd, shell: true, windowsHide: true }) : spawn(command, args, { cwd });

// Satırları okur; `pick` bir sonuç döndürünce süreç kapatılır.
function ask(child, input, pick, ms = 20_000) {
  return new Promise((resolve) => {
    let rest = '';
    const done = (value) => {
      clearTimeout(timer);
      child.stdin.end();
      child.kill();
      resolve(value);
    };
    const timer = setTimeout(done, ms);
    child.on('error', () => done());
    child.on('close', () => done());
    child.stdin.on('error', () => {});
    child.stdout.on('data', (chunk) => {
      const lines = (rest + chunk).split('\n');
      rest = lines.pop();
      for (const line of lines) {
        let value;
        try {
          value = pick(JSON.parse(line));
        } catch {
          continue;
        }
        if (value) return done(value);
      }
    });
    if (input) child.stdin.write(input);
    else child.stdin.end();
  });
}

// { short: 5 saatlik, week: haftalık }; hiçbiri yoksa undefined.
const quota = (list) => {
  const find = (minutes) => list.find((x) => x.minutes === minutes && typeof x.used === 'number');
  const [short, week] = [find(300), find(10080)].map((x) => x && { used: x.used, resetsAt: x.resetsAt });
  return short || week ? { short, week } : undefined;
};

async function claude({ env, executable, cwd }) {
  let release;
  const silent = (async function* () {
    await new Promise((r) => (release = r));
  })();
  const q = query({ prompt: silent, options: { env, cwd, pathToClaudeCodeExecutable: executable, settingSources: [], persistSession: false } });
  let timer;
  try {
    // SDK'nın deneysel yöntemi: sürüm yükseltince değişebilir.
    const usage = await Promise.race([
      q.usage_EXPERIMENTAL_MAY_CHANGE_DO_NOT_RELY_ON_THIS_API_YET(),
      new Promise((_, reject) => (timer = setTimeout(() => reject(new Error('zaman aşımı')), 20_000))),
    ]);
    const r = usage.rate_limits ?? {};
    return quota(
      [[300, r.five_hour], [10080, r.seven_day]].map(([minutes, w]) => ({ minutes, used: w?.utilization ?? undefined, resetsAt: w?.resets_at ?? undefined })),
    );
  } finally {
    clearTimeout(timer);
    release?.();
    q.close();
  }
}

function codex({ cwd }) {
  const requests = [
    { id: 1, method: 'initialize', params: { clientInfo: { name: 'ajan-ofisi', version: '1' } } },
    { method: 'initialized', params: {} },
    { id: 2, method: 'account/rateLimits/read', params: {} },
  ];
  const child = open('codex', ['-s', 'read-only', '-a', 'never', 'app-server'], cwd);
  return ask(child, requests.map((r) => `${JSON.stringify(r)}\n`).join(''), (m) => {
    const found = m.id === 2 && m.result?.rateLimits;
    if (!found) return;
    return quota(
      [found.primary, found.secondary].map((w) => ({
        minutes: Number(w?.windowDurationMins),
        used: w?.usedPercent,
        resetsAt: w?.resetsAt ? new Date(w.resetsAt * 1000).toISOString() : undefined,
      })),
    );
  });
}

function gemini({ cwd }) {
  const child = open('agy', ['-p', '/usage', '--output-format', 'json'], cwd);
  return ask(child, null, (m) => {
    const group = m.command?.data?.groups?.find((g) => /^gemini/i.test(g.name ?? ''));
    if (!group) return;
    return quota(
      (group.buckets ?? []).map((b) => ({
        minutes: { '5h': 300, weekly: 10080 }[b.window],
        used: typeof b.remaining_fraction === 'number' ? 100 - b.remaining_fraction * 100 : undefined,
        // Hiç kullanılmamış pencerenin sıfırlanma zamanı 1970 gelir.
        resetsAt: Date.parse(b.reset_time) > 0 ? b.reset_time : undefined,
      })),
    );
  });
}

const SOURCES = { claude, codex, gemini };

// Son bilinen değeri hemen döner, bayatladıysa arkada yeniler.
export function createLimits(options, onChange) {
  const found = {};
  let updatedAt = 0;
  let askedAt = 0;
  let pending = 0;
  return function limits() {
    if (!pending && Date.now() - askedAt > EVERY_MS) {
      askedAt = Date.now();
      for (const [name, source] of Object.entries(SOURCES)) {
        pending++;
        Promise.resolve()
          .then(() => source(options))
          .catch(() => undefined)
          .then((value) => {
            pending--;
            if (value) {
              found[name] = value;
              updatedAt = Date.now();
            }
            onChange();
          });
      }
    }
    return { updatedAt, loading: pending > 0, providers: Object.keys(SOURCES).filter((n) => found[n]).map((name) => ({ name, ...found[name] })) };
  };
}
