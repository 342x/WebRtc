import { makeAutoObservable, runInAction } from "mobx";
import { io } from "socket.io-client";
import Peer from "peerjs";

/**
 * P2P通信状态管理Store
 * 管理WebRTC连接、Socket.IO通信、媒体流等状态
 */
class P2PStore {
  // 连接状态
  isConnected = false;
  connectionStatus = "未连接";

  // 用户信息
  currentUserId = "";
  currentRoomId = "";
  peerId = "";

  // 用户名称
  userName = "";
  isUserNameSet = false;

  // 邀请相关
  pendingInvites = [];
  showInviteModal = false;
  currentInvite = null;

  // 在线用户列表
  onlineUsers = [];
  roomUsers = [];

  // 媒体状态
  mediaStatus = {
    audio: false,
    video: false,
    screen: false,
    cameras: [],
  };

  // 媒体流
  localStream = null;
  screenStream = null;
  activeCameras = new Map(); // deviceId -> stream
  remoteStreams = new Map(); // streamKey -> stream

  // 设备列表
  cameraDevices = [];
  audioDevices = [];

  // 连接对象
  socket = null;
  peer = null;
  connections = new Map(); // connectionKey -> connection

  // 错误信息
  error = null;

  // 全屏相关状态
  fullscreenVideo = null; // 当前全屏的视频信息 {type, key, stream, label}
  isFullscreen = false;

  constructor() {
    makeAutoObservable(this);
    this.loadUserName();
    this.generateUserId();
  }

  /**
   * 生成随机用户ID
   */
  generateUserId() {
    this.currentUserId = "user_" + Math.random().toString(36).substr(2, 9);
  }

  /**
   * 加载本地存储的用户名称
   */
  loadUserName() {
    const savedUserName = localStorage.getItem("p2p_user_name");
    if (savedUserName) {
      runInAction(() => {
        this.userName = savedUserName;
        this.isUserNameSet = true;
      });
    }
  }

  /**
   * 设置用户名称
   */
  setUserName(name) {
    runInAction(() => {
      this.userName = name.trim();
      this.isUserNameSet = true;
    });
    localStorage.setItem("p2p_user_name", this.userName);

    // 如果已连接到服务器，立即发送用户名更新
    if (this.socket && this.isConnected) {
      this.socket.emit("update-user-name", {
        userId: this.currentUserId,
        userName: this.userName,
      });
    }
  }

  /**
   * 发送屏幕共享邀请
   */
  sendScreenShareInvite(targetUserId) {
    if (this.socket && this.isConnected) {
      this.socket.emit("send-screen-share-invite", {
        fromUserId: this.currentUserId,
        toUserId: targetUserId,
        fromUserName: this.userName,
      });
    }
  }

  /**
   * 响应屏幕共享邀请
   */
  respondToInvite(fromUserId, accepted) {
    if (this.socket && this.isConnected) {
      this.socket.emit("respond-screen-share-invite", {
        fromUserId,
        toUserId: this.currentUserId,
        accepted,
      });
    }

    runInAction(() => {
      this.showInviteModal = false;
      this.currentInvite = null;
    });
  }

