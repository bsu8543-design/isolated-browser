import { app, BrowserWindow, BrowserView, ipcMain, session } from 'electron'
import path from 'node:path'
import Store from 'electron-store'
import { randomUUID } from 'crypto'

// Persistent store for windows
const store = new Store({
  name: 'isolated-browser',
  defaults: {
    windows: [
      { id: 'default', name: 'Google', url: 'https://www.google.com' },
    ],
  },
})

let mainWindow = null
let currentView = null
let currentWindowId = null

function layoutCurrentView() {
  if (!mainWindow || !currentView) return
  const sidebarWidth = 280
  const { width, height } = mainWindow.getBounds()
  currentView.setBounds({ x: sidebarWidth, y: 0, width: Math.max(100, width - sidebarWidth), height: Math.max(100, height) })
}

function createMainWindow() {
  mainWindow = new BrowserWindow({
    width: 1200,
    height: 800,
    backgroundColor: '#111111',
    title: 'Isolated Browser',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
      spellcheck: false,
    },
  })

  mainWindow.on('closed', () => {
    mainWindow = null
  })

  mainWindow.on('resize', () => layoutCurrentView())

  // Load renderer
  mainWindow.loadFile(path.join(__dirname, '../renderer/index.html'))

  // Initialize first view
  const first = store.get('windows')[0]
  if (first) {
    attachView(first.id)
  }
}

function viewPartition(id) {
  return `persist:win-${id}` // persistent isolated partition per window id
}

function attachView(id) {
  const windows = store.get('windows')
  const info = windows.find(w => w.id === id)
  if (!mainWindow || !info) return

  // destroy old view
  if (currentView) {
    try { mainWindow.removeBrowserView(currentView) } catch {}
    // Avoid destroy typing issues: let GC handle it
    currentView = null
  }

  currentWindowId = id
  const view = new BrowserView({
    webPreferences: {
      partition: viewPartition(id),
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
      // For embedding H5 pages safely
      preload: path.join(__dirname, 'view-preload.js'),
    },
  })
  currentView = view

  // layout: left sidebar width 280, right fills
  const sidebarWidth = 280
  const { width, height } = mainWindow.getBounds()
  mainWindow.setBrowserView(view)
  view.setBounds({ x: sidebarWidth, y: 0, width: Math.max(100, width - sidebarWidth), height: Math.max(100, height) })
  view.setAutoResize({ width: true, height: true })

  // Load target URL
  view.webContents.setUserAgent(`${view.webContents.getUserAgent()} SameIsolatedBrowser/1.0`)
  view.webContents.loadURL(info.url)
}

// IPC handlers
ipcMain.handle('windows:list', () => {
  return store.get('windows')
})

ipcMain.handle('windows:add', (_evt, payload) => {
  const id = randomUUID()
  const entry = {
    id,
    name: payload?.name || 'New Window',
    url: payload?.url || 'https://www.google.com',
  }
  const windows = store.get('windows')
  windows.push(entry)
  store.set('windows', windows)
  attachView(id)
  return entry
})

ipcMain.handle('windows:switch', (_evt, id) => {
  attachView(id)
  return true
})

ipcMain.handle('windows:update', (_evt, payload) => {
  const windows = store.get('windows')
  const idx = windows.findIndex(w => w.id === payload.id)
  if (idx === -1) return false
  const updated = { ...windows[idx] }
  if (payload.name !== undefined) updated.name = payload.name
  if (payload.url !== undefined) updated.url = payload.url
  windows[idx] = updated
  store.set('windows', windows)

  if (currentWindowId === payload.id && payload.url) {
    // reload current view to new URL
    currentView?.webContents.loadURL(payload.url)
  }

  return true
})

ipcMain.handle('windows:remove', async (_evt, id) => {
  const windows = store.get('windows')
  const idx = windows.findIndex(w => w.id === id)
  if (idx === -1) return false

  // Cleanup view and storage
  if (currentWindowId === id && currentView) {
    try { mainWindow?.removeBrowserView(currentView) } catch {}
    currentView = null
    currentWindowId = null
  }

  const part = viewPartition(id)
  const sess = session.fromPartition(part)
  try {
    await sess.clearStorageData({
      storages: ['appcache', 'cookies', 'localstorage', 'indexeddb', 'shadercache', 'serviceworkers', 'filesystem', 'websql'],
    })
    await sess.clearCache()
  } catch {}

  windows.splice(idx, 1)
  store.set('windows', windows)

  // Switch to first window if any
  const first = windows[0]
  if (first) {
    attachView(first.id)
  }

  return true
})

ipcMain.handle('windows:clear', async (_evt, id) => {
  const part = viewPartition(id)
  const sess = session.fromPartition(part)
  try {
    await sess.clearStorageData({
      storages: ['appcache', 'cookies', 'localstorage', 'indexeddb', 'shadercache', 'serviceworkers', 'filesystem', 'websql'],
    })
    await sess.clearCache()
  } catch {}
  return true
})

app.whenReady().then(() => {
  createMainWindow()

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createMainWindow()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit()
  }
})
