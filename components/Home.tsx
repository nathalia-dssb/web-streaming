'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { toast } from '@/lib/ui';
import { IconArrowRight, IconDownload } from './Icons';

type InstallEvent = Event & { prompt: () => Promise<void> };

export default function Home({ name, roomKey, onEnter }: {
  name: string;
  roomKey: string;
  onEnter: (name: string, key: string) => void;
}) {
  const [n, setN] = useState(name);
  const [k, setK] = useState(roomKey);
  const [install, setInstall] = useState<InstallEvent | null>(null);

  useEffect(() => {
    const h = (e: Event) => { e.preventDefault(); setInstall(e as InstallEvent); };
    addEventListener('beforeinstallprompt', h);
    return () => removeEventListener('beforeinstallprompt', h);
  }, []);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const nn = n.trim();
    if (!nn) return toast('Escribe tu nombre');
    if (!k) return toast('Falta la clave');
    onEnter(nn, k);
  };

  return (
    <>
      {install && (
        <header className="bar">
          <div className="bar-actions">
            <button className="icon" onClick={() => { install.prompt(); setInstall(null); }} aria-label="Instalar" title="Instalar">
              <IconDownload />
            </button>
          </div>
        </header>
      )}

      <main className="home">
        <form className="home-form" onSubmit={submit}>
          <label className="field">
            <span>Name</span>
            <input value={n} maxLength={24} autoComplete="nickname" onChange={(e) => setN(e.target.value)} />
          </label>

          {!roomKey && (
            <label className="field">
              <span>Code</span>
              <input type="password" value={k} autoComplete="current-password" onChange={(e) => setK(e.target.value)} />
            </label>
          )}

          <button className="primary icon end" aria-label="Entrar" title="Entrar"><IconArrowRight /></button>
        </form>
      </main>
    </>
  );
}