  /**
   * 显示邀请弹窗
   */
  showInviteDialog(invite) {
    runInAction(() => {
      this.currentInvite = invite;
      this.showInviteModal = true;
    });
  }
  // 添加获取ICE服务器配置的方法
  async getIceServersConfig() {
    try {
      // 直接使用相对路径，webpack会自动代理到远程服务器
      const response = await fetch("/api/ice-servers");
      const config = await response.json();

      console.log("获取到ICE服务器配置:", config);
      return {
        ...config,
        iceTransportPolicy: "all",
        iceCandidatePoolSize: 10,
      };
    } catch (error) {
      console.error("获取ICE服务器配置失败，使用默认配置:", error);
      // 备用配置也使用远程服务器
      return {
        iceServers: [
          { urls: "stun:stun.l.google.com:19302" },
          { urls: "stun:10.2.112.180:3478" },
          {
            urls: "turn:10.2.112.180:3478",
            username: "p2p-user",
            credential: "p2p-password-123",
          },
        ],
        iceTransportPolicy: "all",
        iceCandidatePoolSize: 10,
      };
    }
  }
  /**
   * 连接到服务器
   */
  async connectToServer() {
    try {
      runInAction(() => {
        this.connectionStatus = "连接中...";
        this.error = null;
      });

      // 直接使用当前域名，webpack会代理到远程服务器
      const serverUrl = window.location.origin; // http://localhost:8361

      this.socket = io(serverUrl, {
        timeout: 10000,
        path: "/socket.io/",
        transports: ["websocket", "polling"],
        secure: false,
        rejectUnauthorized: false,
      });

      // 等待Socket.IO连接建立
      await new Promise((resolve, reject) => {
        const timeout = setTimeout(() => {
          reject(new Error("Socket.IO连接超时"));
        }, 10000);

        this.socket.on("connect", () => {
          clearTimeout(timeout);
          console.log("Socket.IO连接成功");
          runInAction(() => {
            this.isConnected = true;
            this.connectionStatus = "已连接";
          });
          resolve();
        });

        this.socket.on("connect_error", (error) => {
          clearTimeout(timeout);
          reject(error);
        });
      });

      const iceConfig = await this.getIceServersConfig();

      // 简化PeerJS配置
      const peerIdWithTimestamp = this.currentUserId + "_" + Date.now();

      this.peer = new Peer(peerIdWithTimestamp, {
        host: window.location.hostname, // localhost
        port: window.location.port || 8361, // 8361
        path: "/peerjs/",
        secure: false,
        debug: 2,
        config: iceConfig,
      });

      // 等待PeerJS连接建立后再设置事件监听
      await new Promise((resolve, reject) => {
        const timeout = setTimeout(() => {
          reject(new Error("PeerJS连接超时"));
        }, 10000);

        this.peer.on("open", (peerId) => {
          clearTimeout(timeout);
          runInAction(() => {
            this.peerId = peerId; // 修复：设置peerId
          });
          console.log("PeerJS连接成功，ID:", peerId);
          resolve();
        });

        this.peer.on("error", (error) => {
          clearTimeout(timeout);
          reject(error);
        });
      });

      // 现在安全地设置事件监听
      this.setupPeerEvents();
      this.setupSocketEvents();

      // 修复：向服务器注册用户
      this.socket.emit("user-join", {
        userId: this.currentUserId,
        peerId: this.peerId,
        userName: this.userName || this.currentUserId, // 添加用户名
      });
      console.log("用户注册到服务器:", this.currentUserId, this.peerId);

      // 获取媒体设备列表
      await this.loadMediaDevices();
    } catch (error) {
      runInAction(() => {
        this.error = "连接失败: " + error.message;
        this.isConnected = false;
        this.connectionStatus = "连接失败";
        console.error("连接失败:", error);
      });
    }
  }

  /**
   * 获取媒体设备列表
   */
  async loadMediaDevices() {
    try {
      console.log("开始获取媒体设备列表...");

      // 检查是否在Electron环境
      if (window.electronAPI && window.electronAPI.isElectron) {
        console.log("Electron环境检测到");

        // 直接使用navigator.mediaDevices（在Electron中总是可用的）
        try {
          const devices = await navigator.mediaDevices.enumerateDevices();
          console.log("通过navigator.mediaDevices获取设备:", devices);

          runInAction(() => {
            this.cameraDevices = devices.filter(
              (device) => device.kind === "videoinput"
            );
            this.audioDevices = devices.filter(
              (device) => device.kind === "audioinput"
            );
          });

          console.log("设备列表加载成功:", {
            cameras: this.cameraDevices.length,
            audio: this.audioDevices.length,
          });
          return;
        } catch (electronError) {
          console.error("Electron环境获取设备失败:", electronError);
          // 继续尝试其他方法
        }
      }

      // 标准浏览器逻辑（需要HTTPS）
      if (!navigator.mediaDevices || !navigator.mediaDevices.enumerateDevices) {
        throw new Error(
          "当前浏览器不支持媒体设备访问，请使用HTTPS或Electron应用"
        );
      }

      const devices = await navigator.mediaDevices.enumerateDevices();

      runInAction(() => {
        this.cameraDevices = devices.filter(
          (device) => device.kind === "videoinput"
        );
        this.audioDevices = devices.filter(
          (device) => device.kind === "audioinput"
        );
      });

      console.log("设备列表加载成功:", {
        cameras: this.cameraDevices.length,
        audio: this.audioDevices.length,
      });
    } catch (error) {
      runInAction(() => {
        this.error = "获取设备列表失败: " + error.message;
      });
      console.error("获取设备列表失败:", error);

      // 提供空的设备列表作为降级
      runInAction(() => {
        this.cameraDevices = [];
        this.audioDevices = [];
      });
    }
  }

