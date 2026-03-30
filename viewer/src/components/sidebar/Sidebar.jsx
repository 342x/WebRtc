import { observer } from "mobx-react-lite";
import React, { Component } from "react";
import Styles from "./index.less";
import p2pStore from "../../stores/P2PStore";

const SideBar = observer(() => {
      /**
       * 处理加入房间
       */
      const handleJoinRoom = () => {
        p2pStore.joinRoom(p2pStore.currentRoomId);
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
  return (
    <div className={Styles.sidebar}>
      <div
        className={`${Styles.status} ${
          p2pStore.isConnected ? Styles.connected : ""
        }`}
      >
        {p2pStore.isConnected ? "🟢" : "🔴"} {p2pStore.connectionStatus}
      </div>
      {p2pStore.error && (
        <div className={Styles.error_message}>
          ❌ {p2pStore.error}
          <button onClick={() => p2pStore.clearError()}>✕</button>
        </div>
      )}
      <div className={Styles.control_group}>
        <h3>用户设置</h3>
        <input
          type="text"
          value={p2pStore.userName}
          placeholder="输入用户ID"
          disabled={true}
        />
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
          onChange={(e) => (p2pStore.currentRoomId = e.target.value)}
          placeholder="输入房间ID"
          disabled={p2pStore.isConnected && p2pStore.currentRoomId}
        />
        <button onClick={handleConnect} disabled={p2pStore.isConnected}>
          连接服务器
        </button>
        <button
          onClick={handleJoinRoom}
          disabled={!p2pStore.isConnected || !p2pStore.currentRoomId}
        >
          加入房间
        </button>
      </div>
    </div>
  );
});

export default SideBar;