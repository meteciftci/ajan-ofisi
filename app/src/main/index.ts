import { app, BrowserWindow, dialog, ipcMain, Menu, nativeImage, Notification, Tray } from 'electron';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import en from '../renderer/locales/en.json';
import tr from '../renderer/locales/tr.json';
import { AGENT_KINDS, type AgentKind, type Decision, type Settings, type State } from '../shared/types.ts';
import { createAgents } from './agents.ts';
import { gitInfo } from './git.ts';
import { prepareHooks } from './hooks.ts';
import { createStore } from './store.ts';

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
    backgroundColor: '#16161c',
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
      settings: store.settings,
    });
    const changed = () => {
      send('state', state());
      const waiting = agents.approvals().length;
      tray?.setTitle(waiting ? `🐱 ${waiting}` : '🐱');
    };

    const agents = await createAgents({
      args: prepareHooks(path.join(data, 'hooks'), path.join(app.getAppPath(), 'resources', 'hook.sh')),
      gateAgy: () => store.settings.gateAgy,
      changed,
      data: (id, chunk) => send('data', id, chunk),
      asked: (session, approval) => {
        if (win?.isFocused()) return;
        const note = new Notification({
          title: `${texts().approvalNeeded}: ${path.basename(session.project)}`,
          body: `${approval.tool} ${approval.detail}`.slice(0, 200),
        });
        note.on('click', show);
        note.show();
      },
    });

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
      const result = await dialog.showOpenDialog(win!, { properties: ['openDirectory', 'createDirectory'] });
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
    handle('startSession', (project: string, kind: AgentKind, cols: number, rows: number) =>
      store.projects.includes(project) && AGENT_KINDS.includes(kind) ? agents.start(project, kind, cols, rows) : null,
    );
    handle('closeSession', (id: string) => agents.close(id));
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
