'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import type { RoomClient } from '@/lib/room';
import { toast } from '@/lib/ui';
import { IconSend } from './Icons';

type Line = { id: number; kind: 'me' | 'them' | 'sys'; text: string; name?: string };
let seq = 0;

export default function Chat({ client }: { client: RoomClient }) {
  const [lines, setLines] = useState<Line[]>([]);
  const [text, setText] = useState('');
  const [hasPeer, setHasPeer] = useState(false);
  const listRef = useRef<HTMLUListElement>(null);

  const add = (l: Omit<Line, 'id'>) => setLines((ls) => [...ls.slice(-199), { ...l, id: ++seq }]);
  const sys = (t: string) => add({ kind: 'sys', text: t });

  useEffect(() => {
    return client.on((m) => {
      const who = m.name || 'Tu pareja';
      switch (m.t) {
        case 'welcome': setHasPeer(m.peers.length > 0); break;
        case 'peer':
          setHasPeer(m.on);
          sys(m.on ? `${who} se unió` : `${who} salió`);
          break;
        case 'chat': add({ kind: 'them', text: m.text, name: m.name }); break;
      }
    });
  }, [client]);

  useEffect(() => {
    const ul = listRef.current;
    if (ul) ul.scrollTop = ul.scrollHeight;
  }, [lines]);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const v = text.trim();
    if (!v) return;
    if (!hasPeer) return toast('Tu pareja aún no está en la sala');
    client.send({ t: 'chat', text: v });
    add({ kind: 'me', text: v });
    setText('');
  };

  return (
    <section className="chat">
      <ul ref={listRef} className="msgs" aria-live="polite">
        {lines.map((l) => (
          <li key={l.id} className={l.kind === 'them' ? '' : l.kind}>
            {l.kind === 'them' && l.name && <span className="who">{l.name}</span>}
            {l.text}
          </li>
        ))}
      </ul>
      <form className="row chat-in" onSubmit={submit}>
        <input
          aria-label="Mensaje"
          autoComplete="off"
          maxLength={500}
          enterKeyHint="send"
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
        <button className="icon" aria-label="Enviar" title="Enviar"><IconSend /></button>
      </form>
    </section>
  );
}
