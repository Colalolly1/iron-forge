import { app, BrowserWindow, dialog, ipcMain, Menu, nativeImage, nativeTheme, safeStorage, session, shell, Tray } from 'electron';
import { existsSync } from 'node:fs';
import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import { Host } from '../../../src/sync/host';
import type { RecordKey } from '../../../src/sync/records';
import { partOf } from '../../../src/sync/records';
import type { Api, Settings, Status } from '../api';
import { homeAddresses, SyncServer } from './server';
import { Store, Vault } from './store';

app.setName('Iron Forge');
// Kept apart from Electron's own files, in a folder a person can recognise.
const dir = process.env.IRON_FORGE_DIR || path.join(app.getPath('appData'), 'Iron Forge', 'Data');
app.setPath('userData', path.join(path.dirname(dir), path.basename(dir) === 'Data' ? 'App' : `${path.basename(dir)}-app`));
if (process.platform === 'win32') app.setAppUserModelId('com.ironforge.desktop');

// It talks to the phone and to nobody else: no looking for updates or dictionaries.
app.commandLine.appendSwitch('disable-component-update');
app.commandLine.appendSwitch('disable-background-networking');
app.commandLine.appendSwitch('no-proxy-server');
app.commandLine.appendSwitch('host-resolver-rules', 'MAP * ~NOTFOUND');

const port = Number(process.env.IRON_FORGE_PORT) || undefined;
const startedQuietly = process.argv.includes('--quiet');

const vault: Vault = {
  lock: plain => (safeStorage.isEncryptionAvailable() ? `s:${safeStorage.encryptString(plain).toString('base64')}` : `p:${plain}`),
  unlock: locked => (locked.startsWith('s:') ? safeStorage.decryptString(Buffer.from(locked.slice(2), 'base64')) : locked.slice(2)),
};

let store: Store;
let host: Host;
let server: SyncServer;
let win: BrowserWindow | null = null;
let tray: Tray | null = null;
let quitting = false;

const asset = (name: string) => path.join(app.getAppPath(), 'assets', name);
const tell = (what: 'changed' | 'status') => win?.webContents.send(what);

// ─── The window ─────────────────────────────────────────────────────────────

const isDark = () => (store.settings.theme === 'system' ? nativeTheme.shouldUseDarkColors : store.settings.theme === 'dark');
/** The same as the page's own colours, so nothing flashes and the buttons in the corner belong. */
const chrome = () => (isDark() ? { back: '#0f1214', ink: '#c9d0d4' } : { back: '#e9edef', ink: '#3b464c' });

function paint(): void {
  nativeTheme.themeSource = store.settings.theme;
  if (!win) return;
  const c = chrome();
  win.setBackgroundColor(c.back);
  if (process.platform === 'win32') win.setTitleBarOverlay({ color: c.back, symbolColor: c.ink, height: 40 });
}

function openWindow(): void {
  if (win) { if (win.isMinimized()) win.restore(); win.show(); win.focus(); return; }
  const c = chrome();
  win = new BrowserWindow({
    width: 1360, height: 880, minWidth: 980, minHeight: 640, show: false,
    title: 'Iron Forge', icon: asset('icon.png'), backgroundColor: c.back,
    titleBarStyle: 'hidden',
    ...(process.platform === 'win32' ? { titleBarOverlay: { color: c.back, symbolColor: c.ink, height: 40 } } : {}),
    webPreferences: { preload: path.join(app.getAppPath(), 'out', 'preload.js'), contextIsolation: true, sandbox: true, nodeIntegration: false, spellcheck: false },
  });
  win.removeMenu();
  win.once('ready-to-show', () => win?.show());
  // The window shows Iron Forge and nothing else.
  win.webContents.on('will-navigate', e => e.preventDefault());
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.on('close', e => {
    host.closeLinking();
    if (!quitting && store.settings.background && store.phones().length > 0) {
      e.preventDefault();
      win?.hide();
      showTray();
    }
  });
  win.on('closed', () => { win = null; });
  win.loadFile(path.join(app.getAppPath(), 'out', 'index.html'));
}

function showTray(): void {
  if (tray) return;
  tray = new Tray(nativeImage.createFromPath(asset(process.platform === 'win32' ? 'icon.ico' : 'tray.png')));
  tray.setToolTip('Iron Forge is keeping in step with your phone');
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: 'Open Iron Forge', click: openWindow },
    { type: 'separator' },
    { label: 'Quit', click: () => { quitting = true; app.quit(); } },
  ]));
  tray.on('click', openWindow);
}

/** Opens quietly with Windows, so the phone always finds it. Only once there is a phone, and only if wanted. */
function startWithWindows(): void {
  if (process.platform !== 'win32' || !app.isPackaged) return;
  app.setLoginItemSettings({ openAtLogin: store.settings.background && store.phones().length > 0, args: ['--quiet'] });
}

