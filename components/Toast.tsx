'use client';

import { useEffect, useRef, useState } from 'react';
import { setToastHandler } from '@/lib/ui';

export default function Toast() {
  const [msg, setMsg] = useState('');
  const [show, setShow] = useState(false);
  const t = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => {
    setToastHandler((m) => {
      setMsg(m);
      setShow(true);
      clearTimeout(t.current);
      t.current = setTimeout(() => setShow(false), 2800);
    });
  }, []);

  return <div className={`toast${show ? ' show' : ''}`} role="status">{msg}</div>;
}
