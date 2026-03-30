Trae

# 服务器上完整的 Nginx 配置步骤
## 第一步：安装 Nginx
### Ubuntu/Debian 系统
### CentOS/RHEL 系统
## 第二步：检查 Nginx 状态
## 第三步：配置防火墙
### Ubuntu (ufw)
### CentOS (firewalld)
## 第四步：上传项目文件
## 第五步：安装 Node.js 和依赖
## 第六步：创建 Nginx 配置文件
配置文件内容：

## 第七步：启用配置
## 第八步：配置环境变量
环境变量内容：

## 第九步：启动后端服务
### 使用 PM2 管理进程（推荐）
### 或者使用 systemd 服务
服务文件内容：

## 第十步：启动 COTURN 服务
## 第十一步：开放必要端口
## 第十二步：测试部署
## 第十三步：访问应用
在浏览器中访问： http://你的服务器IP

## 故障排除
### 常见问题检查
```
# 检查 Nginx 错误日志
sudo tail -f /var/log/nginx/error.log

# 检查应用日志
pm2 logs p2p-signal-server
# 或者
sudo journalctl -u p2p-app -f

# 检查端口占用
sudo lsof -i :80
sudo lsof -i :3001
sudo lsof -i :9000

# 重启所有服务
sudo systemctl restart nginx
pm2 restart all
# 或者
sudo systemctl restart p2p-app
sudo systemctl restart coturn
```
### 权限问题
```
# 确保文件权限正确
sudo chown -R www-data:www-data /var/www/p2p
sudo chmod -R 755 /var/www/p2p
```
完成以上步骤后，你的 P2P 应用就应该可以通过 http://你的服务器IP 正常访问了！
## 配置内容
```
# HTTPS server on port 8361
server {
    listen 8361 ssl;
    server_name 10.2.112.180;

    # SSL configuration
    ssl_certificate /etc/nginx/ssl/p2p-app.crt;
    ssl_certificate_key /etc/nginx/ssl/p2p-app.key;
    ssl_protocols TLSv1.2 TLSv1.3;
    ssl_ciphers ECDHE-RSA-AES128-GCM-SHA256:ECDHE-RSA-AES256-GCM-SHA384:ECDHE-RSA-AES128-SHA256:ECDHE-RSA-AES256-SHA384;
    ssl_prefer_server_ciphers on;
    ssl_session_cache shared:SSL:10m;
    ssl_session_timeout 10m;

    # 添加CSP头部 - 更新为HTTPS
    add_header Content-Security-Policy "default-src 'self' http: https: data: blob: 'unsafe-inline'; connect-src 'self' ws: wss: http: https: wss://10.2.112.180:8361 wss://10.2.112.180:3001";
    
    # 前端静态文件服务
    location / {
        root /home/yizhun/p2p/viewer;
        index index.html;
        try_files $uri $uri/ /index.html;
        
        # 添加缓存控制
        location ~* \.(js|css|png|jpg|jpeg|gif|ico|svg)$ {
            expires 1y;
            add_header Cache-Control "public, immutable";
        }
    }
    
    # 信令服务器 API 代理 (端口 3001)
    location /api/ {
        proxy_pass http://127.0.0.1:3001/;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_cache_bypass $http_upgrade;
    }
    
    # Socket.IO 连接代理 (端口 3001)
    location /socket.io/ {
        proxy_pass http://127.0.0.1:3001;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
    
    # PeerJS 服务器代理 (端口 9000)
    location /peerjs/ {
        proxy_pass http://127.0.0.1:9000/;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_cache_bypass $http_upgrade;
    }
    
    # COTURN 信令服务器代理 (端口 3000，可选)
    location /coturn/ {
        proxy_pass http://127.0.0.1:3000/;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
    
    # 安全头设置
    add_header X-Frame-Options "SAMEORIGIN" always;
    add_header X-XSS-Protection "1; mode=block" always;
    add_header X-Content-Type-Options "nosniff" always;
    add_header Referrer-Policy "no-referrer-when-downgrade" always;
    add_header Strict-Transport-Security "max-age=31536000; includeSubDomains" always;
}

# WebSocket proxy server for direct 3001 connections
server {
    listen 3001 ssl;
    server_name 10.2.112.180;

    # SSL configuration
    ssl_certificate /etc/nginx/ssl/p2p-app.crt;
    ssl_certificate_key /etc/nginx/ssl/p2p-app.key;
    ssl_protocols TLSv1.2 TLSv1.3;
    ssl_ciphers ECDHE-RSA-AES128-GCM-SHA256:ECDHE-RSA-AES256-GCM-SHA384:ECDHE-RSA-AES128-SHA256:ECDHE-RSA-AES256-SHA384;
    ssl_prefer_server_ciphers on;
    ssl_session_cache shared:SSL:10m;
    ssl_session_timeout 10m;

    # Proxy all requests to the backend Socket.IO server
    location / {
        proxy_pass http://127.0.0.1:3001;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_read_timeout 86400;
    }
}
```
### 设置 Nginx 配置
# 1. 复制配置文件到 nginx 配置目录
sudo cp /Users/guohang/Desktop/Jeff/Study/P2P/nginx.conf /etc/nginx/sites-available/p2p-app

# 2. 创建软链接启用配置
sudo ln -s /etc/nginx/sites-available/p2p-app /etc/nginx/sites-enabled/

# 3. 删除默认配置（如果存在）
sudo rm -f /etc/nginx/sites-enabled/default

# 4. 测试配置
sudo nginx -t

# 5. 重启 nginx
sudo systemctl restart nginx