  /**
   * 设置PeerJS事件监听
   */
  setupPeerEvents() {
    if (!this.peer) {
      console.error("Peer 未初始化");
      return;
    }

    this.peer.on("call", (call) => {
      console.log("收到通话请求:", call.peer, call.metadata);

      // 根据metadata判断通话类型
      let responseStream = null;
      const metadata = call.metadata || {};

      if (metadata.type === "screen") {
        // 屏幕共享通话，用本地流回应
        responseStream = this.localStream;
      } else if (metadata.type === "camera") {
        responseStream = this.localStream;
      } else {
        // 普通通话
        responseStream = this.localStream;
      }

      // 接受通话
      if (responseStream) {
        call.answer(responseStream);
      } else {
        call.answer(); // 无流时也要接受
      }

      // 处理远程流 - 修复：统一streamKey生成逻辑和作用域
      call.on("stream", (remoteStream) => {
        // 修复：将streamKey定义移到runInAction外部
        let streamKey;

        if (metadata.type === "screen") {
          streamKey = call.peer + "_screen";
        } else if (metadata.type === "camera") {
          streamKey = call.peer + "_camera_" + (metadata.deviceId || "default");
        } else if (metadata.type === "local") {
          streamKey = call.peer + "_local";
        } else {
          streamKey = call.peer; // 默认格式
        }

        runInAction(() => {
          this.remoteStreams.set(streamKey, remoteStream);
        });

        console.log(
          "收到远程流:",
          call.peer,
          metadata.type,
          "streamKey:",
          streamKey
        );
      });

      call.on("error", (error) => {
        console.error("通话错误:", error, call.peer, metadata.type);
      });

      // 修复：统一连接键值管理
      const connectionKey = call.peer + "_" + (metadata.type || "default");
      this.connections.set(connectionKey, call);
    });

    this.peer.on("error", (error) => {
      console.error("PeerJS详细错误信息:", {
        type: error.type,
        message: error.message,
        peer: error.peer || "unknown",
        timestamp: new Date().toISOString(),
        currentPeerId: this.peerId,
        peerOpen: this.peer?.open,
        // 添加更多调试信息
        roomUsers: this.roomUsers.map((u) => u.peerId),
        onlineUsers: this.onlineUsers.map((u) => u.peerId),
      });

      // 如果是peer-unavailable且peer为unknown，可能是系统标识符问题
      if (error.type === "peer-unavailable" && error.peer === "unknown") {
        console.warn("检测到unknown peer错误，可能是系统标识符问题");
        // 不设置错误状态，避免影响用户体验
        return;
      }

      // 其他错误正常处理
      let errorMessage = "";
      switch (error.type) {
        case "peer-unavailable":
          const targetPeer = error.peer || "unknown";
          errorMessage = `用户 ${targetPeer} 不在线或无法连接`;
          break;
        case "network":
          errorMessage = "网络连接失败，请检查网络设置";
          break;
        case "server-error":
          errorMessage = "PeerJS服务器连接失败";
          break;
        default:
          errorMessage = `PeerJS错误: ${error.message}`;
      }

      runInAction(() => {
        this.error = errorMessage;
      });
    });

    // 添加连接状态监听
    this.peer.on("disconnected", () => {
      console.warn("PeerJS连接已断开，尝试重连...");
      // 可以在这里添加重连逻辑
    });
  }

  /**
   * 验证是否为有效的用户PeerID
   */
  isValidUserPeerId(peerId) {
    if (!peerId || typeof peerId !== "string") {
      return false;
    }

    // 排除系统内部标识符
    const systemIdentifiers = [
      "user_screen",
      "screen",
      "data",
      "local",
      "camera",
    ];

    // 检查是否为系统标识符
    if (systemIdentifiers.includes(peerId)) {
      return false;
    }

    // 检查是否以系统后缀结尾
    if (
      peerId.endsWith("_data") ||
      peerId.endsWith("_screen") ||
      peerId.endsWith("_local") ||
      peerId.endsWith("_camera")
    ) {
      return false;
    }

    // 检查是否为自己
    if (peerId === this.peerId) {
      return false;
    }

    return true;
  }

