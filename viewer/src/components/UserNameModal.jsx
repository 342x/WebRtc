import React, { useState } from 'react';
import { observer } from 'mobx-react-lite';
import './UserNameModal.less';

const UserNameModal = observer(({ onSubmit }) => {
  const [name, setName] = useState('');

  const handleSubmit = (e) => {
    e.preventDefault();
    if (name.trim()) {
      onSubmit(name.trim());
    }
  };

  return (
    <div className="user-name-modal-overlay">
      <div className="user-name-modal">
        <h2>设置您的名称</h2>
        <p>请输入您的名称，这将用于其他用户识别您</p>
        <form onSubmit={handleSubmit}>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="请输入您的名称"
            maxLength={20}
            autoFocus
          />
          <div className="modal-buttons">
            <button type="submit" disabled={!name.trim()}>
              确认
            </button>
          </div>
        </form>
      </div>
    </div>
  );
});

export default UserNameModal;