require("dotenv").config({ path: "../.env" });
const express = require("express");
const http = require("http");
const socketIo = require("socket.io");
const cors = require("cors");
const path = require("path");
const { PeerServer } = require("peer");
const config = require("../config");

// 创建Express应用
const app = express();
const server = http.createServer(app);

app.use((req, res, next) => {
  // res.setHeader(
  //   'Content-Security-Policy',
  //   `default-src 'self' http: https: data: blob: 'unsafe-inline'; connect-src 'self' ws://${config.SERVER_IP}:${config.SIGNAL_SERVER_PORT} wss://${config.SERVER_IP}:${config.SIGNAL_SERVER_PORT} http://${config.SERVER_IP}:${config.SIGNAL_SERVER_PORT} https://${config.SERVER_IP}:${config.SIGNAL_SERVER_PORT}`
  // );
  res.setHeader(
    "Content-Security-Policy",
    `default-src 'self' http: https: data: blob: 'unsafe-inline'; connect-src 'self' ws: wss: http: https: ws://${config.SERVER_IP}:${config.SIGNAL_SERVER_PORT} wss://${config.SERVER_IP}:${config.SIGNAL_SERVER_PORT} ws://localhost:8361 http://localhost:8361`
  );
  next();
});
// 修改CORS配置
app.use(
  cors({
    origin: [config.FRONTEND_URL, config.PUBLIC_FRONTEND_URL].filter(Boolean), // 支持多个源
    methods: ["GET", "POST"],
  })
);
// 修改Socket.IO配置
const io = socketIo(server, {
  cors: {
    origin: [config.FRONTEND_URL, config.PUBLIC_FRONTEND_URL].filter(Boolean), // 支持多个源
    methods: ["GET", "POST"],
  },
});

// 静态文件服务移除，由NGINX处理
// app.use(express.static(path.join(__dirname, '../viewer')));
app.use(express.json());

// 存储在线用户和房间信息
const users = new Map(); // userId -> { socketId, peerId, roomId, mediaTypes }
const rooms = new Map(); // roomId -> Set of userIds

/**
 * Socket.IO 连接处理
 * 用于用户发现、房间管理和信令交换
 */
