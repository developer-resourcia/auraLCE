import React, { createContext, useContext } from 'react';
import { ArrowLeftRight, Bot, Cpu } from 'lucide-react';

/**
 * `aura` = AI output, `forge-bot` = system replies, `mediator` = output relayed on the teacher's
 * behalf (choice clicks, approvals, inline submissions) and the input bubbles the system builds
 * for the teacher to fill in, `user` = typed by the teacher.
 */
export type AuraMessageSenderKind = 'aura' | 'forge-bot' | 'mediator' | 'user';

/** Who a chat bubble belongs to, as needed to draw their profile picture. */
export interface AuraMessageAvatarIdentity {
  kind: AuraMessageSenderKind;
  /** Display name: `Aura`, `Forge Bot`, or the signed-in teacher's profile name. */
  name: string;
  /** Initials rendered in the user profile picture. */
  initials?: string;
  /** Tailwind gradient stops matching the user's app avatar, e.g. `from-sky-500 to-sky-600`. */
  avatarGradient?: string;
}

/** Aura, Forge Bot, or Mediator identity shown in the header above each of their bubbles. */
export interface AuraMessageSender extends AuraMessageAvatarIdentity {
  kind: 'aura' | 'forge-bot' | 'mediator';
  /** Recorded generation time; instant system bubbles use 0. */
  seconds: number;
  /** Optional clock time shown in the header. */
  time?: string | null;
  /** True while the seconds value is a live counter. */
  live?: boolean;
}

const AuraMessageSenderContext = createContext<AuraMessageSender | null>(null);

/** Chat rows provide their sender once; every bubble frame inside the row repeats it. */
export const AuraMessageSenderProvider = AuraMessageSenderContext.Provider;

export const useAuraMessageSender = (): AuraMessageSender | null =>
  useContext(AuraMessageSenderContext);

export function normalizeBubbleSeconds(rawSeconds: number | null | undefined): number {
  return typeof rawSeconds === 'number' && Number.isFinite(rawSeconds)
    ? Math.max(0, Math.round(rawSeconds))
    : 0;
}

/** Compact bubble duration: `0s`, `42s`, `1m 5s`, `2h 4m`, `3d`. */
export function formatBubbleSeconds(rawSeconds: number | null | undefined): string {
  const total = normalizeBubbleSeconds(rawSeconds);
  if (total < 60) return `${total}s`;
  if (total < 3600) {
    const minutes = Math.floor(total / 60);
    const seconds = total % 60;
    return seconds ? `${minutes}m ${seconds}s` : `${minutes}m`;
  }
  if (total < 86400) {
    const hours = Math.floor(total / 3600);
    const minutes = Math.floor((total % 3600) / 60);
    return minutes ? `${hours}h ${minutes}m` : `${hours}h`;
  }
  return `${Math.floor(total / 86400)}d`;
}

function describeBubbleSeconds(sender: AuraMessageSender): string {
  const total = normalizeBubbleSeconds(sender.seconds);
  const unit = `${total} second${total === 1 ? '' : 's'}`;
  if (sender.kind === 'mediator') return `${sender.name} relayed this in ${unit}`;
  return sender.live ? `${sender.name} has worked for ${unit}` : `${sender.name} worked for ${unit}`;
}

const HEADER_BADGE_CLASSES =
  'inline-flex shrink-0 items-center rounded-full border border-white/15 bg-transparent px-2 py-0.5 text-[10.5px] leading-4 tabular-nums text-slate-400';

export const AuraMessageAvatar: React.FC<{ sender: AuraMessageAvatarIdentity; className?: string }> = ({
  sender,
  className = '',
}) => {
  const baseClasses = `grid h-7 w-7 shrink-0 place-items-center rounded-full text-white${
    className ? ` ${className}` : ''
  }`;
  if (sender.kind === 'user') {
    return (
      <span
        role="img"
        aria-label={`${sender.name} profile picture`}
        data-engine-message-avatar="user"
        className={`${baseClasses} bg-gradient-to-br ${sender.avatarGradient || 'from-indigo-500 to-indigo-600'}`}
      >
        <span aria-hidden="true" className="select-none text-[10.5px] font-bold leading-none">
          {sender.initials || sender.name.charAt(0).toUpperCase() || '?'}
        </span>
      </span>
    );
  }
  const systemAvatar =
    sender.kind === 'forge-bot'
      ? { tone: 'bg-slate-700 ring-1 ring-white/15', icon: <Bot size={14} aria-hidden="true" /> }
      : sender.kind === 'mediator'
        ? {
            tone: 'bg-gradient-to-br from-violet-500 to-indigo-600',
            icon: <ArrowLeftRight size={14} aria-hidden="true" />,
          }
        : { tone: 'bg-gradient-to-br from-cyan-500 to-sky-600', icon: <Cpu size={14} aria-hidden="true" /> };
  return (
    <span
      role="img"
      aria-label={`${sender.name} profile picture`}
      data-engine-message-avatar={sender.kind}
      className={`${baseClasses} ${systemAvatar.tone}`}
    >
      {systemAvatar.icon}
    </span>
  );
};

/** Name, seconds, and time row rendered above (outside) an Aura, Forge Bot, or Mediator bubble. */
const AuraMessageHeader: React.FC<{ sender: AuraMessageSender }> = ({ sender }) => {
  const secondsDescription = describeBubbleSeconds(sender);
  return (
    <div data-engine-message-header={sender.kind} className="mb-1 flex min-h-5 items-center gap-2">
      <span
        data-engine-message-sender-name
        className="min-w-0 truncate text-xs font-semibold text-slate-200"
      >
        {sender.name}
      </span>
      <span
        data-engine-message-seconds
        title={secondsDescription}
        aria-label={secondsDescription}
        className={HEADER_BADGE_CLASSES}
      >
        {formatBubbleSeconds(sender.seconds)}
      </span>
      {sender.time && (
        <span data-engine-message-time className={`ml-auto ${HEADER_BADGE_CLASSES}`}>
          {sender.time}
        </span>
      )}
    </div>
  );
};

/**
 * Classic chat placement for one Aura, Forge Bot, or Mediator bubble: the profile picture
 * sits in the left gutter outside the bubble, with name, seconds, and time above it. Rows must
 * reserve the 28px avatar gutter plus the 10px gap.
 */
export const AuraMessageBubbleFrame: React.FC<{
  sender?: AuraMessageSender | null;
  className?: string;
  children?: React.ReactNode;
}> = ({ sender: explicitSender, className = '', children }) => {
  const contextSender = useAuraMessageSender();
  const sender = explicitSender ?? contextSender;
  if (!sender) return <div className={className || undefined}>{children}</div>;
  return (
    <div
      data-engine-message-bubble-frame={sender.kind}
      className={`relative${className ? ` ${className}` : ''}`}
    >
      <AuraMessageAvatar sender={sender} className="absolute right-full top-0 mr-2.5" />
      <AuraMessageHeader sender={sender} />
      {children}
    </div>
  );
};
