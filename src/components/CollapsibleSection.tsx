import React, { useState } from 'react';
import { ChevronDown, ChevronUp, Plus } from 'lucide-react';

export interface CollapsibleSectionProps {
  title: string;
  subtitle?: string;
  summary?: string;
  icon?: React.ReactNode;
  isOpen?: boolean;
  defaultOpen?: boolean;
  onToggle?: (nextOpen: boolean) => void;
  actionLabel?: string;
  onAction?: () => void;
  variant?: 'card' | 'subtle';
  className?: string;
  bodyClassName?: string;
  children: React.ReactNode;
}

export const CollapsibleSection: React.FC<CollapsibleSectionProps> = ({
  title,
  subtitle,
  summary,
  icon,
  isOpen: controlledOpen,
  defaultOpen = false,
  onToggle,
  actionLabel,
  onAction,
  variant = 'card',
  className = '',
  bodyClassName = '',
  children,
}) => {
  const [internalOpen, setInternalOpen] = useState(defaultOpen);
  const isControlled = typeof controlledOpen === 'boolean';
  const open = isControlled ? controlledOpen : internalOpen;

  const handleToggle = () => {
    const next = !open;
    if (!isControlled) {
      setInternalOpen(next);
    }
    onToggle?.(next);
  };

  const handleAction = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!open) {
      if (!isControlled) {
        setInternalOpen(true);
      }
      onToggle?.(true);
    }
    onAction?.();
  };

  const wrapperClass =
    variant === 'card'
      ? 'card-premium rounded-2xl overflow-hidden transition-colors'
      : 'rounded-2xl border border-[#E2E8F0] dark:border-[#334155] bg-[#F8FAFC]/80 dark:bg-[#0F172A]/60 overflow-hidden transition-colors';

  const headerPadding = variant === 'card' ? 'px-4 py-3.5 sm:px-5' : 'px-3.5 py-3 sm:px-4';
  const bodyPadding =
    variant === 'card'
      ? 'px-4 pb-4 pt-2 sm:px-5 sm:pb-5 border-t border-[#E2E8F0]/80 dark:border-[#334155]/80'
      : 'px-3.5 pb-3.5 pt-2 sm:px-4 sm:pb-4 border-t border-[#E2E8F0]/70 dark:border-[#334155]/70';

  return (
    <section className={`${wrapperClass} ${className}`}>
      <div className={`flex items-center justify-between gap-2 ${headerPadding}`}>
        <button
          type="button"
          onClick={handleToggle}
          aria-expanded={open}
          className="liquid-swell flex-1 min-w-0 min-h-[44px] flex items-center gap-3 text-left group cursor-pointer rounded-xl px-1 -mx-1"
        >
          {icon && (
            <div className="w-9 h-9 rounded-xl bg-[#F1F5F9] dark:bg-[#1E293B] border border-[#E2E8F0] dark:border-[#334155] text-[#0F172A] dark:text-[#E2E8F0] flex items-center justify-center shrink-0">
              {icon}
            </div>
          )}
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <h3 className="text-sm sm:text-base font-bold text-[#0F172A] dark:text-[#F8FAFC] leading-snug">
                {title}
              </h3>
            </div>
            {subtitle && (
              <p className="text-xs text-[#64748B] dark:text-[#94A3B8] mt-0.5 leading-snug">
                {subtitle}
              </p>
            )}
            {!open && summary && (
              <p className="text-xs font-medium text-[#475569] dark:text-[#CBD5E1] mt-1 truncate">
                {summary}
              </p>
            )}
          </div>
          <span className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-bold text-[#475569] dark:text-[#CBD5E1] bg-[#F1F5F9] dark:bg-[#1E293B] group-hover:bg-[#E2E8F0] dark:group-hover:bg-[#334155] transition-colors shrink-0 whitespace-nowrap">
            <span>{open ? 'ซ่อน' : 'แสดง'}</span>
            {open ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </span>
        </button>

        {actionLabel && onAction && (
          <button
            type="button"
            onClick={handleAction}
            className="liquid-swell min-h-[44px] px-3 py-2 rounded-xl border border-[#CBD5E1] dark:border-[#475569] bg-white dark:bg-[#1E293B] hover:bg-[#F8FAFC] dark:hover:bg-[#334155] text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC] inline-flex items-center gap-1.5 shrink-0 whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5 text-[#D97706] dark:text-[#FBBF24]" />
            <span>{actionLabel}</span>
          </button>
        )}
      </div>

      {open && <div className={`${bodyPadding} ${bodyClassName}`}>{children}</div>}
    </section>
  );
};

export default CollapsibleSection;
