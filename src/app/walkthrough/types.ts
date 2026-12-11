import type { LucideIcon } from 'lucide-react';

export interface WalkthroughStep {
  selector: string;
  icon: LucideIcon;
  title: string;
  body: string;
  center?: boolean;
}

export interface WalkthroughConfig {
  id: string;
  steps: WalkthroughStep[];
}

export interface WalkthroughCtx {
  start: (config: WalkthroughConfig) => void;
  stop: () => void;
  registered: WalkthroughConfig | null;
  register: (config: WalkthroughConfig | null) => void;
  replay: () => void;
  available: boolean;
}
