const { app, BrowserWindow, Menu, ipcMain, shell, net } = require('electron');
const path = require('path');
const { updater } = require('./update.cjs');
const FROM = 'https://raw.githubusercontent.com/israel66532-dotcom/seven-fronts-updates/main/', PAGE = 'https://github.com/israel66532-dotcom/seven-fronts-updates';
const up = updater({ fs: require('original-fs'), dir: path.join(app.getPath('userData'), 'versions'), url: !app.isPackaged && process.env.SF_UPDATES || FROM, current: app.getVersion(), fetch: (...a) => net.fetch(...a) });
// Prefer the discrete GPU on laptops that have two.
app.commandLine.appendSwitch('force_high_performance_gpu');
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
Menu.setApplicationMenu(null);
function create() {
  const win = new BrowserWindow({
    width: 1600, height: 900, minWidth: 1024, minHeight: 640, fullscreen: true,
    backgroundColor: '#12150f', title: 'שבע חזיתות', autoHideMenuBar: true,
    webPreferences: { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true, nodeIntegration: false, sandbox: true },
  });
  const own = path.join(__dirname, '..'); let got = null; try { got = up.pick(); } catch { /* the installed version runs */ }
  win.loadFile(path.join(got || own, 'dist', 'index.html'));
  if (got) win.webContents.once('did-fail-load', () => win.loadFile(path.join(own, 'dist', 'index.html')));
  win.webContents.on('before-input-event', (e, i) => {
    if (i.type === 'keyDown' && i.code === 'F11') { win.setFullScreen(!win.isFullScreen()); e.preventDefault(); }
  });
  win.webContents.setWindowOpenHandler(({ url }) => { if (url.startsWith('https://')) shell.openExternal(url); return { action: 'deny' }; });
}
ipcMain.on('quit', () => app.quit());
ipcMain.on('ready', () => { try { up.good(); } catch { /* read-only folder */ } });
ipcMain.handle('version', () => up.running());
ipcMain.handle('update-check', () => up.check().catch(() => null)); // no connection: no message
ipcMain.handle('update-fetch', e => { let t = 0; return up.fetch(k => { const n = Date.now(); if (n - t > 100 || k >= 1) { t = n; if (!e.sender.isDestroyed()) e.sender.send('update-progress', k); } }).then(() => true, () => false); });
ipcMain.on('restart', () => { app.relaunch(); app.quit(); });
ipcMain.on('download-page', () => shell.openExternal(PAGE));
if (!app.requestSingleInstanceLock()) app.quit(); else app.whenReady().then(create);
app.on('second-instance', () => { const w = BrowserWindow.getAllWindows()[0]; if (w) { if (w.isMinimized()) w.restore(); w.focus(); } });
app.on('window-all-closed', () => app.quit());
