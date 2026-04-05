const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  selectAudioFolder: () => ipcRenderer.invoke('select-audio-folder'),
  selectVideoFile: () => ipcRenderer.invoke('select-video-file'),
  selectOutputFile: () => ipcRenderer.invoke('select-output-file'),
  processVideos: (config) => ipcRenderer.invoke('process-videos', config),
  onProgress: (callback) => ipcRenderer.on('progress', (_event, value) => callback(value))
});
