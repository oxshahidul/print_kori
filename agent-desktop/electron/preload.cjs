const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('agentApi', {
  pair: (payload) => ipcRenderer.invoke('agent:pair', payload),
  getState: () => ipcRenderer.invoke('agent:getState'),
  openDashboard: () => ipcRenderer.invoke('agent:openDashboard'),
  disconnect: () => ipcRenderer.invoke('agent:disconnect'),
  onState: (cb) => ipcRenderer.on('agent:state', (_event, state) => cb(state)),
  onJob: (cb) => ipcRenderer.on('agent:job', (_event, job) => cb(job)),
  onJobDone: (cb) => ipcRenderer.on('agent:jobDone', (_event, done) => cb(done)),
  onError: (cb) => ipcRenderer.on('agent:error', (_event, message) => cb(message)),
});
