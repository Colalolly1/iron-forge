import { contextBridge, ipcRenderer } from 'electron';
import type { Api } from './api';

const ask = (what: string) => (...args: unknown[]) => ipcRenderer.invoke(what, ...args);
const on = (what: string) => (fn: () => void) => {
  const run = () => fn();
  ipcRenderer.on(what, run);
  return () => { ipcRenderer.off(what, run); };
};

const names = ['data', 'save', 'status', 'openLinking', 'closeLinking', 'forgetPhone', 'saveSettings', 'addToClaude', 'importBackup', 'saveBackup', 'showFiles', 'dismissNotice'] as const;
contextBridge.exposeInMainWorld('forge', {
  ...Object.fromEntries(names.map(n => [n, ask(n)])),
  onData: on('changed'),
  onStatus: on('status'),
} as unknown as Api);
