const { app, BrowserWindow, Menu, shell } = require('electron');
const path = require('node:path');

const APP_URL = path.join(__dirname, '..', 'www', 'index.html');

function createWindow() {
  const win = new BrowserWindow({
    width: 460,
    height: 850,
    minWidth: 340,
    minHeight: 600,
    show: false,
    autoHideMenuBar: true,
    backgroundColor: '#07120d',
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true
    }
  });

  win.once('ready-to-show', () => win.show());
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://') || url.startsWith('http://')) shell.openExternal(url);
    return { action: 'deny' };
  });
  win.loadFile(APP_URL);
  return win;
}

app.setAppUserModelId('org.ansitou.quran.desktop');
app.whenReady().then(() => {
  Menu.setApplicationMenu(null);
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
