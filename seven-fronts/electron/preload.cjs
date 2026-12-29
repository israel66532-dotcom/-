const { contextBridge, ipcRenderer } = require('electron');
let on = null; ipcRenderer.on('update-progress', (_, k) => on?.(k));
contextBridge.exposeInMainWorld('desktop', {
  quit: () => ipcRenderer.send('quit'),
  ready: () => ipcRenderer.send('ready'),
  version: () => ipcRenderer.invoke('version'),
  checkUpdate: () => ipcRenderer.invoke('update-check'),
  fetchUpdate: f => { on = f; return ipcRenderer.invoke('update-fetch'); },
  restart: () => ipcRenderer.send('restart'),
  download: () => ipcRenderer.send('download-page'),
});
