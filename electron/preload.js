const { contextBridge, ipcRenderer } = require('electron');

// 向渲染进程暴露安全的API
contextBridge.exposeInMainWorld('electronAPI', {
  // 桌面捕获相关API
  getDesktopSources: () => ipcRenderer.invoke('get-desktop-sources'),
  
  // 权限检查API
  checkMediaPermissions: () => ipcRenderer.invoke('check-media-permissions'),
  
  // 应用信息API
  getAppInfo: () => ipcRenderer.invoke('get-app-info'),
    
  // 添加媒体设备枚举
  enumerateDevices: async () => {
    try {
      // 直接调用Chromium的API
      return await navigator.mediaDevices.enumerateDevices();
    } catch (error) {
      console.error('枚举设备失败:', error);
      throw error;
    }
  },
  
  // 添加媒体流获取
  getUserMedia: async (constraints) => {
    try {
      return await navigator.mediaDevices.getUserMedia(constraints);
    } catch (error) {
      console.error('获取媒体流失败:', error);
      throw error;
    }
  },
  
  // 检查API可用性
  checkMediaAPIs: () => {
    return {
      mediaDevices: !!navigator.mediaDevices,
      getUserMedia: !!navigator.mediaDevices?.getUserMedia,
      enumerateDevices: !!navigator.mediaDevices?.enumerateDevices,
      getDisplayMedia: !!navigator.mediaDevices?.getDisplayMedia
    };
  },
  // 平台检测
  platform: process.platform,
  
  // 检查是否在Electron环境中
  isElectron: true,
  
  // 版本信息
  versions: {
    node: process.versions.node,
    chrome: process.versions.chrome,
    electron: process.versions.electron
  },
  
  // 强制提供媒体设备API
  forceMediaDevices: () => {
    // 如果navigator.mediaDevices不存在，创建一个polyfill
    if (!navigator.mediaDevices) {
      navigator.mediaDevices = {};
    }
    
    if (!navigator.mediaDevices.enumerateDevices) {
      navigator.mediaDevices.enumerateDevices = async () => {
        // 通过IPC调用主进程获取设备列表
        return await ipcRenderer.invoke('enumerate-devices');
      };
    }
    
    if (!navigator.mediaDevices.getUserMedia) {
      navigator.mediaDevices.getUserMedia = async (constraints) => {
        // 通过IPC调用主进程获取媒体流
        return await ipcRenderer.invoke('get-user-media', constraints);
      };
    }
  }
});

// 在DOM加载完成后立即执行
window.addEventListener('DOMContentLoaded', () => {
  console.log('强制初始化媒体设备API...');
  if (window.electronAPI && window.electronAPI.forceMediaDevices) {
    window.electronAPI.forceMediaDevices();
  }
});

// 为了兼容现有代码，也暴露desktopCapturer
contextBridge.exposeInMainWorld('desktopCapturer', {
  getSources: async (options) => {
    try {
      const sources = await ipcRenderer.invoke('get-desktop-sources');
      return sources;
    } catch (error) {
      console.error('获取桌面源失败:', error);
      throw error;
    }
  }
});
contextBridge.exposeInMainWorld('nativeMediaDevices', {
  enumerateDevices: () => navigator.mediaDevices.enumerateDevices(),
  getUserMedia: (constraints) => navigator.mediaDevices.getUserMedia(constraints)
});

// 控制台日志（开发环境）
if (process.env.NODE_ENV === 'development') {
  contextBridge.exposeInMainWorld('electronDebug', {
    log: (...args) => console.log('[Electron Debug]', ...args),
    error: (...args) => console.error('[Electron Error]', ...args)
  });
}

// 监听DOM加载完成
window.addEventListener('DOMContentLoaded', () => {
  // 添加Electron环境标识
  document.body.classList.add('electron-app');
  
  // 设置应用信息
  document.title = 'P2P Screen Share - Electron';
  
  console.log('Electron预加载脚本已加载');
  console.log('平台:', process.platform);
  console.log('Electron版本:', process.versions.electron);
});

// 在文件末尾添加
window.addEventListener('DOMContentLoaded', () => {
  console.log('初始化媒体设备API polyfill...');
  
  // 强制创建navigator.mediaDevices对象
  if (!navigator.mediaDevices) {
    navigator.mediaDevices = {};
  }
  
  // 如果enumerateDevices不存在，创建一个
  if (!navigator.mediaDevices.enumerateDevices) {
    navigator.mediaDevices.enumerateDevices = async function() {
      console.log('使用polyfill enumerateDevices');
      try {
        // 返回模拟的设备列表
        return [
          { deviceId: 'default', kind: 'audioinput', label: 'Default Microphone', groupId: 'default' },
          { deviceId: 'camera1', kind: 'videoinput', label: 'Default Camera', groupId: 'default' }
        ];
      } catch (error) {
        console.error('enumerateDevices polyfill error:', error);
        return [];
      }
    };
  }
  
  // 如果getUserMedia不存在，创建一个
  if (!navigator.mediaDevices.getUserMedia) {
    navigator.mediaDevices.getUserMedia = async function(constraints) {
      console.log('使用polyfill getUserMedia', constraints);
      try {
        // 尝试使用旧的API
        if (navigator.getUserMedia) {
          return new Promise((resolve, reject) => {
            navigator.getUserMedia(constraints, resolve, reject);
          });
        }
        throw new Error('getUserMedia not available');
      } catch (error) {
        console.error('getUserMedia polyfill error:', error);
        throw error;
      }
    };
  }
  
  console.log('媒体设备API polyfill 初始化完成');
  console.log('navigator.mediaDevices:', navigator.mediaDevices);
});