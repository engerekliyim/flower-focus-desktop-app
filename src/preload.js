const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('bitki', {
  getConfig: () => ipcRenderer.invoke('get-config'),
  onState: (fn) => ipcRenderer.on('state', (_e, s) => fn(s)),
  onEffect: (fn) => ipcRenderer.on('effect', (_e, name) => fn(name)),
  onCursor: (fn) => ipcRenderer.on('cursor', (_e, p) => fn(p)),
  onHeld: (fn) => ipcRenderer.on('held', (_e, on) => fn(on)),
  onPanelOpen: (fn) => ipcRenderer.on('panel-open', (_e, on) => fn(on)),
  reportTop: (y) => ipcRenderer.send('plant-top', y),
  setHit: (on) => ipcRenderer.send('hit', on),
  dragStart: () => ipcRenderer.send('drag-start'),
  dragEnd: () => ipcRenderer.send('drag-end'),
  openMenu: () => ipcRenderer.send('menu'),
  water: () => ipcRenderer.send('water'),
});
