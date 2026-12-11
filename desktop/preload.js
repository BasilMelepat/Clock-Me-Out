'use strict';
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('clk', {
  onView: (cb) => ipcRenderer.on('widget:view', (_event, view) => cb(view)),
  drag: (phase, sx, sy) => ipcRenderer.send('widget:drag', { phase, sx, sy }),
  menu: () => ipcRenderer.send('widget:menu'),
  open: () => ipcRenderer.send('widget:open'),
  hide: () => ipcRenderer.send('widget:hide'),
});
