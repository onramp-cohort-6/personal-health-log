'use client';

import { useState } from 'react';
import { toast } from 'sonner';
import type { MemberResponse } from '@repo/contracts';
import { useAssignments } from '@/hooks/use-assignments';
import { toastError } from '@/lib/toast-error';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';

/** Lists longer than this get a search box. */
const SEARCH_FROM = 8;

interface Props {
  clinicId: string;
  member: MemberResponse;
  /** Called after a change, to refresh the member list */
  onSaved: () => Promise<unknown>;
}

/** The "Assign" button of a doctor or a patient, with its dialog. */
export function AssignDialog({ clinicId, member, onSaved }: Props) {
  const [open, setOpen] = useState(false);
  const isPatient = member.roles.includes('PATIENT');

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger
        render={<Button variant="outline" size="lg" />}
        aria-label={`Assign ${isPatient ? 'doctors' : 'patients'} for ${member.name}`}
      >
        Assign
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>
            {isPatient
              ? `Doctors for ${member.name}`
              : `Patients of ${member.name}`}
          </DialogTitle>
          <DialogDescription>
            A patient can share reports with the doctors assigned to them.
          </DialogDescription>
        </DialogHeader>
        {/* Mounted only while open, so it always starts from what is saved */}
        <AssignForm
          clinicId={clinicId}
          member={member}
          others={isPatient ? 'doctors' : 'patients'}
          onSaved={async () => {
            await onSaved();
            setOpen(false);
          }}
        />
      </DialogContent>
    </Dialog>
  );
}

function AssignForm({
  clinicId,
  member,
  others,
  onSaved,
}: Props & { others: string }) {
  const { options, error, update } = useAssignments(clinicId, member.id);
  /** Only what was changed here: person to new state */
  const [changes, setChanges] = useState<Record<string, boolean>>({});
  const [search, setSearch] = useState('');
  const [saving, setSaving] = useState(false);

  if (error) return <p className="text-sm text-error">{error.message}</p>;
  if (!options) return <Skeleton className="h-24" />;
  if (options.length === 0) {
    return (
      <p className="text-sm text-gray-700">This clinic has no {others} yet.</p>
    );
  }

  const changed = options.filter(
    ({ id, assigned }) => (changes[id] ?? assigned) !== assigned,
  );
  const shown = options.filter(({ name }) =>
    name.toLowerCase().includes(search.trim().toLowerCase()),
  );

  const save = async () => {
    setSaving(true);
    try {
      await update({
        add: changed.filter((o) => !o.assigned).map((o) => o.id),
        remove: changed.filter((o) => o.assigned).map((o) => o.id),
      });
      await onSaved();
      toast.success('Assignments saved');
    } catch (failure) {
      toastError(failure);
      setSaving(false);
    }
  };

  return (
    <>
      {options.length > SEARCH_FROM && (
        <Input
          aria-label={`Search ${others}`}
          placeholder={`Search ${others}`}
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          className="h-10"
        />
      )}
      <ul className="max-h-[50dvh] overflow-y-auto">
        {shown.map(({ id, name, assigned }) => (
          <li key={id}>
            <label className="flex min-h-11 cursor-pointer items-center gap-3 px-1 text-sm text-gray-900">
              <Checkbox
                checked={changes[id] ?? assigned}
                onCheckedChange={(checked) =>
                  setChanges((before) => ({ ...before, [id]: checked }))
                }
              />
              {name}
            </label>
          </li>
        ))}
        {shown.length === 0 && (
          <li className="py-2 text-sm text-gray-600">
            No {others} match “{search}”.
          </li>
        )}
      </ul>
      <DialogFooter>
        <Button
          className="h-10 px-4"
          onClick={save}
          disabled={saving || changed.length === 0}
        >
          {saving ? 'Saving...' : 'Save'}
        </Button>
      </DialogFooter>
    </>
  );
}
