'use client';

import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import type {
  ManagedMedication,
  MedicationAction,
} from '@/components/diary/medication-actions';

interface Props {
  row: ManagedMedication;
  date: string;
  today: string;
  /** Closes Edit and Stop, which warn about the doses of today */
  waiting?: boolean;
  onAction: (action: MedicationAction) => void;
}

/** The "⋯" menu. A past day or a stopped medication offers only Delete. */
export function MedicationMenu({
  row,
  date,
  today,
  waiting = false,
  onAction,
}: Props) {
  const canManage = date === today && row.current !== null;
  const label = row.dose ? `${row.name} ${row.dose}` : row.name;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label={`Actions for ${label}`}
          />
        }
      >
        ⋯
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-48">
        {canManage && (
          <>
            <DropdownMenuItem
              disabled={waiting}
              onClick={() => onAction({ kind: 'edit', row })}
            >
              Edit
            </DropdownMenuItem>
            <DropdownMenuItem
              disabled={waiting}
              onClick={() => onAction({ kind: 'stop', row })}
            >
              Stop
            </DropdownMenuItem>
          </>
        )}
        <DropdownMenuItem
          variant="destructive"
          disabled={!row.canDelete}
          onClick={() => onAction({ kind: 'delete', row })}
        >
          Delete
        </DropdownMenuItem>
        {!row.canDelete && (
          <p className="px-1.5 pb-1 text-xs text-gray-600">
            Has recorded doses
          </p>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
