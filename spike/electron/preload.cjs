const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('meow', {
  start: (agent, cols, rows) => ipcRenderer.invoke('start', agent, cols, rows),
  stop: (agent) => ipcRenderer.send('stop', agent),
  input: (agent, data) => ipcRenderer.send('input', agent, data),
  resize: (agent, cols, rows) => ipcRenderer.send('resize', agent, cols, rows),
  answer: (id, decision) => ipcRenderer.send('answer', id, decision),
  gate: (on) => ipcRenderer.send('gate', on),
  on: (channel, fn) => ['data', 'exit', 'hook', 'approval', 'closed'].includes(channel) && ipcRenderer.on(channel, (_e, v) => fn(v)),
});
