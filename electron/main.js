const { app, BrowserWindow, ipcMain, desktopCapturer, Menu, dialog } = require('electron');
const path = require('path');
const config = require('./config.json');

// 添加命令行参数以强制启用媒体设备访问（生产环境必需）
app.commandLine.appendSwitch('enable-media-stream');
app.commandLine.appendSwitch('enable-usermedia-screen-capturing');
app.commandLine.appendSwitch('allow-http-screen-capture');
app.commandLine.appendSwitch('disable-web-security');
app.commandLine.appendSwitch('ignore-certificate-errors');
app.commandLine.appendSwitch('allow-running-insecure-content');
app.commandLine.appendSwitch('disable-features', 'VizDisplayCompositor');
// 将特定的HTTP源视为安全源
app.commandLine.appendSwitch('unsafely-treat-insecure-origin-as-secure', 'http://10.2.112.180:8362');
app.commandLine.appendSwitch('enable-features', 'MediaDevices');

// 保持对窗口对象的全局引用
let mainWindow;

// 开发环境检测
const isDev = process.env.NODE_ENV === 'development';

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1200,
    height: 800,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      enableRemoteModule: false,
      preload: path.join(__dirname, 'preload.js'),
      webSecurity: false,
      allowRunningInsecureContent: true,
      experimentalFeatures: true,
      enableBlinkFeatures: 'MediaDevices,GetUserMedia',
      allowDisplayingInsecureContent: true,
      disablewebSecurity: true,
      // 生产环境媒体API配置
      additionalArguments: [
        '--enable-media-stream',
        '--enable-usermedia-screen-capturing',
        '--allow-http-screen-capture',
        '--disable-web-security',
        '--allow-running-insecure-content',
        '--ignore-certificate-errors'
      ]
    },
    icon: path.join(__dirname, 'assets/icon.png'),
    show: false,
    titleBarStyle: 'default'
  });

  // 根据环境加载不同的URL
  const startUrl = isDev 
    ? config.server.development.url 
    : config.server.production.url;
  
  mainWindow.loadURL(startUrl);

  // 窗口加载完成后显示
  mainWindow.once('ready-to-show', () => {
    mainWindow.show();
    
    // 开发环境下打开开发者工具
    if (isDev) {
      mainWindow.webContents.openDevTools();
    }
  });

  // 当窗口被关闭时
  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  // 处理外部链接
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    require('electron').shell.openExternal(url);
    return { action: 'deny' };
  });

  // 在createWindow函数中添加
  mainWindow.webContents.session.setPermissionRequestHandler((webContents, permission, callback) => {
    console.log('权限请求:', permission);
    
    // 自动允许所有媒体相关权限
    if (['media', 'camera', 'microphone', 'display-capture'].includes(permission)) {
      console.log('自动允许媒体权限:', permission);
      callback(true);
      return;
    }
    
    // 其他权限也允许
    callback(true);
  });
  
  // 设置权限检查处理器
  mainWindow.webContents.session.setPermissionCheckHandler((webContents, permission, requestingOrigin, details) => {
    console.log('权限检查:', permission, requestingOrigin);
    return true; // 允许所有权限
  });

  // DOM准备就绪时的处理 - 移动到这里
  mainWindow.webContents.once('dom-ready', () => {
    console.log('DOM已准备就绪');
    // 可以在这里添加其他初始化代码
  });
}

