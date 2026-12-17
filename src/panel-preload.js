const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('panel', {
  getState: () => ipcRenderer.invoke('panel-get-state'),
  onState: (fn) => ipcRenderer.on('panel-state', (_e, s) => fn(s)),
  onTail: (fn) => ipcRenderer.on('panel-tail', (_e, x) => fn(x)),
  onReset: (fn) => ipcRenderer.on('panel-reset', () => fn()),
  onShown: (fn) => ipcRenderer.on('panel-shown', () => fn()),
  act: (action, arg) => ipcRenderer.send('panel-action', action, arg),
  reportSize: (size) => ipcRenderer.send('panel-size', size),
});
