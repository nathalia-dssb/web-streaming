'use client';

import { useEffect, useState } from 'react';
import { browserUrl, type RoomClient } from '@/lib/room';
import { IconRefresh } from './Icons';

type Phase = { s: 'idle' } | { s: 'loading' } | { s: 'ready'; src: string } | { s: 'error' };

export default function BrowserView({ client, open }: { client: RoomClient; open: boolean }) {
  const [phase, setPhase] = useState<Phase>({ s: 'idle' });

  useEffect(() => client.on((m) => {
    if (m.t !== 'browser') return;
    if (m.error || !m.token) return setPhase({ s: 'error' });
    setPhase({ s: 'ready', src: `${browserUrl()}/?${new URLSearchParams({ token: m.token, cast: '1' })}` });
  }), [client]);

  useEffect(() => {
    if (!open) return setPhase({ s: 'idle' });
    setPhase((p) => (p.s === 'ready' ? p : { s: 'loading' }));
  }, [open]);

  useEffect(() => {
    if (phase.s === 'loading') client.send({ t: 'browser' });
  }, [phase.s, client]);

  return (
    <section className="screen">
      {phase.s === 'ready' && (
        <iframe
          src={phase.src}
          title="Navegador compartido"
          allow="autoplay; fullscreen; clipboard-read; clipboard-write; encrypted-media"
        />
      )}
      {phase.s === 'idle' && <div className="empty"><p>Sala cerrada</p></div>}
      {phase.s === 'error' && (
        <div className="empty">
          <button className="icon" onClick={() => setPhase({ s: 'loading' })} aria-label="Reintentar" title="Reintentar">
            <IconRefresh />
          </button>
        </div>
      )}
    </section>
  );
}
