type ToastFn = (msg: string) => void;
let toastFn: ToastFn = () => {};
export const setToastHandler = (fn: ToastFn) => { toastFn = fn; };
export const toast = (msg: string) => toastFn(msg);

export const store = {
  get(k: string): string | null {
    try { return localStorage.getItem(k); } catch { return null; }
  },
  set(k: string, v: string | null) {
    try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch {}
  },
};

export const vibrate = (p: number | number[]) => {
  try { navigator.vibrate?.(p); } catch {}
};

export function loadScript(src: string): Promise<void> {
  return new Promise((res, rej) => {
    const s = document.createElement('script');
    s.src = src;
    s.onload = () => res();
    s.onerror = rej;
    document.head.append(s);
  });
}
