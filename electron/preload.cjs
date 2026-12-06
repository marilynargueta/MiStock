const { contextBridge } = require('electron');

contextBridge.exposeInMainWorld('mistock', {
  isElectron: true,
  platform: process.platform
});
