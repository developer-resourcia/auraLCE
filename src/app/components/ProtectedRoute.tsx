import React from 'react';
import { Navigate, Outlet } from 'react-router';
import { Loader2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export const ProtectedRoute: React.FC = () => {
  const { loading, session, authResolved } = useAuth();

  // Show the spinner while auth is still loading, OR while a stored session is
  // being hydrated (loading was optimistically skipped but getSession() hasn't
  // resolved yet). Redirecting before authResolved would bounce valid users.
  if (loading || (!session && !authResolved)) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-indigo-50 via-violet-50 to-indigo-50">
        <div className="flex flex-col items-center gap-4">
          <Loader2 size={40} className="text-indigo-600 animate-spin" strokeWidth={2.5} />
          <p className="text-sm font-medium text-slate-600">Loading...</p>
        </div>
      </div>
    );
  }

  if (!session) {
    return <>
      <Navigate to="/signin" replace />
      <div role="status" aria-live="polite" className="flex min-h-screen items-center justify-center bg-indigo-50">
        <div className="flex items-center gap-3 text-sm font-medium text-slate-600">
          <Loader2 size={24} className="animate-spin text-indigo-600" />
          Opening sign in…
        </div>
      </div>
    </>;
  }

  return <Outlet />;
};
