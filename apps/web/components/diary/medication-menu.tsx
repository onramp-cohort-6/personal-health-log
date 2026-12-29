'use client';

import type { DueDose, WhenNeededDose } from '@repo/contracts';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';

type Row = DueDose | WhenNeededDose;

interface Props {
  row: Row;
  date: string;
  today: string;
  onEdit: (row: Row) => void;
  onStop: (row: Row) => void;
  onDelete: (row: Row) => void;
}

/** The "⋯" menu. A past day or a stopped medication offers only Delete. */
export function MedicationMenu({
  row,
  date,
  today,
  onEdit,
  onStop,
  onDelete,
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
            <DropdownMenuItem onClick={() => onEdit(row)}>
              Edit
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => onStop(row)}>
              Stop
            </DropdownMenuItem>
          </>
        )}
        <DropdownMenuItem
          variant="destructive"
          disabled={!row.canDelete}
          onClick={() => onDelete(row)}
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