io.on("connection", (socket) => {
  console.log(
    `用户连接: ${socket.id}, Origin: ${socket.handshake.headers.origin}`
  );

  /**
   * 用户加入系统
   * @param {Object} data - { userId, peerId }
   */
  socket.on("user-join", (data) => {
    const { userId, peerId, userName } = data; // 添加 userName

    // 存储用户信息
    users.set(userId, {
      socketId: socket.id,
      peerId: peerId,
      userName: userName || userId, // 添加用户名存储
      roomId: null,
      mediaTypes: {
        video: false,
        audio: false,
        screen: false,
        cameras: [], // 存储多个摄像头信息
      },
    });

    console.log(`用户 ${userId} (${userName}) 加入系统，PeerID: ${peerId}`);

    // 生成当前在线用户列表
    const onlineUsers = Array.from(users.entries()).map(([id, info]) => ({
      userId: id,
      userName: info.userName, // 添加用户名字段
      peerId: info.peerId,
      roomId: info.roomId,
      mediaTypes: info.mediaTypes,
    }));

    // 向所有用户（包括新用户）发送更新后的用户列表
    io.emit("users-list", onlineUsers);

    // 通知其他用户有新用户加入
    socket.broadcast.emit("user-joined", {
      userId,
      userName: userName || userId, // 添加用户名
      peerId,
      mediaTypes: users.get(userId).mediaTypes,
    });
  });

  /**
   * 加入房间
   * @param {Object} data - { userId, roomId }
   */
  socket.on("join-room", (data) => {
    const { userId, roomId } = data;
    const user = users.get(userId);

    if (!user) {
      socket.emit("error", { message: "用户未找到" });
      return;
    }

    // 离开之前的房间
    if (user.roomId) {
      socket.leave(user.roomId);
      const oldRoom = rooms.get(user.roomId);
      if (oldRoom) {
        oldRoom.delete(userId);
        if (oldRoom.size === 0) {
          rooms.delete(user.roomId);
        }
      }
      socket.to(user.roomId).emit("user-left-room", { userId });
    }

    // 加入新房间
    socket.join(roomId);
    user.roomId = roomId;

    if (!rooms.has(roomId)) {
      rooms.set(roomId, new Set());
    }
    rooms.get(roomId).add(userId);

    console.log(`用户 ${userId} 加入房间 ${roomId}`);

    // 通知房间内其他用户
    socket.to(roomId).emit("user-joined-room", {
      userId,
      peerId: user.peerId,
      mediaTypes: user.mediaTypes,
    });

    // 发送房间内现有用户列表
    const roomUsers = Array.from(rooms.get(roomId))
      .filter((id) => id !== userId)
      .map((id) => {
        const userInfo = users.get(id);
        return {
          userId: id,
          userName: userInfo.userName, // 添加用户名字段
          peerId: userInfo.peerId,
          mediaTypes: userInfo.mediaTypes,
        };
      });

    socket.emit("room-users", roomUsers);
  });

  /**
   * 更新媒体状态
   * @param {Object} data - { userId, mediaTypes }
   */
  socket.on("update-media-status", (data) => {
    const { userId, mediaTypes } = data;
    const user = users.get(userId);

    if (user) {
      user.mediaTypes = { ...user.mediaTypes, ...mediaTypes };

      // 通知房间内其他用户媒体状态变化
      if (user.roomId) {
        socket.to(user.roomId).emit("media-status-changed", {
          userId,
          mediaTypes: user.mediaTypes,
        });
      }

      console.log(`用户 ${userId} 更新媒体状态:`, user.mediaTypes);
    }
  });

  /**
   * 屏幕共享状态变化
   * @param {Object} data - { userId, isSharing }
   */
  socket.on("screen-share-status", (data) => {
    const { userId, isSharing } = data;
    const user = users.get(userId);

    if (user) {
      user.mediaTypes.screen = isSharing;

      if (user.roomId) {
        socket.to(user.roomId).emit("screen-share-changed", {
          userId,
          isSharing,
        });
      }

      console.log(`用户 ${userId} ${isSharing ? "开始" : "停止"}屏幕共享`);
    }
  });

  /**
   * 摄像头设备变化
   * @param {Object} data - { userId, cameras }
   */
  socket.on("cameras-updated", (data) => {
    const { userId, cameras } = data;
    const user = users.get(userId);

    if (user) {
      user.mediaTypes.cameras = cameras;

      if (user.roomId) {
        socket.to(user.roomId).emit("user-cameras-updated", {
          userId,
          cameras,
        });
      }

      console.log(`用户 ${userId} 更新摄像头设备:`, cameras);
    }
  });

  /**
   * WebRTC信令交换
   * 用于在PeerJS连接建立过程中传递信令信息
   */
  socket.on("webrtc-signal", (data) => {
    const { targetUserId, signal, type } = data;
    const targetUser = users.get(targetUserId);

    if (targetUser) {
      io.to(targetUser.socketId).emit("webrtc-signal", {
        fromUserId: getUserIdBySocketId(socket.id),
        signal,
        type,
      });
    }
  });

  /**
   * 发送聊天消息
   * @param {Object} data - { userId, roomId, message }
   */
  socket.on("chat-message", (data) => {
    const { userId, roomId, message } = data;

    if (rooms.has(roomId)) {
      socket.to(roomId).emit("chat-message", {
        userId,
        message,
        timestamp: Date.now(),
      });
    }
  });

  /**
   * 发送屏幕共享邀请
   * @param {Object} data - { fromUserId, toUserId, fromUserName }
   */
  socket.on("send-screen-share-invite", (data) => {
    const { fromUserId, toUserId, fromUserName } = data;
    const targetUser = users.get(toUserId);

    if (targetUser) {
      io.to(targetUser.socketId).emit("screen-share-invite-received", {
        fromUserId,
        fromUserName,
        timestamp: Date.now(),
      });

      console.log(
        `用户 ${fromUserName}(${fromUserId}) 向 ${toUserId} 发送屏幕共享邀请`
      );
    }
  });

  /**
   * 响应屏幕共享邀请
   * @param {Object} data - { fromUserId, toUserId, accepted }
   */
  socket.on("respond-screen-share-invite", (data) => {
    const { fromUserId, toUserId, accepted } = data;
    const fromUser = users.get(fromUserId);

    if (fromUser) {
      io.to(fromUser.socketId).emit("screen-share-invite-response", {
        toUserId,
        accepted,
        timestamp: Date.now(),
      });

      console.log(
        `用户 ${toUserId} ${
          accepted ? "接受" : "拒绝"
        }了 ${fromUserId} 的屏幕共享邀请`
      );
    }
  });

  /**
   * 邀请用户加入房间
   * @param {Object} data - { targetUserId, roomId }
   */
  socket.on("invite-to-room", (data) => {
    const { targetUserId, roomId } = data;
    const targetUser = users.get(targetUserId);

    if (targetUser) {
      io.to(targetUser.socketId).emit("room-invite-received", {
        roomId,
        fromUserId: getUserIdBySocketId(socket.id),
      });

      console.log(
        `用户 ${getUserIdBySocketId(
          socket.id
        )} 邀请 ${targetUserId} 加入房间 ${roomId}`
      );
    }
  });

  /**
   * 用户断开连接
   */
  socket.on("disconnect", () => {
    console.log(`用户断开连接: ${socket.id}`);

    // 查找并清理用户信息
    const userId = getUserIdBySocketId(socket.id);
    if (userId) {
      const user = users.get(userId);

      // 从房间中移除用户
      if (user && user.roomId) {
        const room = rooms.get(user.roomId);
        if (room) {
          room.delete(userId);
          if (room.size === 0) {
            rooms.delete(user.roomId);
          }
        }

        // 通知房间内其他用户
        socket.to(user.roomId).emit("user-left-room", { userId });
      }

      // 删除用户记录
      users.delete(userId);

      // 生成更新后的用户列表
      const onlineUsers = Array.from(users.entries()).map(([id, info]) => ({
        userId: id,
        peerId: info.peerId,
        roomId: info.roomId,
        mediaTypes: info.mediaTypes,
      }));

      // 向所有剩余用户发送更新后的用户列表
      io.emit("users-list", onlineUsers);

      // 通知所有用户该用户已离线
      socket.broadcast.emit("user-left", { userId });
    }
  });

  /**
   * 更新用户名
   * @param {Object} data - { userId, userName }
   */
  socket.on("update-user-name", (data) => {
    const { userId, userName } = data;
    const user = users.get(userId);

    if (!user) {
      socket.emit("error", { message: "用户未找到" });
      return;
    }

    // 更新用户名
    user.userName = userName || userId;
    users.set(userId, user);

    console.log(`用户 ${userId} 更新用户名为: ${userName}`);

    // 生成更新后的在线用户列表
    const onlineUsers = Array.from(users.entries()).map(([id, info]) => ({
      userId: id,
      userName: info.userName,
      peerId: info.peerId,
      roomId: info.roomId,
      mediaTypes: info.mediaTypes,
    }));

    // 向所有用户发送更新后的用户列表
    io.emit("users-list", onlineUsers);

    // 通知其他用户该用户名已更新
    socket.broadcast.emit("user-name-updated", {
      userId,
      userName: userName || userId,
    });
  });
});

