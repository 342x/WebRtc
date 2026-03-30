# 关于 P2P 视频通话完整架构方案

```
┌─────────────────┐    ┌─────────────────┐    ┌─────────────────┐
│   系统服务层      │    │   Node.js服务    │    │    前端应用      │
│  (独立部署)       │    │   (后端服务)     │     │   (浏览器)      │
└─────────────────┘    └─────────────────┘    └─────────────────┘
```

1. 系统服务层（独立部署的服务）

   - STUN/TURN 服务器 (coturn)
   ```
   部署位置 : 独立Linux服务器 技术栈 : C/C++ (coturn) 作用 : NAT穿透和媒体中继
   ```

```bash
# 安装coturn
sudo apt install coturn -y

# 配置文件 /etc/turnserver.conf
listening-port=3478
tls-listening-port=5349
listening-ip=0.0.0.0
relay-ip=YOUR_SERVER_IP
external-ip=YOUR_PUBLIC_IP

# 认证配置
fingerprint
lt-cred-mech
user=p2p-user:p2p-password-123
realm=p2p.local

# 安全配置
no-multicast-peers
no-loopback-peers
min-port=49152
max-port=65535

# 启动服务
sudo systemctl enable coturn
sudo systemctl start coturn
```
## 目前已经配置相关服务的内容 路径：`/coturn/turnserver.conf`
```bash
#启动命令
：turnserver -c coturn/turnserver.conf -v
```

- 防火墙配置

```Bash
# 开放端口
sudo ufw allow 3478/udp  # STUN/TURN
sudo ufw allow 3478/tcp  # TURN TCP
sudo ufw allow 5349/tcp  # TURN TLS
sudo ufw allow 49152:65535/udp  # 媒体端口
```

2. Node.js 服务层（后端服务）
   1. 信令服务器 (Socket.IO)
   
   ```Javascript
    部署位置 : Node.js服务器 技术栈 : Node.js + Socket.IO + Express 
    作用 : 用户管理、房间管理、信令交换
    ```
    2. 启动服务
    ```Bash 
    # 在server目录下
    cd /Users/guohang/Desktop/Jeff/Study/P2P/server

    # 安装依赖（如果还没有cors）
    npm install cors

    # 启动服务
    node app.js

    # 或使用pm2管理
    npm install -g pm2
    pm2 start app.js --name "p2p-signaling"
    ```
3. 完整服务架构

```
┌─────────────────────────────────────────────────────────────┐
│                    服务器 1 (Linux)                         │
│  ┌─────────────────────────────────────────────────────────┐ │
│  │              STUN/TURN服务 (coturn)                     │ │
│  │  端口: 3478 (UDP/TCP), 5349 (TLS)                      │ │
│  │  作用: NAT穿透、媒体中继                                 │ │
│  └─────────────────────────────────────────────────────────┘ │
└─────────────────────────────────────────────────────────────┘
                              │
                              │ 网络连接
                              │
┌─────────────────────────────────────────────────────────────┐
│                    服务器 2 (Node.js)                       │
│  ┌─────────────────────────────────────────────────────────┐ │
│  │            信令服务器 (Socket.IO)                        │ │
│  │  端口: 3000                                             │ │
│  │  作用: 用户管理、房间管理、信令交换                        │ │
│  └─────────────────────────────────────────────────────────┘ │
│  ┌─────────────────────────────────────────────────────────┐ │
│  │            PeerJS服务器 (可选)                           │ │
│  │  端口: 9000                                             │ │
│  │  作用: PeerJS信令中继                                    │ │
│  └─────────────────────────────────────────────────────────┘ │
└─────────────────────────────────────────────────────────────┘
                              │
                              │ HTTP/WebSocket
                              │
┌─────────────────────────────────────────────────────────────┐
│                      客户端 (浏览器)                        │
│  ┌─────────────────────────────────────────────────────────┐ │
│  │              React + WebRTC应用                         │ │
│  │  端口: 8080 (开发) / 80,443 (生产)                      │ │
│  │  作用: 用户界面、媒体处理、P2P连接                        │ │
│  └─────────────────────────────────────────────────────────┘ │
└─────────────────────────────────────────────────────────────┘
```

