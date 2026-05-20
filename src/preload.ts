import { contextBridge, ipcRenderer } from 'electron';
import type { UsageStats } from './usage/types';

contextBridge.exposeInMainWorld('usageAPI', {
  onUpdate: (cb: (stats: UsageStats) => void) =>
    ipcRenderer.on('usage:update', (_e, s: UsageStats) => cb(s)),
  refresh: () => ipcRenderer.invoke('usage:refresh'),
  quit: () => ipcRenderer.send('app:quit'),
});