/**
 * 根据Socket ID查找用户ID
 * @param {string} socketId
 * @returns {string|null}
 */
function getUserIdBySocketId(socketId) {
  for (const [userId, userInfo] of users.entries()) {
    if (userInfo.socketId === socketId) {
      return userId;
    }
  }
  return null;
}

// API路由

/**
 * 获取服务器状态
 */
app.get("/api/status", (req, res) => {
  res.json({
    status: "running",
    users: users.size,
    rooms: rooms.size,
    timestamp: Date.now(),
  });
});

/**
 * 获取在线用户列表
 */
app.get("/api/users", (req, res) => {
  const userList = Array.from(users.entries()).map(([userId, info]) => ({
    userId,
    peerId: info.peerId,
    roomId: info.roomId,
    mediaTypes: info.mediaTypes,
  }));

  res.json(userList);
});

/**
 * 获取房间列表
 */
app.get("/api/rooms", (req, res) => {
  const roomList = Array.from(rooms.entries()).map(([roomId, userSet]) => ({
    roomId,
    userCount: userSet.size,
    users: Array.from(userSet),
  }));

  res.json(roomList);
});

/**
 * 创建房间
 */
app.post("/api/rooms", (req, res) => {
  const { roomId } = req.body;

  if (!roomId) {
    return res.status(400).json({ error: "房间ID不能为空" });
  }

  if (rooms.has(roomId)) {
    return res.status(409).json({ error: "房间已存在" });
  }

  rooms.set(roomId, new Set());

  res.json({
    success: true,
    roomId,
    message: "房间创建成功",
  });
});