// ─── What the window can ask for ────────────────────────────────────────────

const claudeAddOn = () => path.join(app.isPackaged ? process.resourcesPath : app.getAppPath(), app.isPackaged ? 'iron-forge.mcpb' : 'out/iron-forge.mcpb');

const answers: { [K in keyof Omit<Api, 'onData' | 'onStatus'>]: (...a: any[]) => ReturnType<Api[K]> } = {
  data: async () => store.data,
  save: async (changes: [RecordKey, unknown][]) => {
    if (!Array.isArray(changes) || !changes.every(c => Array.isArray(c) && typeof c[0] === 'string' && partOf(c[0]))) throw new Error('That could not be saved.');
    await store.put(new Map(changes), 'pc');
  },
  status: async (): Promise<Status> => ({
    pcName: store.pcName,
    addresses: homeAddresses(),
    phones: store.phones().map(({ key, ...p }) => p),
    code: host.currentCode(),
    trouble: server.trouble,
    notice: store.notice,
    settings: store.settings,
    claude: existsSync(claudeAddOn()) ? 'ready' : 'missing',
    version: app.getVersion(),
  }),
  openLinking: async () => {
    // The first time, this is when Windows asks whether to let the phone in.
    await server.start();
    host.openLinking();
  },
  closeLinking: async () => {
    host.closeLinking();
    if (store.phones().length === 0) await server.stop();
  },
  forgetPhone: async (id: string) => {
    await store.forgetPhone(id);
    startWithWindows();
    if (store.phones().length === 0) await server.stop();
    tell('status');
  },
  saveSettings: async (s: Partial<Settings>) => {
    const next: Partial<Settings> = {};
    if (s.theme && ['system', 'dark', 'light'].includes(s.theme)) next.theme = s.theme;
    if (typeof s.background === 'boolean') next.background = s.background;
    await store.saveSettings(next);
    paint();
    startWithWindows();
    tell('status');
  },
  addToClaude: async () => {
    if (!existsSync(claudeAddOn())) return { ok: false, why: 'This copy of Iron Forge came without the Claude add-on.' };
    // Copied out, because it is opened by another program and has to outlive an update of this one.
    const copy = path.join(dir, 'iron-forge.mcpb');
    await fs.copyFile(claudeAddOn(), copy);
    const why = await shell.openPath(copy);
    if (!why) return { ok: true };
    shell.showItemInFolder(copy);
    return { ok: false, why: "Windows doesn't know what opens this file yet. Install the Claude app, then try again, or drag the file that was just shown into Claude's Settings, under Extensions." };
  },
  importBackup: async () => {
    const r = await dialog.showOpenDialog(win!, { title: 'Open a backup from your phone', filters: [{ name: 'Iron Forge backup', extensions: ['json'] }], properties: ['openFile'] });
    if (r.canceled || !r.filePaths[0]) return null;
    return store.importBackup(await fs.readFile(r.filePaths[0], 'utf8'));
  },
  saveBackup: async () => {
    const r = await dialog.showSaveDialog(win!, { title: 'Save a backup', defaultPath: path.join(app.getPath('documents'), `iron-forge-backup-${new Date().toISOString().slice(0, 10)}.json`) });
    if (r.canceled || !r.filePath) return null;
    await fs.writeFile(r.filePath, store.backupText(), 'utf8');
    return r.filePath;
  },
  showFiles: async () => { await shell.openPath(dir); },
  dismissNotice: async () => { store.notice = null; tell('status'); },
};

// ─── Starting ───────────────────────────────────────────────────────────────

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', (_e, argv) => { if (!argv.includes('--quiet')) openWindow(); });
  app.on('window-all-closed', () => { if (!tray) app.quit(); });
  app.on('before-quit', () => { quitting = true; });
  app.whenReady().then(async () => {
    session.defaultSession.setSpellCheckerEnabled(false);
    session.defaultSession.setPermissionRequestHandler((_w, _p, done) => done(false));
    store = await Store.open(dir, vault);
    host = new Host(store, {
      linked: () => { startWithWindows(); tell('status'); },
      codeChanged: () => tell('status'),
      synced: () => tell('status'),
      unlinked: id => { answers.forgetPhone(id); },
    });
    server = new SyncServer(host, port);
    store.onChange(() => tell('changed'));
    for (const [name, fn] of Object.entries(answers)) ipcMain.handle(name, (_e, ...args) => (fn as (...a: unknown[]) => unknown)(...args));
    nativeTheme.on('updated', paint);
    paint();
    if (store.phones().length > 0) await server.start();
    startWithWindows();
    if (startedQuietly && store.phones().length > 0) showTray();
    else openWindow();
  }).catch(e => {
    dialog.showErrorBox('Iron Forge could not start', String(e?.message ?? e));
    app.quit();
  });
}
