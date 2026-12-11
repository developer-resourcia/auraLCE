import React, { useEffect, useState, startTransition, Suspense } from 'react';
import { useParams } from 'react-router';
import { Loader2, AlertCircle } from 'lucide-react';
import { supabase } from '../../utils/supabase/client';
import { detectCartridge } from './cartridges/cartridgeRegistry';
import type { CartridgeProps } from './cartridges/cartridgeRegistry';

type Status = 'loading' | 'ready' | 'no-content' | 'no-cartridge' | 'error';

export function ResourcePreviewPage() {
  const { resourceId } = useParams<{ resourceId: string }>();
  const [status, setStatus] = useState<Status>('loading');
  const [cartridgeProps, setCartridgeProps] = useState<CartridgeProps | null>(null);
  const [CartridgeComponent, setCartridgeComponent] = useState<React.LazyExoticComponent<React.FC<CartridgeProps>> | null>(null);

  useEffect(() => {
    if (!resourceId) { setStatus('error'); return; }

    (async () => {
      const { data, error } = await supabase
        .from('Aura_Resources')
        .select('id, title, description, content')
        .eq('id', resourceId)
        .maybeSingle();

      if (error || !data) { setStatus('error'); return; }

      let parsed: Record<string, any> | null = null;
      try {
        const raw = data.content;
        if (typeof raw === 'string') parsed = JSON.parse(raw);
        else if (raw && typeof raw === 'object') parsed = raw as Record<string, any>;
      } catch { /* not JSON */ }

      if (!parsed) { setStatus('no-content'); return; }

      const definition = detectCartridge(parsed);
      if (!definition) { setStatus('no-cartridge'); return; }

      setCartridgeProps({
        content: parsed,
        title: (parsed.title as string) || (data.title as string) || 'Resource Preview',
        description: data.description as string | undefined,
        onClose: () => window.close(),
      });

      startTransition(() => {
        setCartridgeComponent(() => definition.component);
        setStatus('ready');
      });
    })();
  }, [resourceId]);

  if (status === 'loading') {
    return (
      <div className="fixed inset-0 bg-slate-50 flex items-center justify-center">
        <div className="text-center">
          <Loader2 className="animate-spin mx-auto mb-3 text-indigo-500" size={32} />
          <p className="text-slate-500 text-sm font-medium">Loading preview…</p>
        </div>
      </div>
    );
  }

  if (status === 'error') {
    return (
      <div className="fixed inset-0 bg-slate-50 flex items-center justify-center p-6">
        <div className="text-center max-w-sm">
          <AlertCircle className="mx-auto mb-3 text-rose-400" size={36} />
          <p className="font-extrabold text-slate-800 text-lg">Resource not found</p>
          <p className="text-slate-500 text-sm mt-1">This preview link may be invalid or you may need to sign in.</p>
          <a
            href="/signin"
            className="mt-5 inline-flex items-center px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-sm shadow-sm"
          >
            Sign in
          </a>
        </div>
      </div>
    );
  }

  if (status === 'no-content') {
    return (
      <div className="fixed inset-0 bg-slate-50 flex items-center justify-center p-6">
        <div className="text-center max-w-sm">
          <AlertCircle className="mx-auto mb-3 text-amber-400" size={36} />
          <p className="font-extrabold text-slate-800 text-lg">No content yet</p>
          <p className="text-slate-500 text-sm mt-1">The teacher hasn't generated AI content for this resource.</p>
        </div>
      </div>
    );
  }

  if (status === 'no-cartridge') {
    return (
      <div className="fixed inset-0 bg-slate-50 flex items-center justify-center p-6">
        <div className="text-center max-w-sm">
          <AlertCircle className="mx-auto mb-3 text-slate-400" size={36} />
          <p className="font-extrabold text-slate-800 text-lg">Unsupported content format</p>
          <p className="text-slate-500 text-sm mt-1">This resource type cannot be previewed yet.</p>
        </div>
      </div>
    );
  }

  if (!CartridgeComponent || !cartridgeProps) return null;

  return (
    <Suspense fallback={
      <div className="fixed inset-0 bg-slate-50 flex items-center justify-center">
        <Loader2 className="animate-spin text-indigo-500" size={32} />
      </div>
    }>
      <CartridgeComponent {...cartridgeProps} />
    </Suspense>
  );
}
