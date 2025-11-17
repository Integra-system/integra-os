const { app, BrowserWindow, dialog, Menu, Tray, shell } = require('electron')
const { spawn } = require('child_process')
const path = require('path')
const fs = require('fs')

let mainWindow
let nextServer
let tray

const PORT = 3443

function loadConfig() {
  const configPath = path.join(app.getPath('userData'), 'config.json')
  
  try {
    if (fs.existsSync(configPath)) {
      const data = fs.readFileSync(configPath, 'utf8')
      return JSON.parse(data)
    }
  } catch (error) {
    console.error('Error loading config:', error)
  }
  
  return {
    device: {
      name: 'Kiosk-1',
      location: 'Not configured'
    },
    license: {
      key: 'TRIAL'
    },
    kioskMode: true
  }
}

function createDataDirectories() {
  const userDataPath = app.getPath('userData')
  const dirs = ['data', 'backups', 'uploads']
  
  for (const dir of dirs) {
    const dirPath = path.join(userDataPath, dir)
    if (!fs.existsSync(dirPath)) {
      fs.mkdirSync(dirPath, { recursive: true })
      console.log('Created: ' + dirPath)
    }
  }
}


function startNextServer() {
  return new Promise((resolve) => {
    console.log('Starting IntegraOS server...')

    let serverPath
    if (app.isPackaged) {
      const possiblePaths = [
        path.join(process.resourcesPath, 'app', 'server.js'),
        path.join(process.resourcesPath, 'server.js'),
        path.join(__dirname, 'server.js'),
        path.join(app.getAppPath(), 'server.js')
      ]
      
      for (const p of possiblePaths) {
        console.log('Checking: ' + p)
        if (fs.existsSync(p)) {
          serverPath = p
          console.log('Found server at: ' + serverPath)
          break
        }
      }
      
      if (!serverPath) {
        console.error('ERROR: Could not find server.js')
        resolve()
        return
      }
    } else {
      serverPath = path.join(__dirname, 'server.js')
    }

    nextServer = spawn('node', [serverPath], {
      env: {
        ...process.env,
        NODE_ENV: 'production',
        PORT: PORT.toString(),
        USER_DATA_PATH: app.getPath('userData')
      },
      stdio: 'pipe'
    })

    let serverReady = false

    nextServer.stdout.on('data', (data) => {
      const output = data.toString()
      console.log('[Server] ' + output)
      
      if ((output.includes('ready') || output.includes('started')) && !serverReady) {
        serverReady = true
        console.log('Server ready')
        resolve()
      }
    })

    nextServer.stderr.on('data', (data) => {
      console.error('[Server Error] ' + data)
    })

    setTimeout(() => {
      if (!serverReady) {
        console.log('Server timeout - proceeding')
        resolve()
      }
    }, 15000)
  })
}

function createWindow(config) {
  console.log('Creating window...')
  console.log('Device: ' + config.device.name)
  console.log('Location: ' + config.device.location)
  console.log('Kiosk Mode: ' + config.kioskMode)

  mainWindow = new BrowserWindow({
    title: 'IntegraOS - ' + config.device.name,
    width: 1920,
    height: 1080,
    fullscreen: true,
    kiosk: config.kioskMode,
    frame: !config.kioskMode,
    autoHideMenuBar: true,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
       webSecurity: false, //
      preload: path.join(__dirname, 'preload.js')
    },
    icon: path.join(__dirname, 'public', 'favicon.ico')
  })

  mainWindow.loadURL('http://localhost:' + PORT)
  mainWindow.setMenu(null)
  // Grant geolocation permission for weather widget
mainWindow.webContents.session.setPermissionRequestHandler((webContents, permission, callback) => {
  if (permission === 'geolocation') {
    callback(true) // Allow geolocation
  } else {
    callback(false)
  }
})

  // Handle external links - open in default browser
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('http://localhost:' + PORT) || url.startsWith('http://127.0.0.1:' + PORT)) {
      return { action: 'allow' }
    }
    shell.openExternal(url)
    return { action: 'deny' }
  })

  // Also handle navigation to external sites
  mainWindow.webContents.on('will-navigate', (event, url) => {
    if (!url.startsWith('http://localhost:' + PORT) && !url.startsWith('http://127.0.0.1:' + PORT)) {
      event.preventDefault()
      shell.openExternal(url)
    }
  })

  if (app.isPackaged) {
    mainWindow.webContents.on('devtools-opened', () => {
      mainWindow.webContents.closeDevTools()
    })
  }

  mainWindow.on('close', (event) => {
    if (config.kioskMode) {
      const response = dialog.showMessageBoxSync({
        type: 'warning',
        buttons: ['Cancel', 'Exit'],
        title: 'Exit IntegraOS',
        message: 'Are you sure you want to exit?',
        defaultId: 0
      })
      
      if (response === 0) {
        event.preventDefault()
      }
    }
  })

  console.log('Window created')
}

function createTray() {
  const iconPath = path.join(__dirname, 'public', 'favicon.ico')
  
  if (fs.existsSync(iconPath)) {
    tray = new Tray(iconPath)
    
    const contextMenu = Menu.buildFromTemplate([
      { label: 'IntegraOS', enabled: false },
      { type: 'separator' },
      {
        label: 'Restart',
        click: () => {
          app.relaunch()
          app.exit()
        }
      },
      {
        label: 'Exit',
        click: () => app.quit()
      }
    ])
    
    tray.setToolTip('IntegraOS')
    tray.setContextMenu(contextMenu)
  }
}

app.whenReady().then(async () => {
  console.log('IntegraOS Starting...')
  console.log('Version: ' + app.getVersion())
  console.log('User Data: ' + app.getPath('userData'))

  try {
    createDataDirectories()
    const config = loadConfig()
    createTray()
    await startNextServer()
    await new Promise(resolve => setTimeout(resolve, 2000))
    createWindow(config)
    console.log('IntegraOS started successfully!')
  } catch (error) {
    console.error('Startup failed:', error)
    dialog.showErrorBox(
      'Startup Error',
      'IntegraOS failed to start:\n\n' + error.message
    )
    app.quit()
  }
})

app.on('window-all-closed', () => {
  if (nextServer) {
    console.log('Stopping server...')
    nextServer.kill()
  }
  app.quit()
})

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) {
    const config = loadConfig()
    createWindow(config)
  }
})
