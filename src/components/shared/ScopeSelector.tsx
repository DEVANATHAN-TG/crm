'use client';

import React from 'react';
import { Eye, Lock } from 'lucide-react';
import { VisibilityScope } from '@/types/crm';
import { VISIBILITY_SCOPE_LABELS, VISIBILITY_SCOPE_ORDER } from '@/store/rbac';

export { VISIBILITY_SCOPE_LABELS, VISIBILITY_SCOPE_ORDER };

interface ScopeSelectorProps {
  value: VisibilityScope;
  maxAllowedScope?: VisibilityScope;
  onChange: (scope: VisibilityScope) => void;
  label?: string;
  compact?: boolean;
}

export function ScopeSelector({
  value,
  maxAllowedScope = 'AllWorkspaceRecords',
  onChange,
  label = 'Visibility Scope',
  compact = false,
}: ScopeSelectorProps) {
  const maxIndex = VISIBILITY_SCOPE_ORDER.indexOf(maxAllowedScope);

  return (
    <div className="inline-flex flex-wrap items-center gap-2">
      {!compact && (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600">
          <Eye className="h-3.5 w-3.5 text-indigo-600" />
          {label}:
        </span>
      )}
      <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5">
        {VISIBILITY_SCOPE_ORDER.map((scope, idx) => {
          const isAllowed = maxIndex === -1 ? true : idx <= maxIndex;
          const isSelected = value === scope;

          return (
            <button
              key={scope}
              type="button"
              disabled={!isAllowed}
              onClick={() => isAllowed && onChange(scope)}
              title={
                isAllowed
                  ? VISIBILITY_SCOPE_LABELS[scope]
                  : `Requires ${VISIBILITY_SCOPE_LABELS[scope]} permission`
              }
              className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                isSelected
                  ? 'bg-white text-indigo-700 shadow-sm ring-1 ring-slate-200'
                  : isAllowed
                  ? 'text-slate-600 hover:text-slate-900'
                  : 'cursor-not-allowed text-slate-300'
              }`}
            >
              {!isAllowed && <Lock className="h-3 w-3" />}
              {VISIBILITY_SCOPE_LABELS[scope]}
            </button>
          );
        })}
      </div>
    </div>
  );
}
