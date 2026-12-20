'use client';

import { useEffect, useRef, useState } from 'react';
import { RoomClient, wsUrl, type ConnStatus, type Msg } from '@/lib/room';
import { toast } from '@/lib/ui';
import BrowserView from './BrowserView';
import Chat from './Chat';
import { IconKeyboard, IconLogout, IconShare } from './Icons';
import RemoteKeyboard, { type RemoteKeyboardHandle } from './RemoteKeyboard';

export default function Room({ name, code, cid, onLeave, onBadCode }: {
  name: string;
  code: string;
  cid: string;
  onLeave: () => void;
  onBadCode: () => void;
}) {
  const [client] = useState(() => new RoomClient(wsUrl(), name, cid, code));
  const [status, setStatus] = useState<ConnStatus>('connecting');
  const [open, setOpen] = useState(false);
  const [invite, setInvite] = useState<string | null>(null);
  const [peer, setPeer] = useState<{ name: string } | null>(null);
  const [touch, setTouch] = useState(false);
  const kb = useRef<RemoteKeyboardHandle>(null);
  const cb = useRef({ onLeave, onBadCode });
  cb.current = { onLeave, onBadCode };

  useEffect(() => { setTouch(matchMedia('(pointer: coarse)').matches); }, []);

  useEffect(() => {
    const off = client.on((m: Msg) => {
      switch (m.t) {
        case '_status': setStatus(m.s); break;
        case 'welcome':
          setOpen(true);
          setInvite(m.invite ?? null);
          setPeer(m.peers[0] ?? null);
          break;
        case 'waiting': setOpen(false); setPeer(null); break;
        case 'closed': setOpen(false); setPeer(null); toast('La sesión se cerró'); break;
        case 'peer': setPeer(m.on ? { name: m.name } : null); break;
        case 'denied': toast('Código incorrecto'); cb.current.onBadCode(); break;
        case 'full': toast('Ya hay dos personas conectadas'); cb.current.onLeave(); break;
        case 'replaced': toast('Abriste la sesión en otro dispositivo'); cb.current.onLeave(); break;
      }
    });
    client.connect();

    const onVis = () => { if (document.visibilityState === 'visible') { client.wake(); keepAwake(); } };
    document.addEventListener('visibilitychange', onVis);
    keepAwake();
    return () => { off(); client.close(); document.removeEventListener('visibilitychange', onVis); };
  }, [client]);

  const share = async () => {
    if (!invite) return;
    const url = `${location.origin}/#k=${encodeURIComponent(invite)}`;
    try {
      if (navigator.share) await navigator.share({ title: 'Watch Party', url });
      else { await navigator.clipboard.writeText(url); toast('Enlace copiado'); }
    } catch {}
  };

  const leave = () => {
    client.send({ t: 'close' });
    setTimeout(onLeave, 50);
  };

  const together = open && status === 'open' && peer;

  return (
    <>
      <header className="bar">
        <span className="status">
          <i className={`dot ${together ? 'ok' : 'wait'}`} />
          {together && <span>{peer.name}</span>}
        </span>
        <div className="bar-actions">
          {touch && open && (
            <button className="icon" onClick={() => kb.current?.open()} aria-label="Teclado" title="Teclado"><IconKeyboard /></button>
          )}
          {invite && (
            <button className="icon" onClick={share} aria-label="Invitar" title="Invitar"><IconShare /></button>
          )}
          <button className="icon" onClick={leave} aria-label="Salir" title="Salir"><IconLogout /></button>
        </div>
        <RemoteKeyboard ref={kb} client={client} />
      </header>

      <main className="room">
        <BrowserView client={client} open={open} />
        <Chat client={client} />
      </main>
    </>
  );
}

async function keepAwake() {
  try {
    if (document.visibilityState === 'visible' && 'wakeLock' in navigator) await navigator.wakeLock.request('screen');
  } catch {}
}