/**
 * 获取 ICE 服务器配置（STUN/TURN）
 */
app.get("/api/ice-servers", (req, res) => {
  // 获取请求的Host头部，判断访问方式
  const host = req.get("host") || req.get("x-forwarded-host");
  const isPublicAccess = host && host.includes(config.PUBLIC_SERVER_IP);

  let serverIP, stunTurnPort;

  if (isPublicAccess) {
    // 公网访问配置
    serverIP = config.PUBLIC_SERVER_IP;
    stunTurnPort = config.PUBLIC_STUN_TURN_PORT;
  } else {
    // 内网访问配置
    serverIP = config.SERVER_IP; // 10.2.112.180
    stunTurnPort = config.STUN_TURN_PORT; // 3478
  }

  res.json({
    iceServers: [
      { urls: `stun:${serverIP}:${stunTurnPort}` },
      {
        urls: `turn:${serverIP}:${stunTurnPort}`,
        username: "p2p-user",
        credential: "p2p-password-123",
      },
      {
        urls: `turn:${serverIP}:${stunTurnPort}?transport=tcp`,
        username: "p2p-user",
        credential: "p2p-password-123",
      },
    ],
    debug: {
      host: host,
      isPublicAccess: isPublicAccess,
      serverIP: serverIP,
      stunTurnPort: stunTurnPort,
    },
  });
});

// 集成peerServer
const peerServer = PeerServer({
  server: server, // 使用现有的HTTP服务器
  path: "/peerjs",
  port: 9000, // 这个参数在集成模式下被忽略
});

console.log(
  `PeerJS服务器已集成到端口 ${config.PEER_SERVER_PORT}`,
  "集成模式下使用的是",
  server
);

// 错误处理中间件
app.use((err, req, res, next) => {
  console.error("服务器错误:", err);
  res.status(500).json({ error: "内部服务器错误" });
});

// 404处理
app.use((req, res) => {
  res.status(404).json({ error: "接口不存在" });
});

// 启动服务器
const PORT = config.SIGNAL_SERVER_PORT;
server.listen(PORT, "0.0.0.0", () => {
  console.log(`\n🚀 P2P通信服务器启动成功!`);
  console.log(`📡 本地访问: http://localhost:${PORT}`);
  console.log(`🌐 网络访问: http://${config.SERVER_IP}:${PORT}`);
  console.log(`🔗 WebSocket连接: ws://${config.SERVER_IP}:${PORT}`);
  console.log(`📊 状态监控: http://${config.SERVER_IP}:${PORT}/api/status`);
  console.log(`👥 用户列表: http://${config.SERVER_IP}:${PORT}/api/users`);
  console.log(`🏠 房间列表: http://${config.SERVER_IP}:${PORT}/api/rooms`);
  console.log(`\n等待客户端连接...\n`);
});

// 优雅关闭
process.on("SIGTERM", () => {
  console.log("\n收到SIGTERM信号，正在关闭服务器...");
  server.close(() => {
    console.log("服务器已关闭");
    process.exit(0);
  });
});

process.on("SIGINT", () => {
  console.log("\n收到SIGINT信号，正在关闭服务器...");
  server.close(() => {
    console.log("服务器已关闭");
    process.exit(0);
  });
});

setInterval(() => {
  const onlineUsers = Array.from(users.entries()).map(([id, info]) => ({
    userId: id,
    peerId: info.peerId,
    roomId: info.roomId,
    mediaTypes: info.mediaTypes,
  }));

  if (onlineUsers.length > 0) {
    io.emit("users-list", onlineUsers);
  }
}, 30000); // 每30秒同步一次
