import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import type { WalkthroughConfig, WalkthroughCtx } from './types';
import { WalkthroughOverlay } from './WalkthroughOverlay';

const Ctx = createContext<WalkthroughCtx | null>(null);

export const WalkthroughProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [registered, setRegistered] = useState<WalkthroughConfig | null>(null);
  const [active, setActive] = useState<WalkthroughConfig | null>(null);
  const [nonce, setNonce] = useState(0);
  const triggerRef = useRef<HTMLElement | null>(null);

  const start = useCallback((config: WalkthroughConfig) => {
    setActive(config);
    setNonce(n => n + 1);
  }, []);
  const stop = useCallback(() => setActive(null), []);
  const register = useCallback((config: WalkthroughConfig | null) => {
    setRegistered(prev => {
      if (config === null && prev === null) return prev;
      return config;
    });
    if (config === null) setActive(null);
  }, []);
  const replay = useCallback(() => {
    if (registered) {
      setActive(registered);
      setNonce(n => n + 1);
    }
  }, [registered]);

  const value: WalkthroughCtx & { _setTrigger: (el: HTMLElement | null) => void } = {
    start,
    stop,
    registered,
    register,
    replay,
    available: !!registered,
    _setTrigger: (el) => { triggerRef.current = el; },
  };

  return (
    <Ctx.Provider value={value}>
      {children}
      {active && (
        <WalkthroughOverlay
          key={`${active.id}-${nonce}`}
          config={active}
          onClose={stop}
          triggerRef={triggerRef}
        />
      )}
    </Ctx.Provider>
  );
};

const NOOP_CTX: WalkthroughCtx & { _setTrigger: (el: HTMLElement | null) => void } = {
  start: () => {},
  stop: () => {},
  registered: null,
  register: () => {},
  replay: () => {},
  available: false,
  _setTrigger: () => {},
};

export function useWalkthroughContext(): WalkthroughCtx & { _setTrigger: (el: HTMLElement | null) => void } {
  const ctx = useContext(Ctx);
  return (ctx ?? NOOP_CTX) as any;
}

export function useWalkthrough(config: WalkthroughConfig | null): void {
  const { register } = useWalkthroughContext();
  useEffect(() => {
    register(config);
    return () => register(null);
  }, [config, register]);
}
