'use client';

import { forwardRef, useImperativeHandle, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import type { RoomClient } from '@/lib/room';
import { IconClose, IconEnter } from './Icons';

export type RemoteKeyboardHandle = { open: () => void };

const RemoteKeyboard = forwardRef<RemoteKeyboardHandle, { client: RoomClient }>(function RemoteKeyboard({ client }, ref) {
  const [open, setOpen] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const prev = useRef('');

  useImperativeHandle(ref, () => ({
    open: () => { input.current?.focus(); setOpen(true); },
  }));

  const reset = () => {
    prev.current = '';
    if (input.current) input.current.value = '';
  };

  const onInput = () => {
    const v = input.current?.value ?? '';
    const p = prev.current;
    let i = 0;
    while (i < p.length && i < v.length && p[i] === v[i]) i++;
    const del = p.length - i;
    const ins = v.slice(i);
    if (del) client.send({ t: 'key', k: 'Backspace', n: del });
    if (ins) client.send({ t: 'type', text: ins });
    prev.current = v;
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && !input.current?.value) client.send({ t: 'key', k: 'Backspace', n: 1 });
  };

  const enter = (e?: FormEvent) => {
    e?.preventDefault();
    client.send({ t: 'key', k: 'Enter' });
    reset();
  };

  const close = () => {
    input.current?.blur();
    setOpen(false);
    reset();
  };

  const keepFocus = (e: React.PointerEvent) => e.preventDefault();

  return (
    <form className={`rkb${open ? ' open' : ''}`} onSubmit={enter} aria-hidden={!open}>
      <input
        ref={input}
        aria-label="Escribir en el navegador"
        autoComplete="off"
        autoCapitalize="off"
        spellCheck={false}
        enterKeyHint="enter"
        onInput={onInput}
        onKeyDown={onKeyDown}
        onBlur={() => { setOpen(false); reset(); }}
        tabIndex={open ? 0 : -1}
      />
      <button type="submit" className="icon" onPointerDown={keepFocus} aria-label="Enter" title="Enter"><IconEnter /></button>
      <button type="button" className="icon" onPointerDown={keepFocus} onClick={close} aria-label="Cerrar teclado" title="Cerrar teclado"><IconClose /></button>
    </form>
  );
});

export default RemoteKeyboard;
