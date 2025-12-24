import { contextBridge, ipcRenderer } from 'electron'

contextBridge.exposeInMainWorld('api', {
  listWindows: () => ipcRenderer.invoke('windows:list'),
  addWindow: (payload) => ipcRenderer.invoke('windows:add', payload),
  switchWindow: (id) => ipcRenderer.invoke('windows:switch', id),
  updateWindow: (payload) => ipcRenderer.invoke('windows:update', payload),
  removeWindow: (id) => ipcRenderer.invoke('windows:remove', id),
  clearWindow: (id) => ipcRenderer.invoke('windows:clear', id),
})