  /**
   * 设置Socket.IO事件监听
   */
  setupSocketEvents() {
    if (!this.socket) {
      console.error("Socket 未初始化");
      return;
    }

    // 用户加入房间
    this.socket.on("user-joined-room", (data) => {
      console.log("用户加入房间:", data);

      // 添加更严格的验证
      if (!data || !data.peerId || typeof data.peerId !== "string") {
        console.warn("收到无效的用户加入数据:", data);
        return;
      }

      // 过滤系统标识符
      if (this.isValidUserPeerId(data.peerId)) {
        this.callUser(data.peerId);
      }
    });

    // 房间现有用户
    this.socket.on("room-users", (users) => {
      console.log("收到房间用户列表:", users);

      // 验证数据格式
      if (!Array.isArray(users)) {
        console.warn("房间用户列表格式无效:", users);
        return;
      }

      // 过滤掉系统标识符和无效数据
      const validUsers = users.filter((user) => {
        if (!user || !user.peerId || typeof user.peerId !== "string") {
          console.warn("过滤无效用户数据:", user);
          return false;
        }
        return this.isValidUserPeerId(user.peerId);
      });

      runInAction(() => {
        this.roomUsers = validUsers;
      });

      validUsers.forEach((user) => {
        console.log("准备连接用户:", user.peerId);
        this.callUser(user.peerId);
      });
    });

    // 用户离开房间 - 修复：清理所有相关流
    this.socket.on("user-left-room", (data) => {
      runInAction(() => {
        // 删除所有以该用户ID开头的流
        const keysToDelete = [];
        this.remoteStreams.forEach((stream, key) => {
          if (key.startsWith(data.userId)) {
            keysToDelete.push(key);
          }
        });
        keysToDelete.forEach((key) => this.remoteStreams.delete(key));

        // 删除相关连接
        const connectionsToDelete = [];
        this.connections.forEach((connection, key) => {
          if (key.startsWith(data.userId)) {
            connectionsToDelete.push(key);
          }
        });
        connectionsToDelete.forEach((key) => this.connections.delete(key));

        this.roomUsers = this.roomUsers.filter(
          (user) => user.userId !== data.userId
        );
      });
    });

    // 用户列表更新
    this.socket.on("users-list", (users) => {
      runInAction(() => {
        this.onlineUsers = users;
      });
    });

    // 媒体状态变化
    this.socket.on("media-status-changed", (data) => {
      console.log("媒体状态变化:", data);
    });

    // 屏幕共享状态变化
    this.socket.on("screen-share-changed", (data) => {
      console.log("屏幕共享状态变化:", data);
    });

    // 接收屏幕共享邀请
    this.socket.on("screen-share-invite-received", (data) => {
      console.log("收到屏幕共享邀请:", data);
      this.showInviteDialog(data);
    });

    // 接收邀请响应
    this.socket.on("screen-share-invite-response", (data) => {
      console.log("收到邀请响应:", data);
      if (data.accepted) {
        // 确保两个用户在同一个房间
        if (!this.currentRoomId) {
          // 创建一个临时房间
          const tempRoomId = `temp_${this.currentUserId}_${
            data.toUserId
          }_${Date.now()}`;
          this.currentRoomId = tempRoomId;
          this.joinRoom(tempRoomId);

          // 通知对方加入同一个房间
          this.socket.emit("invite-to-room", {
            targetUserId: data.toUserId,
            roomId: tempRoomId,
          });
        }

        // 延迟开始屏幕共享，确保P2P连接建立
        setTimeout(() => {
          this.toggleScreenShare();
        }, 1000);
      }
    });

    // 接收房间邀请
    this.socket.on("room-invite-received", (data) => {
      console.log("收到房间邀请:", data);
      // 自动加入房间
      this.currentRoomId = data.roomId;
      this.joinRoom(data.roomId);
    });

    this.socket.on("error", (error) => {
      runInAction(() => {
        this.error = error.message;
      });
    });
  }

  /**
   * 加入房间
   */
  joinRoom(roomId) {
    if (!this.socket) {
      console.error("Socket 未初始化");
      return;
    }

    if (!roomId.trim()) {
      this.error = "请输入房间ID";
      return;
    }

    this.currentRoomId = roomId;
    this.socket.emit("join-room", {
      userId: this.currentUserId,
      roomId: roomId,
    });
  }

  /**
   * 发起通话
   */
  callUser(peerId) {
    console.log("=== callUser 调试信息 ===");
    console.log("目标peerId:", peerId);
    console.log("当前peerId:", this.peerId);
    console.log("Peer状态:", this.peer?.open);

    // 添加更严格的参数验证
    if (!peerId || typeof peerId !== "string" || peerId.trim() === "") {
      console.warn("callUser 收到无效参数:", peerId);
      return;
    }

    // 使用统一的验证方法
    if (!this.isValidUserPeerId(peerId)) {
      console.warn("跳过无效的PeerID:", peerId);
      return;
    }

    // 检查用户是否在在线列表中（使用统一的验证方法）
    const isUserOnline =
      this.roomUsers.some(
        (user) => user.peerId === peerId && this.isValidUserPeerId(user.peerId)
      ) ||
      this.onlineUsers.some(
        (user) => user.peerId === peerId && this.isValidUserPeerId(user.peerId)
      );

    if (!isUserOnline) {
      console.warn("目标用户不在在线列表中:", {
        targetPeerId: peerId,
        roomUsers: this.roomUsers.map((u) => u.peerId),
        onlineUsers: this.onlineUsers.map((u) => u.peerId),
      });
      runInAction(() => {
        this.error = `用户 ${peerId} 不在线`;
      });
      return;
    }

    if (!this.peer) {
      console.error("Peer 未初始化");
      runInAction(() => {
        this.error = "PeerJS未初始化，请先连接到服务器";
      });
      return;
    }

    if (!this.peer.open) {
      console.error("Peer 连接未建立");
      runInAction(() => {
        this.error = "PeerJS连接未建立，请先连接到服务器";
      });
      return;
    }

    if (peerId === this.peerId) {
      console.error("不能连接自己:", peerId);
      runInAction(() => {
        this.error = "不能连接自己";
      });
      return;
    }

    console.log("发起通话:", peerId);

    // 发送所有活动的媒体流
    this.sendAllStreamsToUser(peerId);
  }

