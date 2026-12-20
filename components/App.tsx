'use client';

import { useEffect, useState } from 'react';
import Home from './Home';
import Room from './Room';
import Toast from './Toast';
import { store } from '@/lib/ui';

type Session = { name: string; key: string };

function getCid() {
  let cid = store.get('cid');
  if (!cid) {
    cid = crypto.randomUUID();
    store.set('cid', cid);
  }
  return cid;
}

export default function App() {
  const [ready, setReady] = useState(false);
  const [cid, setCid] = useState('');
  const [name, setName] = useState('');
  const [key, setKey] = useState('');
  const [session, setSession] = useState<Session | null>(null);

  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const root = document.documentElement;
    const update = () => {
      const bottom = vv.offsetTop + vv.height;
      root.style.setProperty('--vvb', `${bottom}px`);
      root.classList.toggle('kb-open', window.innerHeight - vv.height > 120);
    };
    update();
    vv.addEventListener('resize', update);
    vv.addEventListener('scroll', update);
    return () => { vv.removeEventListener('resize', update); vv.removeEventListener('scroll', update); };
  }, []);

  useEffect(() => {
    setCid(getCid());
    const n = store.get('name') || '';
    let k = store.get('key') || '';
    const fromHash = new URLSearchParams(location.hash.slice(1)).get('k');
    if (fromHash) {
      k = fromHash;
      store.set('key', k);
      history.replaceState(null, '', location.pathname);
    }
    setName(n);
    setKey(k);
    if (n && k && store.get('in') === '1') setSession({ name: n, key: k });
    setReady(true);

    if ('serviceWorker' in navigator) {
      if (process.env.NODE_ENV === 'production') {
        navigator.serviceWorker.register('/sw.js').catch(() => {});
      } else {
        navigator.serviceWorker.getRegistrations().then((rs) => rs.forEach((r) => r.unregister()));
        caches?.keys().then((ks) => ks.forEach((k) => caches.delete(k)));
      }
    }
  }, []);

  const enter = (n: string, k: string) => {
    store.set('name', n);
    store.set('key', k);
    store.set('in', '1');
    setName(n);
    setKey(k);
    setSession({ name: n, key: k });
  };

  const leave = () => {
    store.set('in', null);
    setSession(null);
  };

  const forgetKey = () => {
    store.set('key', null);
    store.set('in', null);
    setKey('');
    setSession(null);
  };

  if (!ready) return <Toast />;
  return (
    <>
      {session ? (
        <Room name={session.name} code={session.key} cid={cid} onLeave={leave} onBadCode={forgetKey} />
      ) : (
        <Home name={name} roomKey={key} onEnter={enter} />
      )}
      <Toast />
    </>
  );
}
