const { app, BrowserWindow, ipcMain, dialog } = require('electron')
const path = require('path')
const fs = require('fs')

const PORT = process.env.GODYNAMO_BRIDGE_PORT
const TOKEN = process.env.GODYNAMO_BRIDGE_TOKEN

const BACKGROUND = '#1e1f24' // --bg in renderer/styles.css

// Windows and macOS drop the native title bar: the renderer draws its own title strip
// (the drag region) and the system only overlays the window controls on it. Elsewhere
// the native frame stays and the strip is just a header.
function chromeOptions() {
  if (process.platform === 'win32') {
    return {
      titleBarStyle: 'hidden',
      // height matches --tb in renderer/styles.css
      titleBarOverlay: { color: BACKGROUND, symbolColor: '#a6adc8', height: 36 },
    }
  }
  if (process.platform === 'darwin') {
    return { titleBarStyle: 'hidden', titleBarOverlay: { height: 36 } }
  }
  return {}
}

function createWindow() {
  const win = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 760,
    minHeight: 480,
    title: 'GoDynamo',
    icon: path.join(__dirname, 'icon.ico'),
    backgroundColor: BACKGROUND,
    autoHideMenuBar: true,
    ...chromeOptions(),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  })
  win.loadFile(path.join(__dirname, 'renderer', 'index.html'))
}

app.whenReady().then(() => {
  if (!PORT || !TOKEN) {
    dialog.showErrorBox(
      'GoDynamo',
      'Missing GODYNAMO_BRIDGE_PORT / GODYNAMO_BRIDGE_TOKEN.\nLaunch the GUI via: go run . gui'
    )
    app.quit()
    return
  }
  // The renderer never sees the token directly; the preload fetches it once via IPC.
  ipcMain.handle('bridge-info', () => ({
    baseUrl: `http://127.0.0.1:${PORT}`,
    token: TOKEN,
  }))
  // Export: native Save dialog + write file (renderer builds the content).
  ipcMain.handle('export-file', async (_event, { defaultName, content }) => {
    const { canceled, filePath } = await dialog.showSaveDialog({
      defaultPath: defaultName,
      filters: [
        { name: 'JSON', extensions: ['json'] },
        { name: 'CSV', extensions: ['csv'] },
        { name: 'All Files', extensions: ['*'] },
      ],
    })
    if (canceled || !filePath) {
      return { canceled: true }
    }
    await fs.promises.writeFile(filePath, content, 'utf8')
    return { path: filePath }
  })
  createWindow()
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  app.quit()
})