  /**
   * 向指定用户发送所有活动的媒体流
   */
  sendAllStreamsToUser(peerId) {
    // 添加更详细的验证
    if (!this.peer || !this.peer.open) {
      console.error("Peer 连接未建立，无法发送流");
      runInAction(() => {
        this.error = "PeerJS连接未建立，请先连接到服务器";
      });
      return;
    }

    if (!peerId || peerId === this.peerId) {
      console.error("无效的目标PeerID:", peerId);
      runInAction(() => {
        this.error = "无效的目标用户ID";
      });
      return;
    }

    console.log("开始向用户发送流:", {
      targetPeerId: peerId,
      currentPeerId: this.peerId,
      hasLocalStream: !!this.localStream,
      hasScreenStream: !!this.screenStream,
      activeCameras: this.activeCameras.size,
    });

    // 发送基础本地流（如果存在且之前没有发送过）
    if (this.localStream) {
      const existingLocalCall = Array.from(this.connections.values()).find(
        (conn) => conn.peer === peerId && conn.metadata?.type === "local"
      );

      if (!existingLocalCall) {
        const call = this.peer.call(peerId, this.localStream, {
          metadata: {
            type: "local",
            from: this.peerId,
          },
        });
        if (call) {
          this.setupCallHandlers(call, peerId, "local");
        }
      }
    }

    // 发送屏幕共享流（如果存在且之前没有发送过）
    if (this.screenStream) {
      const existingScreenCall = Array.from(this.connections.values()).find(
        (conn) => conn.peer === peerId && conn.metadata?.type === "screen"
      );

      if (!existingScreenCall) {
        const screenCall = this.peer.call(peerId, this.screenStream, {
          metadata: {
            type: "screen",
            from: this.peerId,
          },
        });
        if (screenCall) {
          this.setupCallHandlers(screenCall, peerId, "screen");
        }
      }
    }

    // 发送所有摄像头流
    this.activeCameras.forEach((stream, deviceId) => {
      const existingCameraCall = Array.from(this.connections.values()).find(
        (conn) =>
          conn.peer === peerId &&
          conn.metadata?.type === "camera" &&
          conn.metadata?.deviceId === deviceId
      );

      if (!existingCameraCall) {
        const cameraCall = this.peer.call(peerId, stream, {
          metadata: {
            type: "camera",
            from: this.peerId,
            deviceId: deviceId,
          },
        });
        if (cameraCall) {
          this.setupCallHandlers(cameraCall, peerId, "camera_" + deviceId);
        }
      }
    });

    // 如果没有任何流，建立一个数据连接
    if (
      !this.localStream &&
      !this.screenStream &&
      this.activeCameras.size === 0
    ) {
      const existingDataConn = this.connections.get(peerId + "_data");
      if (!existingDataConn) {
        try {
          const dataConnection = this.peer.connect(peerId, {
            metadata: {
              type: "data",
              from: this.peerId,
            },
          });

          if (dataConnection) {
            dataConnection.on("open", () => {
              console.log("数据连接已建立:", peerId);
            });

            this.connections.set(peerId + "_data", dataConnection);
          }
        } catch (error) {
          console.error("建立数据连接失败:", error);
        }
      }
    }
  }

