const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  // Records CRUD
  getRecords: () => ipcRenderer.invoke('records:getAll'),
  addRecord: (record) => ipcRenderer.invoke('records:add', record),
  updateRecord: (id, updates) => ipcRenderer.invoke('records:update', id, updates),
  deleteRecord: (id) => ipcRenderer.invoke('records:delete', id),

  // Config
  getConfig: () => ipcRenderer.invoke('config:get'),
  updateConfig: (config) => ipcRenderer.invoke('config:update', config),

  // Export
  exportCSV: () => ipcRenderer.invoke('export:csv')
});
