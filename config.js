// 服务器配置
module.exports = {
  // 内网服务器配置
  SERVER_IP: process.env.SERVER_IP,
  SIGNAL_SERVER_PORT: process.env.SIGNAL_SERVER_PORT || 3001,
  COTURN_SERVER_PORT: process.env.COTURN_SERVER_PORT || 3000,
  PEER_SERVER_PORT: process.env.PEER_SERVER_PORT || 9000,
  STUN_TURN_PORT: process.env.STUN_TURN_PORT || 3478,
  FRONTEND_URL: process.env.FRONTEND_URL,
  
  // 公网服务器配置
  PUBLIC_SERVER_IP: process.env.PUBLIC_SERVER_IP,
  PUBLIC_STUN_TURN_PORT: process.env.PUBLIC_STUN_TURN_PORT || 2834,
  PUBLIC_FRONTEND_URL: process.env.PUBLIC_FRONTEND_URL
};