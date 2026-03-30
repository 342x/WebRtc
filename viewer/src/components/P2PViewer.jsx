import React, { useEffect, useRef } from 'react';
import { observer } from 'mobx-react-lite';
import p2pStore from '../stores/P2PStore';
import UserNameModal from './UserNameModal';
import InviteModal from './InviteModal';
import styles from  './P2PViewer.less';
import SideBar from './sidebar/Sidebar';

/**
 * P2P通信主组件
 * 提供视频通话、屏幕共享、多摄像头等功能
 */
const P2PViewer = observer(() => {
  const localVideoRef = useRef(null);
  const screenVideoRef = useRef(null);
  const remoteVideosRef = useRef(new Map());
  const cameraVideosRef = useRef(new Map());
  
  useEffect(() => {
    // 组件卸载时清理资源
    return () => {
      p2pStore.disconnect();
    };
  }, []);
  
  // 监听本地流变化
  useEffect(() => {
    if (localVideoRef.current && p2pStore.localStream) {
      localVideoRef.current.srcObject = p2pStore.localStream;
    } else if (localVideoRef.current) {
      localVideoRef.current.srcObject = null;
    }
  }, [p2pStore.localStream]);
  
  // 监听屏幕共享流变化
  useEffect(() => {
    if (screenVideoRef.current && p2pStore.screenStream) {
      screenVideoRef.current.srcObject = p2pStore.screenStream;
    }
  }, [p2pStore.screenStream]);
  
  // 监听摄像头流变化
  useEffect(() => {
    p2pStore.activeCameras.forEach((stream, deviceId) => {
      const videoElement = cameraVideosRef.current.get(deviceId);
      if (videoElement) {
        videoElement.srcObject = stream;
      }
    });
  }, [p2pStore.activeCameras]);
  
  // 监听全屏状态变化
  useEffect(() => {
    const handleFullscreenChange = () => {
      if (!document.fullscreenElement && p2pStore.isFullscreen) {
        p2pStore.exitFullscreen();
      }
    };
    
    document.addEventListener('fullscreenchange', handleFullscreenChange);
    return () => {
      document.removeEventListener('fullscreenchange', handleFullscreenChange);
    };
  }, []);
  
  /**
   * 处理用户名称设置
   */
  const handleUserNameSubmit = (name) => {
    p2pStore.setUserName(name);
  };

  /**
   * 处理连接服务器
   */
  const handleConnect = () => {
    if (!p2pStore.currentUserId.trim()) {
      alert('请输入用户ID');
      return;
    }
    p2pStore.connectToServer();
  };

  /**
   * 发送屏幕共享邀请
   */
  const handleSendInvite = (targetUserId) => {
    p2pStore.sendScreenShareInvite(targetUserId);
  };

  /**
   * 处理邀请响应
   */
  const handleInviteAccept = (fromUserId) => {
    p2pStore.respondToInvite(fromUserId, true);
  };

  const handleInviteReject = (fromUserId) => {
    p2pStore.respondToInvite(fromUserId, false);
  };

  /**
   * 处理加入房间
   */
  const handleJoinRoom = () => {
    p2pStore.joinRoom(p2pStore.currentRoomId);
  };
  
  // 全屏按钮组件
  const FullscreenButton = ({ type, streamKey, stream, label }) => (
    <button 
      className="fullscreen-btn"
      onClick={() => p2pStore.enterFullscreen(type, streamKey, stream, label)}
      title="全屏显示"
    >
      ⛶11============
    </button>
  );
  
  /**
   * 渲染远程视频
   */
  const renderRemoteVideos = () => {
    console.log('渲染远程视频，流数量:', p2pStore.remoteStreams.size);
    
    return Array.from(p2pStore.remoteStreams.entries()).map(([streamKey, stream]) => {
      // 解析流类型
      let label = '远程流';
      if (streamKey.includes('_local')) {
        label = '远程用户: ' + streamKey.split('_local')[0];
      } else if (streamKey.includes('_screen')) {
        label = '屏幕共享: ' + streamKey.split('_screen')[0];
      } else if (streamKey.includes('_camera_')) {
        const parts = streamKey.split('_camera_');
        label = '摄像头: ' + parts[0] + ' (' + parts[1].substr(0, 8) + ')';
      }
      
      console.log('渲染流:', streamKey, label);
      
      return (
        <div key={streamKey} className={styles['video-container']}>
          <video
            ref={(el) => {
              if (el) {
                console.log('设置视频元素:', streamKey);
                remoteVideosRef.current.set(streamKey, el);
                el.srcObject = stream;
                el.play().catch(e => console.log('视频播放失败:', e));
              }
            }}
            autoPlay
            playsInline
            className={styles['remote-video'] + (streamKey.includes('_screen') ? ' screen-share' : '')}
          />
          <div className={styles['video-label']}>{label}</div>
          <FullscreenButton 
            type="remote" 
            streamKey={streamKey} 
            stream={stream} 
            label={label} 
          />
        </div>
      );
    });
  };
  
  /**
   * 渲染摄像头视频
   */
  const renderCameraVideos = () => {
    return Array.from(p2pStore.activeCameras.entries()).map(([deviceId, stream]) => {
      const device = p2pStore.cameraDevices.find(d => d.deviceId === deviceId);
      const deviceLabel = device?.label || `摄像头 ${deviceId.substr(0, 8)}`;
      
      return (
        <div key={deviceId} className={styles['video-container']}>
          <video
            ref={(el) => {
              if (el) {
                cameraVideosRef.current.set(deviceId, el);
                el.srcObject = stream;
              }
            }}
            autoPlay
            muted
            className={styles['camera-video']}
          />
          <div className={styles['video-label']}>{deviceLabel}</div>
          <FullscreenButton 
            type="camera" 
            streamKey={deviceId} 
            stream={stream} 
            label={deviceLabel} 
          />
          <button 
            className={styles['remove-camera-btn']}
            onClick={() => p2pStore.removeCamera(deviceId)}
          >
            ✕
          </button>
        </div>
      );
    });
  };
  
  // 全屏视频组件
  const FullscreenVideo = () => {
    const fullscreenVideoRef = useRef(null);
    
    useEffect(() => {
      if (fullscreenVideoRef.current && p2pStore.fullscreenVideo) {
        fullscreenVideoRef.current.srcObject = p2pStore.fullscreenVideo.stream;
      }
    }, [p2pStore.fullscreenVideo]);
    
    if (!p2pStore.isFullscreen || !p2pStore.fullscreenVideo) {
      return null;
    }
    
    return (
      <div className={styles['fullscreen-overlay']}>
        <div className={styles['fullscreen-video-container']}>
          <video
            ref={fullscreenVideoRef}
            autoPlay
            playsInline
            className={styles['fullscreen-video']}
          />
          <div className={styles['fullscreen-controls']}>
            <div className={styles['fullscreen-label']}>{p2pStore.fullscreenVideo.label}</div>
            <button 
              className={styles['exit-fullscreen-btn']}
              onClick={p2pStore.exitFullscreen}
              title="退出全屏"
            >
              ✕
            </button>
          </div>
        </div>
      </div>
    );
  };
  
  // 如果用户名称未设置，显示设置弹窗
  if (!p2pStore.isUserNameSet) {
    return <UserNameModal onSubmit={handleUserNameSubmit} />;
  }

  return (
    <div className={styles['p2p-viewer']}>
      {/* 全屏视频覆盖层 */}
      <FullscreenVideo />
      
      {/* 邀请确认弹窗 */}
      {p2pStore.showInviteModal && (
        <InviteModal
          invite={p2pStore.currentInvite}
          onAccept={handleInviteAccept}
          onReject={handleInviteReject}
        />
      )}

      {/* 头部 */}
      <div className={styles['header']}>
        <div className={styles['user-info']}>
          欢迎，{p2pStore.userName}
        </div>
      </div>
      
      <div className={styles['main-content']}>
        <SideBar/>
        {/* 侧边栏控制面板 */}
        <div className={styles['sidebar']}>
          {/* 连接状态 */}
          <div className={styles['status'] + (p2pStore.isConnected ? ' connected' : '')}>
            {p2pStore.isConnected ? '🟢' : '🔴'} {p2pStore.connectionStatus}
          </div>
          
          {/* 错误信息 */}
          {p2pStore.error && (
            <div className={styles['error-message']}>
              ❌ {p2pStore.error}
              <button onClick={() => p2pStore.clearError()}>✕</button>
            </div>
          )}
          
          {/* 用户设置 */}
          <div className={styles['control-group']}>
            <h3>👤 用户设置</h3>
            <input
              type="text"
              value={p2pStore.currentUserId}
              onChange={(e) => p2pStore.setUserId(e.target.value)}
              placeholder="输入用户ID"
              disabled={p2pStore.isConnected}
            />
            <input
              type="text"
              value={p2pStore.currentRoomId}
              onChange={(e) => p2pStore.currentRoomId = e.target.value}
              placeholder="输入房间ID"
              disabled={p2pStore.isConnected && p2pStore.currentRoomId}
            />
            <button 
              onClick={handleConnect}
              disabled={p2pStore.isConnected}
            >
              连接服务器
            </button>
            <button 
              onClick={handleJoinRoom}
              disabled={!p2pStore.isConnected || !p2pStore.currentRoomId}
            >
              加入房间
            </button>
          </div>
          
          {/* 媒体控制 */}
          <div className={styles['control-group']}>
            <h3>🎬 媒体控制</h3>
            <button 
              onClick={() => p2pStore.toggleAudio()}
              disabled={!p2pStore.isConnected}
              className={styles['media-btn'] + (p2pStore.mediaStatus.audio ? styles['active'] : '')}
            >
              {p2pStore.mediaStatus.audio ? '🔇 关闭音频' : '🎤 开启音频'}
            </button>
            <button 
              onClick={() => p2pStore.toggleVideo()}
              disabled={!p2pStore.isConnected}
              className={p2pStore.mediaStatus.video ? styles['active'] : ''}
            >
              {p2pStore.mediaStatus.video ? '📹 关闭视频' : '📹 开启视频'}
            </button>
            <button 
              onClick={() => p2pStore.toggleScreenShare()}
              disabled={!p2pStore.isConnected}
              className={p2pStore.mediaStatus.screen ? styles['active'] : ''}
            >
              {p2pStore.mediaStatus.screen ? '🛑 停止共享' : '🖥️ 共享屏幕'}
            </button>
          </div>
          
          {/* 摄像头设备 */}
          <div className={styles['control-group']}>
            <h3>📷 摄像头设备</h3>
            <select 
              onChange={(e) => p2pStore.addCamera(e.target.value)}
              disabled={!p2pStore.isConnected}
              value=""
            >
              <option value="">选择摄像头</option>
              {p2pStore.cameraDevices.map(device => (
                <option 
                  key={device.deviceId} 
                  value={device.deviceId}
                  disabled={p2pStore.activeCameras.has(device.deviceId)}
                >
                  {device.label || `摄像头 ${device.deviceId.substr(0, 8)}`}
                </option>
              ))}
            </select>
            
            <div className={styles['camera-list']}>
              {Array.from(p2pStore.activeCameras.keys()).map(deviceId => {
                const device = p2pStore.cameraDevices.find(d => d.deviceId === deviceId);
                const deviceLabel = device?.label || `摄像头 ${deviceId.substr(0, 8)}`;
                
                return (
                  <div key={deviceId} className={styles['camera-item']}>
                    <span>{deviceLabel}</span>
                    <button 
                      onClick={() => p2pStore.removeCamera(deviceId)}
                      className={styles['danger']}
                    >
                      移除
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
          
          {/* 在线用户 */}
          <div className={styles['control-group']}>
            <h3>👥 在线用户 ({p2pStore.onlineUsers.length})</h3>
            <div className={styles['users-list']}>
              {p2pStore.onlineUsers.map(user => {
                console.log("🚀 ~ user:", user)
                if (user.userId === p2pStore.currentUserId) return null;
                
                const mediaStatus = [];
                if (user.mediaTypes?.audio) mediaStatus.push('🎤');
                if (user.mediaTypes?.video) mediaStatus.push('📹');
                if (user.mediaTypes?.screen) mediaStatus.push('🖥️');
                if (user.mediaTypes?.cameras?.length > 0) {
                  mediaStatus.push(`📷(${user.mediaTypes.cameras.length})`);
                }
                
                return (
                  <div key={user.userId} className={styles['user-item']}>
                    <div className={styles['user-info']}>
                      <div><strong>{user.userName || user.userId}</strong></div>
                      <div>房间: {user.roomId || '无'}</div>
                      <div>{mediaStatus.join(' ') || '无媒体'}</div>
                    </div>
                    <button 
                      className={styles['invite-btn']}
                      onClick={() => handleSendInvite(user.userId)}
                      disabled={!p2pStore.isConnected}
                    >
                      邀请
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
        
        {/* 视频区域 */}
        <div className={styles['video-area']}>
          {/* 本地视频 */}
          <div className={styles['video-container']}>
            <video
              ref={localVideoRef}
              autoPlay
              muted
              className={styles['local-video']}
            />
            <div className={styles['video-label']}>本地视频</div>
            {p2pStore.localStream && (
              <FullscreenButton 
                type="local" 
                streamKey="local" 
                stream={p2pStore.localStream} 
                label="本地视频" 
              />
            )}
          </div>
          
          {/* 屏幕共享视频 */}
          {p2pStore.screenStream && (
            <div className={styles['video-container']}>
              <video
                ref={screenVideoRef}
                autoPlay
                muted
                className={styles['screen-video']}
              />
              <div className={styles['video-label']}>屏幕共享</div>
              <FullscreenButton 
                type="screen" 
                streamKey="screen" 
                stream={p2pStore.screenStream} 
                label="屏幕共享" 
              />
            </div>
          )}
          
          {/* 摄像头视频 */}
          {renderCameraVideos()}
          
          {/* 远程视频 */}
          {renderRemoteVideos()}
        </div>
      </div>
    </div>
  );
});

export default P2PViewer;