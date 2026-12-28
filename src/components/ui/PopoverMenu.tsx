'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, Search } from 'lucide-react';
import { StatusDot, StatusDotTone } from './StatusDot';

export interface PopoverMenuItem {
  id: string;
  label: string;
  description?: string;
  icon?: React.ReactNode;
  statusDot?: string;
  statusTone?: StatusDotTone;
  avatarInitials?: string;
  disabled?: boolean;
  danger?: boolean;
  selected?: boolean;
}

export interface PopoverMenuProps {
  trigger: React.ReactNode;
  items?: PopoverMenuItem[];
  selectedId?: string;
  selectedIds?: string[];
  onSelect?: (item: PopoverMenuItem) => void;
  searchable?: boolean;
  searchPlaceholder?: string;
  emptyText?: string;
  align?: 'left' | 'right';
  widthClassName?: string;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  header?: React.ReactNode;
  footer?: React.ReactNode;
  children?: React.ReactNode;
  className?: string;
  ariaLabel?: string;
}

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length === 0 || !parts[0]) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function PopoverMenu({
  trigger,
  items = [],
  selectedId,
  selectedIds,
  onSelect,
  searchable = false,
  searchPlaceholder = 'Search...',
  emptyText = 'No matches',
  align = 'left',
  widthClassName = 'w-56',
  open: controlledOpen,
  onOpenChange,
  header,
  footer,
  children,
  className = '',
  ariaLabel = 'Menu',
}: PopoverMenuProps) {
  const [uncontrolledOpen, setUncontrolledOpen] = useState(false);
  const isOpen = controlledOpen ?? uncontrolledOpen;
  const setOpen = (next: boolean) => {
    if (!next) {
      setQuery('');
      setActiveIndex(0);
    }
    if (controlledOpen === undefined) {
      setUncontrolledOpen(next);
    }
    onOpenChange?.(next);
  };

  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const [menuStyle, setMenuStyle] = useState<React.CSSProperties>({});
  const containerRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const updatePosition = useCallback(() => {
    if (!containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const spaceBelow = window.innerHeight - rect.bottom;
    const openUpward = spaceBelow < 240 && rect.top > spaceBelow;

    const nextStyle: React.CSSProperties = {
      position: 'fixed',
      zIndex: 60,
    };

    if (openUpward) {
      nextStyle.bottom = Math.max(8, window.innerHeight - rect.top + 6);
    } else {
      nextStyle.top = rect.bottom + 6;
    }

    if (align === 'right') {
      nextStyle.right = Math.max(8, window.innerWidth - rect.right);
    } else {
      nextStyle.left = Math.max(8, rect.left);
    }

    setMenuStyle(nextStyle);
  }, [align]);

  const filteredItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (item) =>
        item.label.toLowerCase().includes(q) ||
        item.description?.toLowerCase().includes(q)
    );
  }, [items, query]);

  useEffect(() => {
    if (!isOpen) return;
    const frame = requestAnimationFrame(() => {
      updatePosition();
      if (searchable) {
        searchInputRef.current?.focus();
      }
    });

    const handleScrollOrResize = () => updatePosition();
    window.addEventListener('scroll', handleScrollOrResize, true);
    window.addEventListener('resize', handleScrollOrResize);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('scroll', handleScrollOrResize, true);
      window.removeEventListener('resize', handleScrollOrResize);
    };
  }, [isOpen, searchable, updatePosition]);

  useEffect(() => {
    if (!isOpen) return;
    function handleOutside(e: MouseEvent) {
      const target = e.target as Node;
      const inTrigger = containerRef.current?.contains(target) ?? false;
      const inMenu = menuRef.current?.contains(target) ?? false;
      if (!inTrigger && !inMenu) {
        setOpen(false);
      }
    }
    function handleEscape(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setOpen(false);
      }
    }
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  });

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (!isOpen || filteredItems.length === 0) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((prev) => (prev + 1) % filteredItems.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) => (prev - 1 + filteredItems.length) % filteredItems.length);
    } else if (e.key === 'Enter') {
      const target = filteredItems[activeIndex];
      if (target && !target.disabled) {
        e.preventDefault();
        onSelect?.(target);
        if (!selectedIds) setOpen(false);
      }
    }
  };

  return (
    <div
      ref={containerRef}
      className={`relative inline-block ${className}`}
      onClick={(e) => e.stopPropagation()}
    >
      <div
        onClick={() => setOpen(!isOpen)}
        aria-expanded={isOpen}
        aria-haspopup="menu"
        className="inline-flex"
      >
        {trigger}
      </div>

      {isOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={menuRef}
            role="menu"
            aria-label={ariaLabel}
            onKeyDown={handleKeyDown}
            onClick={(e) => e.stopPropagation()}
            style={menuStyle}
            className={`${widthClassName} rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] text-[var(--text-primary)] shadow-[var(--shadow-popover)] overflow-hidden`}
          >
          {header && (
            <div className="border-b border-[var(--border)] px-3 py-2">{header}</div>
          )}

          {searchable && (
            <div className="flex items-center gap-2 border-b border-[var(--border)] px-2.5 py-2">
              <Search className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
              <input
                ref={searchInputRef}
                id="popover-search"
                name="popoverSearch"
                aria-label={searchPlaceholder}
                type="text"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setActiveIndex(0);
                }}
                placeholder={searchPlaceholder}
                className="w-full bg-transparent text-[13px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
              />
            </div>
          )}

          {children ? (
            <div className="p-2">{children}</div>
          ) : (
            <div className="max-h-60 overflow-y-auto p-1">
              {filteredItems.length === 0 ? (
                <div className="px-3 py-4 text-center text-xs text-[var(--text-muted)]">
                  {emptyText}
                </div>
              ) : (
                filteredItems.map((item, idx) => {
                  const isSelected =
                    item.selected ||
                    item.id === selectedId ||
                    (selectedIds ? selectedIds.includes(item.id) : false);
                  const isActive = idx === activeIndex;

                  return (
                    <button
                      key={item.id}
                      type="button"
                      role="menuitem"
                      disabled={item.disabled}
                      onMouseEnter={() => setActiveIndex(idx)}
                      onClick={() => {
                        if (item.disabled) return;
                        onSelect?.(item);
                        if (!selectedIds) setOpen(false);
                      }}
                      className={`flex w-full items-center justify-between gap-2 rounded-[var(--radius-sm)] px-2.5 py-1.5 text-left text-[13px] transition-colors duration-[var(--duration-fast)] cursor-pointer disabled:pointer-events-none disabled:opacity-40 ${
                        isActive ? 'bg-[var(--surface-subtle)]' : ''
                      } ${
                        item.danger
                          ? 'text-[var(--status-lost)]'
                          : 'text-[var(--text-primary)]'
                      }`}
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        {item.statusDot ? (
                          <StatusDot
                            status={item.statusDot}
                            tone={item.statusTone}
                            dotOnly
                          />
                        ) : item.avatarInitials ? (
                          <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[var(--accent-tint)] text-[10px] font-semibold text-[var(--accent-text)]">
                            {item.avatarInitials}
                          </span>
                        ) : item.icon ? (
                          <span className="shrink-0 text-[var(--text-secondary)]">
                            {item.icon}
                          </span>
                        ) : null}
                        <span className="truncate font-medium">{item.label}</span>
                        {item.description && (
                          <span className="truncate text-xs text-[var(--text-muted)]">
                            {item.description}
                          </span>
                        )}
                      </span>
                      {isSelected && (
                        <Check className="h-3.5 w-3.5 shrink-0 text-[var(--accent-text)]" />
                      )}
                    </button>
                  );
                })
              )}
            </div>
          )}

          {footer && (
            <div className="border-t border-[var(--border)] px-3 py-2">{footer}</div>
          )}
        </div>,
          document.body
        )}
    </div>
  );
}