// 创建应用菜单
function createMenu() {
  const template = [
    {
      label: '应用',
      submenu: [
        {
          label: '关于 P2P Screen Share',
          click: () => {
            dialog.showMessageBox(mainWindow, {
              type: 'info',
              title: '关于',
              message: 'P2P Screen Share',
              detail: `版本: ${config.app.version}\n基于Electron的P2P视频通话和屏幕共享应用`
            });
          }
        },
        { type: 'separator' },
        {
          label: '退出',
          accelerator: 'CmdOrCtrl+Q',
          click: () => {
            app.quit();
          }
        }
      ]
    },
    {
      label: '编辑',
      submenu: [
        { label: '撤销', accelerator: 'CmdOrCtrl+Z', role: 'undo' },
        { label: '重做', accelerator: 'Shift+CmdOrCtrl+Z', role: 'redo' },
        { type: 'separator' },
        { label: '剪切', accelerator: 'CmdOrCtrl+X', role: 'cut' },
        { label: '复制', accelerator: 'CmdOrCtrl+C', role: 'copy' },
        { label: '粘贴', accelerator: 'CmdOrCtrl+V', role: 'paste' }
      ]
    },
    {
      label: '视图',
      submenu: [
        { label: '重新加载', accelerator: 'CmdOrCtrl+R', role: 'reload' },
        { label: '强制重新加载', accelerator: 'CmdOrCtrl+Shift+R', role: 'forceReload' },
        { label: '切换开发者工具', accelerator: 'F12', role: 'toggleDevTools' },
        { type: 'separator' },
        { label: '实际大小', accelerator: 'CmdOrCtrl+0', role: 'resetZoom' },
        { label: '放大', accelerator: 'CmdOrCtrl+Plus', role: 'zoomIn' },
        { label: '缩小', accelerator: 'CmdOrCtrl+-', role: 'zoomOut' },
        { type: 'separator' },
        { label: '切换全屏', accelerator: 'F11', role: 'togglefullscreen' }
      ]
    },
    {
      label: '窗口',
      submenu: [
        { label: '最小化', accelerator: 'CmdOrCtrl+M', role: 'minimize' },
        { label: '关闭', accelerator: 'CmdOrCtrl+W', role: 'close' }
      ]
    }
  ];

  const menu = Menu.buildFromTemplate(template);
  Menu.setApplicationMenu(menu);
}

// 当Electron完成初始化并准备创建浏览器窗口时调用此方法
app.whenReady().then(() => {
  createWindow();
  createMenu();

  app.on('activate', () => {
    // 在macOS上，当点击dock图标并且没有其他窗口打开时，
    // 通常在应用程序中重新创建一个窗口。
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

// 当所有窗口都被关闭时退出应用
app.on('window-all-closed', () => {
  // 在macOS上，应用程序和它们的菜单栏通常保持活动状态，
  // 直到用户使用Cmd + Q明确退出
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

// 处理屏幕捕获请求
ipcMain.handle('get-desktop-sources', async () => {
  try {
    // 获取屏幕和窗口源
    const sources = await desktopCapturer.getSources({
      types: ['screen', 'window'],
      thumbnailSize: { width: 150, height: 150 }
    });
    
    return sources.map(source => ({
      id: source.id,
      name: source.name,
      thumbnail: source.thumbnail.toDataURL()
    }));
  } catch (error) {
    console.error('获取桌面源失败:', error);
    throw error;
  }
});

// 处理权限请求
ipcMain.handle('check-media-permissions', async () => {
  try {
    // 检查屏幕录制权限（macOS）
    if (process.platform === 'darwin') {
      const { systemPreferences } = require('electron');
      const screenAccess = systemPreferences.getMediaAccessStatus('screen');
      
      if (screenAccess !== 'granted') {
        // 请求权限
        await systemPreferences.askForMediaAccess('screen');
      }
      
      return {
        screen: systemPreferences.getMediaAccessStatus('screen'),
        camera: systemPreferences.getMediaAccessStatus('camera'),
        microphone: systemPreferences.getMediaAccessStatus('microphone')
      };
    }
    
    return { screen: 'granted', camera: 'granted', microphone: 'granted' };
  } catch (error) {
    console.error('检查媒体权限失败:', error);
    return { screen: 'denied', camera: 'denied', microphone: 'denied' };
  }
});

// 处理应用信息请求
ipcMain.handle('get-app-info', () => {
  return {
    name: config.app.name,
    version: config.app.version,
    platform: process.platform,
    electronVersion: process.versions.electron
  };
});

// 错误处理
process.on('uncaughtException', (error) => {
  console.error('未捕获的异常:', error);
});

process.on('unhandledRejection', (reason, promise) => {
  console.error('未处理的Promise拒绝:', reason);
});