import React from 'react';
import { CheckCircle2, Clock, FileEdit, EyeOff } from 'lucide-react';

interface PublishStatusBadgeProps {
  status: 'Published' | 'Scheduled' | 'Draft' | 'Unpublished';
  publishedDate?: string | null;
  scheduledDate?: string | null;
  className?: string;
}

export function PublishStatusBadge({
  status,
  publishedDate,
  scheduledDate,
  className = '',
}: PublishStatusBadgeProps) {
  const getStatusConfig = () => {
    switch (status) {
      case 'Published':
        return {
          icon: CheckCircle2,
          label: 'Published',
          bgClass: 'bg-emerald-500/20 text-emerald-700 border-emerald-500/30',
          iconClass: 'text-emerald-600',
        };
      case 'Scheduled':
        return {
          icon: Clock,
          label: 'Scheduled',
          bgClass: 'bg-amber-500/20 text-amber-700 border-amber-500/30',
          iconClass: 'text-amber-600',
        };
      case 'Draft':
        return {
          icon: FileEdit,
          label: 'Draft',
          bgClass: 'bg-slate-500/20 text-slate-700 border-slate-500/30',
          iconClass: 'text-slate-600',
        };
      case 'Unpublished':
        return {
          icon: EyeOff,
          label: 'Unpublished',
          bgClass: 'bg-rose-500/20 text-rose-700 border-rose-500/30',
          iconClass: 'text-rose-600',
        };
    }
  };

  const config = getStatusConfig();
  const Icon = config.icon;

  const getDateInfo = () => {
    if (status === 'Published' && publishedDate) {
      const date = new Date(publishedDate);
      return `Published ${date.toLocaleDateString()}`;
    }
    if (status === 'Scheduled' && scheduledDate) {
      const date = new Date(scheduledDate);
      return `Scheduled for ${date.toLocaleDateString()} ${date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
    }
    return null;
  };

  const dateInfo = getDateInfo();

  return (
    <div className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-full border backdrop-blur-sm ${config.bgClass} ${className}`}>
      <Icon className={`size-4 ${config.iconClass}`} />
      <span className="text-sm font-medium">{config.label}</span>
      {dateInfo && (
        <span className="text-xs opacity-75 ml-1">• {dateInfo}</span>
      )}
    </div>
  );
}
