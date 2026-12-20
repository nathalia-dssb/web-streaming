export type Msg = { t: string; [k: string]: any };
export type ConnStatus = 'connecting' | 'open' | 'waiting' | 'closed';

export function browserUrl(): string {
  const env = process.env.NEXT_PUBLIC_BROWSER_URL;
  if (env) return env.replace(/\/$/, '');
  return `${location.protocol}//b.${location.host}`;
}

export function wsUrl(): string {
  const env = process.env.NEXT_PUBLIC_WS_URL;
  if (env) return env;
  return `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`;
}

export class RoomClient {
  private ws: WebSocket | null = null;
  private listeners = new Set<(m: Msg) => void>();
  private retry = 0;
  private stopped = false;
  private final = false;
  private retryT: ReturnType<typeof setTimeout> | undefined;
  status: ConnStatus = 'connecting';

  constructor(
    private url: string,
    public name: string,
    public cid: string,
    private code: string,
  ) {}

  on(fn: (m: Msg) => void) {
    this.listeners.add(fn);
    return () => void this.listeners.delete(fn);
  }

  private emit(m: Msg) {
    this.listeners.forEach((fn) => fn(m));
  }

  private setStatus(s: ConnStatus) {
    this.status = s;
    this.emit({ t: '_status', s });
  }

  send(m: Msg) {
    if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(m));
  }

  connect() {
    if (this.final) return;
    this.stopped = false;
    clearTimeout(this.retryT);
    this.setStatus('connecting');
    const ws = new WebSocket(this.url);
    this.ws = ws;

    ws.onopen = () => {
      this.retry = 0;
      this.send({ t: 'join', name: this.name, cid: this.cid, code: this.code });
    };

    ws.onmessage = (e) => {
      let m: Msg;
      try { m = JSON.parse(e.data); } catch { return; }
      if (m.t === 'welcome') this.setStatus('open');
      if (m.t === 'waiting' || m.t === 'closed') this.setStatus('waiting');
      if (m.t === 'full' || m.t === 'denied' || m.t === 'replaced') this.final = this.stopped = true;
      this.emit(m);
    };

    ws.onclose = () => {
      if (ws !== this.ws) return;
      this.setStatus('closed');
      if (this.stopped) return;
      const delay = Math.min(1000 * 2 ** this.retry++, 8000);
      this.retryT = setTimeout(() => this.connect(), delay);
    };
  }

  wake() {
    if (this.stopped) return;
    const s = this.ws?.readyState;
    if (s !== WebSocket.OPEN && s !== WebSocket.CONNECTING) this.connect();
  }

  close() {
    this.stopped = true;
    clearTimeout(this.retryT);
    const ws = this.ws;
    this.ws = null;
    ws?.close();
  }
}
