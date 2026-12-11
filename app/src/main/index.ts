import { app, BrowserWindow, dialog, ipcMain, Menu, nativeImage, Notification, Tray } from 'electron';
import { homedir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import en from '../renderer/locales/en.json';
import tr from '../renderer/locales/tr.json';
import { AGENT_KINDS, type AgentKind, type Decision, type Session, type Settings, type State, type ToolId } from '../shared/types.ts';
import { createAgents } from './agents.ts';
import { fixPath } from './env.ts';
import { gitInfo } from './git.ts';
import { prepareHooks } from './hooks.ts';
import { inShell, launch } from './launch.ts';
import { createStore } from './store.ts';
import { createWorkspace } from './workspace.ts';
import { TOOL_IDS, checkTools, setupCommand } from './tools.ts';

const HERE = path.dirname(fileURLToPath(import.meta.url));
let win: BrowserWindow | null = null;
let tray: Tray | null = null;
let quitting = false;

function createWindow() {
  win = new BrowserWindow({
    width: 1400,
    height: 880,
    minWidth: 900,
    minHeight: 560,
    title: 'Meowdesk',
    backgroundColor: '#0e0f13',
    // macOS'ta başlık çubuğu arayüzün içine katlanır; trafik ışıkları kenar çubuğunda durur.
    ...(process.platform === 'darwin' ? { titleBarStyle: 'hiddenInset' as const, trafficLightPosition: { x: 16, y: 15 } } : {}),
    webPreferences: { preload: path.join(HERE, '../preload/index.cjs'), contextIsolation: true, sandbox: true },
  });
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (e) => e.preventDefault());
  // Kapatınca ajanlar sürsün: pencere gizlenir, uygulama tepside kalır.
  win.on('close', (e) => {
    if (quitting) return;
    e.preventDefault();
    win?.hide();
  });
  if (process.env.ELECTRON_RENDERER_URL) void win.loadURL(process.env.ELECTRON_RENDERER_URL);
  else void win.loadFile(path.join(HERE, '../renderer/index.html'));
}

const show = () => {
  win?.show();
  win?.focus();
};

if (!app.requestSingleInstanceLock()) app.quit();
else
  void app.whenReady().then(async () => {
    await fixPath();
    const data = app.getPath('userData');
    const store = createStore(path.join(data, 'meowdesk.json'), app.getLocale().startsWith('tr') ? 'tr' : 'en');
    const texts = () => (store.settings.language === 'tr' ? tr : en);

    const send = (channel: string, ...args: unknown[]) => {
      if (win && !win.isDestroyed()) win.webContents.send(channel, ...args);
    };
    const state = (): State => ({
      projects: store.projects,
      sessions: agents.sessions(),
      approvals: agents.approvals(),
      worktrees: store.worktrees,
      settings: store.settings,
    });
    const changed = () => {
      send('state', state());
      const waiting = agents.approvals().length;
      tray?.setTitle(waiting ? `🐱 ${waiting}` : '🐱');
    };

    const hooks = prepareHooks(path.join(data, 'hooks'), path.join(app.getAppPath(), 'resources', 'hook.sh'));
    const notify = (title: string, body: string) => {
      if (win?.isFocused()) return;
      const note = new Notification({ title, body: body.slice(0, 200) });
      note.on('click', show);
      note.show();
    };
    const agents = await createAgents({
      exited: () => void workspace.sweep(),
      finished: (session: Session) => {
        void workspace.count(session.id);
        if (store.settings.notifyDone) notify(`${texts().finished}: ${path.basename(session.project)}`, `${session.name} #${session.number}`);
      },
      gateAgy: () => store.settings.gateAgy,
      changed,
      data: (id, chunk) => send('data', id, chunk),
      asked: (session, approval) => {
        if (store.settings.notifyApproval) notify(`${texts().approvalNeeded}: ${path.basename(session.project)}`, `${approval.tool} ${approval.detail}`);
      },
    });

    const workspace = createWorkspace({ store, agents, root: path.join(homedir(), '.meowdesk', 'worktrees'), changed });
    void workspace.sweep();
    setInterval(() => void workspace.sweep(), 30_000);

    // Yalnız kendi penceremizden gelen istekler.
    const ours = (sender: Electron.WebContents) => sender === win?.webContents;
    const handle = (channel: string, fn: (...args: any[]) => unknown) =>
      ipcMain.handle(channel, (e, ...args) => (ours(e.sender) ? fn(...args) : null));
    const on = (channel: string, fn: (...args: any[]) => void) =>
      ipcMain.on(channel, (e, ...args) => {
        if (ours(e.sender)) fn(...args);
      });

    handle('getState', state);
    handle('addProject', async () => {
      const result = await dialog.showOpenDialog(win!, {
        properties: ['openDirectory', 'createDirectory'],
        defaultPath: store.settings.projectRoot || undefined,
      });
      const [dir] = result.filePaths;
      if (!dir) return null;
      store.add(dir);
      changed();
      return dir;
    });
    handle('removeProject', (project: string) => {
      for (const s of agents.sessions()) if (s.project === project) agents.close(s.id);
      store.remove(project);
      changed();
    });
    handle('startSession', async (project: string, kind: AgentKind, custom: string, cols: number, rows: number) => {
      if (!store.projects.includes(project) || !AGENT_KINDS.includes(kind)) return null;
      const running = agents.sessions().filter((s) => s.project && s.kind !== 'shell' && s.status !== 'exited').length;
      if (kind !== 'shell' && running >= store.settings.maxAgents) return null;
      const command = launch(kind, custom, store.settings, hooks);
      return command && workspace.start(project, kind, command, cols, rows);
    });
    handle('checkTools', () => checkTools(store.settings.paths));
    handle('runSetup', (tool: ToolId, action: 'install' | 'login', cols: number, rows: number) => {
      if (!TOOL_IDS.includes(tool) || (action !== 'install' && action !== 'login')) return null;
      const command = setupCommand(tool, action, store.settings.paths);
      return command ? agents.start('', 'shell', { name: tool, ...inShell(command) }, homedir(), cols, rows) : null;
    });
    handle('closeSession', (id: string) => agents.close(id));
    handle('review', (id: string) => workspace.review(id));
    handle('merge', (id: string, message: string) => workspace.merge(id, String(message)));
    handle('discard', (id: string) => workspace.discard(id));
    handle('send', (id: string, text: string) => workspace.send(id, String(text)));
    handle('git', (project: string) => (store.projects.includes(project) ? gitInfo(project) : null));
    on('input', (id: string, text: string) => agents.input(id, text));
    on('resize', (id: string, cols: number, rows: number) => agents.resize(id, cols, rows));
    on('answer', (id: string, decision: Decision) =>
      agents.answer(id, decision === 'allow' || decision === 'deny' ? decision : null),
    );
    on('setSettings', (change: Partial<Settings>) => {
      store.update(change);
      buildTray();
      changed();
    });

    function buildTray() {
      tray ??= new Tray(nativeImage.createEmpty());
      tray.setTitle('🐱');
      tray.setToolTip('Meowdesk');
      tray.setContextMenu(
        Menu.buildFromTemplate([
          { label: texts().show, click: show },
          { label: texts().quit, click: () => app.quit() },
        ]),
      );
    }

    let disposed = false;
    app.on('before-quit', (e) => {
      quitting = true;
      if (disposed) return;
      e.preventDefault();
      void agents.dispose().then(() => {
        disposed = true;
        app.quit();
      });
    });
    app.on('activate', show);
    app.on('second-instance', show);

    createWindow();
    buildTray();
  });