完整的启动顺序为：
1. 启动STUN/TURN服务器
```bash 
sudo systemctl start coturn
```
2. 启动PeerJS服务器
```Bash
bash peerjs --port 9000 --key peerjs --path /myapp --host 0.0.0.0
```
3. 启动信令服务器
```Bash
cd server && node app.js
```
4. 启动前端
```Bash
cd viewer && npm start
```
5.  ### 监控和管理
- STUN/TURN状态 : sudo systemctl status coturn
- 信令服务器状态 : http://10.2.160.50:3000/api/rooms
- 用户状态 : http://10.2.160.50:3000/api/users
- 前端应用 : http://10.2.160.50:8080


### coturn 安装步骤
```
brew install coturn
# 或者从源码编译
 git clone https://github.com/coturn/coturn.git
cd coturn
./configure
make
sudo make install
```




部署须知：

## 必须开放的公网端口

### 1. **3001 端口** - 信令服务器
- **用途**：WebSocket 信令服务器，处理客户端连接和房间管理
- **协议**：HTTP/WebSocket
- **必要性**：★★★★★ 必须开放
- **说明**：前端需要连接此端口进行信令交换

### 2. **9000 端口** - PeerJS 服务器
- **用途**：PeerJS 服务器，处理 WebRTC 连接建立
- **协议**：HTTP/WebSocket
- **必要性**：★★★★★ 必须开放
- **说明**：前端 PeerJS 客户端需要连接此端口

### 3. **3478 端口** - STUN/TURN 服务器
- **用途**：COTURN 服务器，提供 NAT 穿透和中继服务
- **协议**：UDP/TCP
- **必要性**：★★★★★ 必须开放
- **说明**：WebRTC 连接需要 STUN/TURN 服务进行 NAT 穿透

### 4. **8080 端口** - 前端应用
- **用途**：前端 Web 应用服务
- **协议**：HTTP
- **必要性**：★★★★★ 必须开放
- **说明**：用户访问 Web 应用的入口

## 可选端口（根据需求）

### 5. **3000 端口** - COTURN 信令服务器
- **用途**：备用的 COTURN 信令服务器
- **协议**：HTTP/WebSocket
- **必要性**：★★☆☆☆ 可选
- **说明**：如果使用 `coturn_app.js` 则需要开放

## 防火墙配置示例

### Ubuntu/CentOS (ufw)
```bash
# 开放必要端口
sudo ufw allow 3001/tcp
sudo ufw allow 9000/tcp
sudo ufw allow 3478/udp
sudo ufw allow 3478/tcp
sudo ufw allow 8080/tcp

# 可选端口
sudo ufw allow 3000/tcp
```

### CentOS/RHEL (firewalld)
```bash
# 开放必要端口
sudo firewall-cmd --permanent --add-port=3001/tcp
sudo firewall-cmd --permanent --add-port=9000/tcp
sudo firewall-cmd --permanent --add-port=3478/udp
sudo firewall-cmd --permanent --add-port=3478/tcp
sudo firewall-cmd --permanent --add-port=8080/tcp

# 重新加载配置
sudo firewall-cmd --reload
```

### 云服务器安全组配置
如果使用阿里云、腾讯云等云服务器，需要在安全组中开放：
- **入方向规则**：
  - 3001/TCP（信令服务器）
  - 9000/TCP（PeerJS 服务器）
  - 3478/UDP（STUN 服务）
  - 3478/TCP（TURN 服务）
  - 8080/TCP（前端应用）

## 安全建议

1. **使用 HTTPS**：生产环境建议配置 SSL 证书
2. **限制访问源**：如果可能，限制特定 IP 段访问
3. **定期更新**：保持服务器和依赖包更新
4. **监控日志**：监控异常访问和连接

## 端口用途总结

| 端口 | 服务 | 协议 | 公网访问 | 说明 |
|------|------|------|----------|------|
| 3001 | 信令服务器 | TCP | ✅ 必须 | WebSocket 连接 |
| 9000 | PeerJS 服务器 | TCP | ✅ 必须 | WebRTC 信令 |
| 3478 | STUN/TURN | UDP/TCP | ✅ 必须 | NAT 穿透 |
| 8080 | 前端应用 | TCP | ✅ 必须 | Web 应用访问 |
| 3000 | COTURN 信令 | TCP | ⚠️ 可选 | 备用服务 |

**最少需要开放：3001、9000、3478、8080 这四个端口即可正常运行。**
        