  /**
   * 设置通话处理器
   */
  setupCallHandlers(call, peerId, streamType) {
    console.log("=== setupCallHandlers 调试信息 ===");
    console.log("设置处理器:", peerId, streamType);

    if (!call) {
      console.error("Call 对象为空，无法设置处理器:", peerId, streamType);
      return;
    }
    // 添加ICE连接状态监控
    if (call.peerConnection) {
      call.peerConnection.oniceconnectionstatechange = () => {
        const state = call.peerConnection.iceConnectionState;
        console.log(`ICE连接状态 (${streamType}):`, state);

        runInAction(() => {
          switch (state) {
            case "connected":
            case "completed":
              this.connectionStatus = `${streamType}连接成功`;
              this.error = null;
              break;
            case "disconnected":
              this.connectionStatus = `${streamType}连接断开`;
              break;
            case "failed":
              this.error = `${streamType}连接失败，可能需要TURN服务器`;
              break;
            case "checking":
              this.connectionStatus = `${streamType}连接检查中...`;
              break;
          }
        });
      };

      // 监控ICE候选者收集
      call.peerConnection.onicegatheringstatechange = () => {
        console.log(
          `ICE收集状态 (${streamType}):`,
          call.peerConnection.iceGatheringState
        );
      };

      // 监控ICE候选者
      call.peerConnection.onicecandidate = (event) => {
        if (event.candidate) {
          console.log(`ICE候选者 (${streamType}):`, {
            type: event.candidate.type,
            protocol: event.candidate.protocol,
            address: event.candidate.address,
            port: event.candidate.port,
          });
        }
      };
    }
    call.on("stream", (remoteStream) => {
      console.log("收到远程流事件:", peerId, streamType);
      runInAction(() => {
        const streamKey = peerId + "_" + streamType;
        console.log("存储远程流:", streamKey);
        this.remoteStreams.set(streamKey, remoteStream);
      });
      console.log("收到远程流:", peerId, streamType);
    });

    call.on("error", (error) => {
      console.error("通话错误:", error, peerId, streamType);
    });

    // 使用更具体的key存储连接，包含流类型信息
    const connectionKey = peerId + "_" + streamType;
    console.log("存储连接:", connectionKey);
    this.connections.set(connectionKey, call);
  }

  /**
   * 新增：向所有已连接用户发送新流
   */
  sendNewStreamToAllUsers(streamType) {
    const connectedPeers = new Set();

    console.log("=== 发送新流调试信息 ===");
    console.log("流类型:", streamType);
    console.log("当前连接数量:", this.connections.size);
    console.log("连接详情:", Array.from(this.connections.entries()));

    // 修复：从connectionKey中解析peerId
    this.connections.forEach((connection, key) => {
      // key格式：peerId_streamType
      const peerId = key.split("_")[0];
      console.log("解析连接:", key, "->", peerId);
      if (peerId && peerId !== this.peerId) {
        connectedPeers.add(peerId);
      }
    });

    console.log("已连接的用户:", Array.from(connectedPeers));
    console.log("当前peerId:", this.peerId);
    console.log("屏幕流状态:", !!this.screenStream);

    // 向每个已连接的用户发送新流
    connectedPeers.forEach((peerId) => {
      if (streamType === "screen" && this.screenStream) {
        console.log("准备向用户发送屏幕共享:", peerId);

        const existingScreenCall = Array.from(this.connections.values()).find(
          (conn) => conn.peer === peerId && conn.metadata?.type === "screen"
        );

        if (!existingScreenCall) {
          const screenCall = this.peer.call(peerId, this.screenStream, {
            metadata: {
              type: "screen",
              from: this.peerId,
            },
          });
          if (screenCall) {
            this.setupCallHandlers(screenCall, peerId, "screen");
          }
        }
      } else if (streamType === "video" && this.localStream) {
        const existingLocalCall = Array.from(this.connections.values()).find(
          (conn) => conn.peer === peerId && conn.metadata?.type === "local"
        );

        if (!existingLocalCall) {
          const videoCall = this.peer.call(peerId, this.localStream, {
            metadata: {
              type: "local",
              from: this.peerId,
            },
          });
          if (videoCall) {
            this.setupCallHandlers(videoCall, peerId, "local");
          }
        }
      }
    });

    console.log("=== 发送新流调试信息结束 ===");
  }

  /**
   * 切换音频
   */
  async toggleAudio() {
    try {
      if (!this.mediaStatus.audio) {
        // 开启音频
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: true,
          video: false,
        });

        if (this.localStream) {
          // 添加音频轨道到现有流
          stream.getAudioTracks().forEach((track) => {
            this.localStream.addTrack(track);
          });
        } else {
          this.localStream = stream;
        }

        runInAction(() => {
          this.mediaStatus.audio = true;
        });

        // 修复：向已连接用户发送新的音频流
        this.sendNewStreamToAllUsers("video");
      } else {
        // 关闭音频
        if (this.localStream) {
          const audioTracks = this.localStream.getAudioTracks();
          audioTracks.forEach((track) => track.stop());

          // 如果没有其他轨道，清空流
          if (this.localStream.getVideoTracks().length === 0) {
            this.localStream = null;
          }
        }

        runInAction(() => {
          this.mediaStatus.audio = false;
        });
      }

