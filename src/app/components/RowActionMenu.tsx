import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronLeft, MoreVertical } from 'lucide-react';

export type RowAction = {
  icon: React.ReactNode;
  label: string;
  onClick?: (e: React.MouseEvent) => void;
  tone?: 'default' | 'danger';
  /** Optional nested menu; when set, clicking this item opens a submenu instead of calling onClick. */
  submenu?: RowAction[];
};

type Props = {
  actions: RowAction[];
  inlineAt?: 'sm' | 'md' | 'lg';
  size?: 'sm' | 'md';
  mobileOnly?: boolean;
};

const BP_HIDE: Record<NonNullable<Props['inlineAt']>, string> = {
  sm: 'sm:hidden',
  md: 'md:hidden',
  lg: 'lg:hidden',
};
const BP_SHOW: Record<NonNullable<Props['inlineAt']>, string> = {
  sm: 'hidden sm:flex',
  md: 'hidden md:flex',
  lg: 'hidden lg:flex',
};

const MENU_WIDTH = 200;
const MENU_GAP = 8;

export const RowActionMenu: React.FC<Props> = ({ actions, inlineAt = 'md', size = 'md', mobileOnly = false }) => {
  const [open, setOpen] = useState(false);
  const [subActions, setSubActions] = useState<RowAction[] | null>(null);
  const [subTitle, setSubTitle] = useState<string>('');
  const [coords, setCoords] = useState<{ top: number; left: number } | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const positionMenu = () => {
    const t = triggerRef.current;
    if (!t) return;
    const r = t.getBoundingClientRect();
    const left = Math.max(8, Math.min(window.innerWidth - MENU_WIDTH - 8, r.right - MENU_WIDTH));
    const top = r.bottom + MENU_GAP;
    setCoords({ top, left });
  };

  useLayoutEffect(() => {
    if (!open) return;
    positionMenu();
  }, [open]);

  useEffect(() => {
    if (!open) { setSubActions(null); return; }
    const onDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (triggerRef.current?.contains(target)) return;
      if (menuRef.current?.contains(target)) return;
      setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    const onScroll = () => positionMenu();
    const onResize = () => positionMenu();
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    window.addEventListener('scroll', onScroll, true);
    window.addEventListener('resize', onResize);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
      window.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('resize', onResize);
    };
  }, [open]);

  const btnSize = size === 'sm' ? 'w-9 h-9' : 'w-10 h-10';
  const iconSize = size === 'sm' ? 14 : 16;

  const renderItem = (a: RowAction, i: number) => (
    <button
      key={i}
      role="menuitem"
      onClick={(e) => {
        e.stopPropagation();
        if (a.submenu && a.submenu.length > 0) {
          setSubActions(a.submenu);
          setSubTitle(a.label);
          return;
        }
        setOpen(false);
        a.onClick?.(e);
      }}
      className={`w-full flex items-center gap-3 px-4 py-3 text-sm font-medium text-left transition-colors ${
        a.tone === 'danger'
          ? 'text-rose-600 hover:bg-rose-50'
          : 'text-slate-700 hover:bg-slate-50'
      }`}
    >
      <span className="flex-shrink-0 flex items-center justify-center w-5">{a.icon}</span>
      <span className="flex-1">{a.label}</span>
      {a.submenu && <span className="text-slate-400">›</span>}
    </button>
  );

  return (
    <div className="flex items-center gap-2 flex-shrink-0 self-center">
      <div className={`${mobileOnly ? 'hidden' : BP_SHOW[inlineAt]} items-center gap-2`}>
        {actions.filter(a => !a.submenu).map((a, i) => (
          <button
            key={i}
            onClick={(e) => { e.stopPropagation(); a.onClick?.(e); }}
            aria-label={a.label}
            title={a.label}
            className={`${btnSize} rounded-xl bg-white ring-1 ring-slate-200 text-slate-500 ${
              a.tone === 'danger'
                ? 'hover:text-rose-600 hover:ring-rose-200 hover:bg-rose-50'
                : 'hover:text-indigo-600 hover:ring-indigo-200 hover:bg-indigo-50'
            } active:scale-95 transition-all flex items-center justify-center shadow-sm`}
          >
            {a.icon}
          </button>
        ))}
      </div>

      <div className={`${BP_HIDE[inlineAt]}`}>
        <button
          ref={triggerRef}
          onClick={(e) => { e.stopPropagation(); setOpen(v => !v); }}
          aria-label="More actions"
          aria-haspopup="menu"
          aria-expanded={open}
          className={`${btnSize} rounded-xl bg-white ring-1 ring-slate-200 text-slate-500 hover:text-indigo-600 hover:ring-indigo-200 hover:bg-indigo-50 active:scale-95 transition-all flex items-center justify-center shadow-sm`}
        >
          <MoreVertical size={iconSize} strokeWidth={2.5} />
        </button>
      </div>

      {open && coords && typeof document !== 'undefined' && createPortal(
        <div
          ref={menuRef}
          role="menu"
          onClick={(e) => e.stopPropagation()}
          style={{ position: 'fixed', top: coords.top, left: coords.left, width: MENU_WIDTH, zIndex: 9999 }}
          className="rounded-xl bg-white ring-1 ring-slate-200 shadow-xl overflow-hidden"
        >
          {subActions ? (
            <>
              <button
                type="button"
                onClick={(e) => { e.stopPropagation(); setSubActions(null); }}
                className="w-full flex items-center gap-2 px-3 py-2 text-xs font-bold text-slate-500 hover:bg-slate-50 border-b border-slate-100"
              >
                <ChevronLeft size={14} strokeWidth={2.5} />
                <span className="flex-1 text-left">{subTitle}</span>
              </button>
              {subActions.map((a, i) => renderItem(a, i))}
            </>
          ) : (
            actions.map((a, i) => renderItem(a, i))
          )}
        </div>,
        document.body,
      )}
    </div>
  );
};
