class GameNotifier {
  constructor() {
    this.socket = null;
    this.handlers = [];
    this.queue = [];
    this.connect();
  }

  connect() {
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const url = `${protocol}//${window.location.host}/ws`;
    this.socket = new WebSocket(url);

    this.socket.onopen = () => {
      while (this.queue.length > 0) {
        this.socket.send(this.queue.shift());
      }
    };

    this.socket.onmessage = async (event) => {
      try {
        const raw = typeof event.data === 'string' ? event.data : await event.data.text();
        const parsed = JSON.parse(raw);
        this.handlers.forEach((handler) => handler(parsed));
      } catch (err) {
        console.error('Failed to parse WebSocket message:', err);
      }
    };

    this.socket.onclose = () => {
      setTimeout(() => this.connect(), 2000);
    };
  }

  broadcast(payload) {
    const serialized = JSON.stringify(payload);
    if (this.socket && this.socket.readyState === WebSocket.OPEN) {
      this.socket.send(serialized);
    } else {
      this.queue.push(serialized);
    }
  }

  addHandler(handler) {
    this.handlers.push(handler);
  }

  removeHandler(handler) {
    this.handlers = this.handlers.filter((h) => h !== handler);
  }
}

export const gameNotifier = new GameNotifier();