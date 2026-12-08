import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from 'react';
import { DomainError } from '../data';

type Notify = (text: string, kind?: 'info' | 'err') => void;
const Ctx = createContext<{ notify: Notify; run: <T>(fn: () => Promise<T>) => Promise<T | undefined> }>(null!);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [msg, setMsg] = useState<{ text: string; kind: 'info' | 'err' } | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const notify = useCallback<Notify>((text, kind = 'info') => {
    setMsg({ text, kind });
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setMsg(null), 3500);
  }, []);
  const run = useCallback(
    async <T,>(fn: () => Promise<T>) => {
      try {
        return await fn();
      } catch (e) {
        console.error(e);
        notify(e instanceof DomainError ? e.message : 'Něco se nepovedlo. Zkuste to znovu.', 'err');
        return undefined;
      }
    },
    [notify],
  );
  return (
    <Ctx.Provider value={{ notify, run }}>
      {children}
      <div aria-live="polite" role="status">
        {msg && <div className={`toast ${msg.kind === 'err' ? 'err' : ''}`}>{msg.text}</div>}
      </div>
    </Ctx.Provider>
  );
}

export const useToast = () => useContext(Ctx);
