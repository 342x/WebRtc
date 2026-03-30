import { makeAutoObservable } from 'mobx';

class AppStore {
  count = 0;
  message = 'Hello from MobX!';

  constructor() {
    makeAutoObservable(this);
  }

  increment() {
    this.count++;
  }

  decrement() {
    this.count--;
  }

  setMessage(newMessage) {
    this.message = newMessage;
  }
}

export default new AppStore();