      this.updateMediaStatus({ audio: this.mediaStatus.audio });
    } catch (error) {
      runInAction(() => {
        this.error = "音频控制失败: " + error.message;
      });
    }
  }

  /**
   * 切换视频
   */
  async toggleVideo() {
    try {
      if (!this.mediaStatus.video) {
        // 开启视频
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: this.localStream ? false : true,
          video: true,
        });

        if (this.localStream) {
          // 添加视频轨道到现有流
          stream.getVideoTracks().forEach((track) => {
            this.localStream.addTrack(track);
          });
        } else {
          this.localStream = stream;
        }

        runInAction(() => {
          this.mediaStatus.video = true;
        });

        // 修复：向已连接用户发送新的视频流
        this.sendNewStreamToAllUsers("video");
      } else {
        // 关闭视频
        if (this.localStream) {
          const videoTracks = this.localStream.getVideoTracks();
          videoTracks.forEach((track) => track.stop());

          // 如果没有其他轨道，清空流
          if (this.localStream.getAudioTracks().length === 0) {
            this.localStream = null;
          }
        }

        runInAction(() => {
          this.mediaStatus.video = false;
        });
      }

      this.updateMediaStatus({ video: this.mediaStatus.video });
    } catch (error) {
      runInAction(() => {
        this.error = "视频控制失败: " + error.message;
      });
    }
  }

  /**
   * 切换屏幕共享 - 修复：独立管理屏幕流
   */
  async toggleScreenShare() {
    try {
      if (this.mediaStatus.screen) {
        this.stopScreenShare();
        return;
      }

      let stream;

      // 检查是否在Electron环境中
      if (window.electronAPI && window.electronAPI.isElectron) {
        // Electron环境：使用desktopCapturer
        try {
          // 检查权限
          const permissions = await window.electronAPI.checkMediaPermissions();
          if (permissions.screen !== "granted") {
            throw new Error(
              "屏幕录制权限被拒绝，请在系统设置中允许屏幕录制权限"
            );
          }

          // 获取桌面源
          const sources = await window.electronAPI.getDesktopSources();
          if (sources.length === 0) {
            throw new Error("未找到可用的屏幕源");
          }

          // 使用第一个屏幕源（可以扩展为让用户选择）
          const screenSource =
            sources.find((source) => source.name.includes("Screen")) ||
            sources[0];

          stream = await navigator.mediaDevices.getUserMedia({
            audio: false,
            video: {
              mandatory: {
                chromeMediaSource: "desktop",
                chromeMediaSourceId: screenSource.id,
                minWidth: 1280,
                maxWidth: 1920,
                minHeight: 720,
                maxHeight: 1080,
                // minFrameRate: 15, // 最小帧率  如果不设置 默认 30？
                // maxFrameRate: 30, // 最大帧率
              },
            },
          });
        } catch (error) {
          console.error("Electron屏幕捕获失败:", error);
          throw new Error(`屏幕捕获失败: ${error.message}`);
        }
      } else {
        // 浏览器环境：使用getDisplayMedia
        stream = await navigator.mediaDevices.getDisplayMedia({
          video: {
            width: { ideal: 1920, max: 1920 },
            height: { ideal: 1080, max: 1080 },
            frameRate: { ideal: 30, max: 60 },
          },
          audio: true,
        });
      }

      runInAction(() => {
        this.screenStream = stream;
        this.mediaStatus.screen = true;
      });

      // 修复：向已连接用户发送屏幕共享流
      this.sendNewStreamToAllUsers("screen");

      // 监听屏幕共享结束
      stream.getVideoTracks()[0].onended = () => {
        this.stopScreenShare();
      };

      console.log("屏幕共享已开启");
    } catch (error) {
      console.error("屏幕共享失败:", error);
      runInAction(() => {
        this.error = error.message;
      });
    }
  }

  /**
   * 停止屏幕共享
   */
  stopScreenShare() {
    if (this.screenStream) {
      // 停止屏幕共享流
      this.screenStream.getTracks().forEach((track) => track.stop());

      runInAction(() => {
        this.screenStream = null;
        this.mediaStatus.screen = false;
      });

      // 清理屏幕共享相关的连接
      const screenConnections = [];
      this.connections.forEach((connection, key) => {
        if (key.includes("_screen")) {
          screenConnections.push(key);
        }
      });
      screenConnections.forEach((key) => this.connections.delete(key));

      console.log("屏幕共享已停止");
    }
  }

  /**
   * 添加摄像头
   */
  async addCamera(deviceId) {
    if (!deviceId || this.activeCameras.has(deviceId)) {
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { deviceId: { exact: deviceId } },
        audio: false,
      });

      runInAction(() => {
        this.activeCameras.set(deviceId, stream);
        this.mediaStatus.cameras = Array.from(this.activeCameras.keys());
      });

      // 修复：向所有已连接的用户发送新摄像头流
      const connectedPeers = new Set();
      this.connections.forEach((connection, key) => {
        if (connection.peer) {
          connectedPeers.add(connection.peer);
        }
      });

      connectedPeers.forEach((peerId) => {
        const cameraCall = this.peer.call(peerId, stream, {
          metadata: {
            type: "camera",
            from: this.peerId,
            deviceId: deviceId,
          },
        });
        if (cameraCall) {
          this.setupCallHandlers(cameraCall, peerId, "camera_" + deviceId);
        }
      });
    } catch (error) {
      runInAction(() => {
        this.error = "添加摄像头失败: " + error.message;
      });
    }
  }

  /**
   * 移除摄像头
   */
  removeCamera(deviceId) {
    const stream = this.activeCameras.get(deviceId);
    if (stream) {
      stream.getTracks().forEach((track) => track.stop());

      runInAction(() => {
        this.activeCameras.delete(deviceId);
        this.mediaStatus.cameras = Array.from(this.activeCameras.keys());
      });

      // 清理相关连接
      const cameraConnections = [];
      this.connections.forEach((connection, key) => {
        if (key.includes("_camera_" + deviceId)) {
          cameraConnections.push(key);
        }
      });
      cameraConnections.forEach((key) => this.connections.delete(key));

      this.socket.emit("cameras-updated", {
        userId: this.currentUserId,
        cameras: this.mediaStatus.cameras,
      });
    }
  }

  /**
   * 更新媒体状态
   */
  updateMediaStatus(mediaTypes) {
    this.socket.emit("update-media-status", {
      userId: this.currentUserId,
      mediaTypes: mediaTypes,
    });
  }

  /**
   * 设置用户ID
   */
  setUserId(userId) {
    this.currentUserId = userId;
  }

  /**
   * 清理错误
   */
  clearError() {
    this.error = null;
  }

  /**
   * 进入全屏模式
   * @param {string} type - 视频类型: 'local', 'screen', 'camera', 'remote'
   * @param {string} key - 视频标识键
   * @param {MediaStream} stream - 媒体流
   * @param {string} label - 显示标签
   */
  enterFullscreen = (type, key, stream, label) => {
    runInAction(() => {
      this.fullscreenVideo = { type, key, stream, label };
      this.isFullscreen = true;
    });

    // 请求浏览器全屏
    if (document.documentElement.requestFullscreen) {
      document.documentElement.requestFullscreen().catch((err) => {
        console.log("全屏请求失败:", err);
      });
    }
  };

  /**
   * 退出全屏模式
   */
  exitFullscreen = () => {
    runInAction(() => {
      this.fullscreenVideo = null;
      this.isFullscreen = false;
    });

    // 退出浏览器全屏
    if (document.fullscreenElement && document.exitFullscreen) {
      document.exitFullscreen().catch((err) => {
        console.log("退出全屏失败:", err);
      });
    }
  };

  /**
   * 断开连接
   */
  disconnect() {
    // 停止所有媒体流
    if (this.localStream) {
      this.localStream.getTracks().forEach((track) => track.stop());
      this.localStream = null;
    }

    if (this.screenStream) {
      this.screenStream.getTracks().forEach((track) => track.stop());
      this.screenStream = null;
    }

    this.activeCameras.forEach((stream) => {
      stream.getTracks().forEach((track) => track.stop());
    });
    this.activeCameras.clear();

    // 关闭所有连接
    this.connections.forEach((connection) => {
      if (connection.close) {
        connection.close();
      }
    });
    this.connections.clear();

    // 断开Socket.IO和PeerJS连接
    if (this.socket) {
      this.socket.disconnect();
      this.socket = null;
    }

    if (this.peer) {
      this.peer.destroy();
      this.peer = null;
    }

    runInAction(() => {
      this.isConnected = false;
      this.connectionStatus = "未连接";
      this.remoteStreams.clear();
      this.roomUsers = [];
      this.onlineUsers = [];
      this.mediaStatus = {
        audio: false,
        video: false,
        screen: false,
        cameras: [],
      };
    });
  }
}

export default new P2PStore();
