import React from 'react';
import { observer } from 'mobx-react-lite';
import './InviteModal.less';

const InviteModal = observer(({ invite, onAccept, onReject }) => {
  if (!invite) return null;

  return (
    <div className="invite-modal-overlay">
      <div className="invite-modal">
        <h3>技术支持请求</h3>
        <p>收到来自 <strong>{invite.fromUserName}</strong> 的技术支持请求</p>
        <p>对方希望向您共享屏幕以提供技术支持</p>
        <div className="modal-buttons">
          <button 
            className="accept-btn" 
            onClick={() => onAccept(invite.fromUserId)}
          >
            同意
          </button>
          <button 
            className="reject-btn" 
            onClick={() => onReject(invite.fromUserId)}
          >
            拒绝
          </button>
        </div>
      </div>
    </div>
  );
});

export default InviteModal;