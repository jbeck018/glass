/**
 * Comprehensive Electron Mock for Jest Tests
 */

const mockApp = {
  getPath: jest.fn((name) => {
    const paths = {
      'userData': '/tmp/test-userdata',
      'appData': '/tmp/test-appdata',
      'temp': '/tmp',
      'home': '/tmp/test-home'
    };
    return paths[name] || '/tmp/test';
  }),
  quit: jest.fn(),
  isReady: jest.fn(() => true),
  whenReady: jest.fn(() => Promise.resolve()),
  isPackaged: false,
  getVersion: jest.fn(() => '0.2.4'),
  getName: jest.fn(() => 'MindStream Glass'),
  setName: jest.fn(),
  on: jest.fn(),
  once: jest.fn(),
  off: jest.fn(),
  emit: jest.fn()
};

const mockBrowserWindow = {
  getAllWindows: jest.fn(() => []),
  getFocusedWindow: jest.fn(() => null),
  constructor: jest.fn().mockImplementation(() => ({
    loadFile: jest.fn(() => Promise.resolve()),
    loadURL: jest.fn(() => Promise.resolve()),
    show: jest.fn(),
    hide: jest.fn(),
    close: jest.fn(),
    isDestroyed: jest.fn(() => false),
    webContents: {
      send: jest.fn(),
      on: jest.fn(),
      once: jest.fn(),
      openDevTools: jest.fn(),
      closeDevTools: jest.fn()
    },
    on: jest.fn(),
    once: jest.fn(),
    removeAllListeners: jest.fn()
  }))
};

const mockIpcMain = {
  handle: jest.fn(),
  on: jest.fn(),
  once: jest.fn(),
  removeAllListeners: jest.fn(),
  removeHandler: jest.fn()
};

const mockIpcRenderer = {
  invoke: jest.fn(() => Promise.resolve()),
  send: jest.fn(),
  on: jest.fn(),
  once: jest.fn(),
  removeAllListeners: jest.fn()
};

const mockDialog = {
  showMessageBox: jest.fn(() => Promise.resolve({ response: 0 })),
  showOpenDialog: jest.fn(() => Promise.resolve({ canceled: false, filePaths: [] })),
  showSaveDialog: jest.fn(() => Promise.resolve({ canceled: false, filePath: '/tmp/test.txt' }))
};

const mockMenu = {
  setApplicationMenu: jest.fn(),
  buildFromTemplate: jest.fn(() => ({}))
};

const mockNativeTheme = {
  shouldUseDarkColors: false,
  themeSource: 'system',
  on: jest.fn()
};

const mockShell = {
  openExternal: jest.fn(() => Promise.resolve()),
  openPath: jest.fn(() => Promise.resolve()),
  showItemInFolder: jest.fn()
};

module.exports = {
  app: mockApp,
  BrowserWindow: mockBrowserWindow.constructor,
  ipcMain: mockIpcMain,
  ipcRenderer: mockIpcRenderer,
  dialog: mockDialog,
  Menu: mockMenu,
  nativeTheme: mockNativeTheme,
  shell: mockShell
};