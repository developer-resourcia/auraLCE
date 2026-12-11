import React, { createContext, useContext, useEffect, useState } from 'react';

interface OnlineStatusCtx {
  online: boolean;
  setOnline: (v: boolean) => void;
}

const Ctx = createContext<OnlineStatusCtx | null>(null);

export const OnlineStatusProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [online, setOnline] = useState(true);

  useEffect(() => {
    const goOnline  = () => setOnline(true);
    const goOffline = () => setOnline(false);
    window.addEventListener('online',  goOnline);
    window.addEventListener('offline', goOffline);
    return () => {
      window.removeEventListener('online',  goOnline);
      window.removeEventListener('offline', goOffline);
    };
  }, []);

  return <Ctx.Provider value={{ online, setOnline }}>{children}</Ctx.Provider>;
};

const NOOP: OnlineStatusCtx = { online: true, setOnline: () => {} };

export function useOnlineStatus(): OnlineStatusCtx {
  return useContext(Ctx) ?? NOOP;
}
