import React from 'react';
import { observer } from 'mobx-react-lite';
import appStore from '../stores/AppStore';
import './Counter.less';

const Counter = observer(() => {
  return (
    <div className="counter">
      <h2>{appStore.message}</h2>
      <div className="counter-display">
        <span className="count">{appStore.count}</span>
      </div>
      <div className="counter-buttons">
        <button onClick={() => appStore.decrement()}>-</button>
        <button onClick={() => appStore.increment()}>+</button>
      </div>
      <input 
        type="text" 
        value={appStore.message}
        onChange={(e) => appStore.setMessage(e.target.value)}
        placeholder="输入消息"
      />
    </div>
  );
});

export default Counter;