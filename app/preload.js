const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('pom', {
  onState: (fn) => ipcRenderer.on('state', (_e, s) => fn(s)),
  hit: (v) => ipcRenderer.send('hit', v),
  dragStart: () => ipcRenderer.send('drag-start'),
  dragEnd: () => ipcRenderer.send('drag-end'),
  cmd: (...a) => ipcRenderer.send('cmd', ...a),
});
