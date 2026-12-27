'use client';

import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { UserPlus } from 'lucide-react';
import { toast } from 'sonner';
import {
  invitationCreateRequestSchema,
  type InvitationCreateRequest,
} from '@repo/contracts';
import { useInvitations } from '@/hooks/use-invitations';
import { toastError } from '@/lib/toast-error';
import { Button } from '@/components/ui/button';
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
import { Label } from '@/components/ui/label';
import { RolePicker } from '@/components/role-picker';

interface Props {
  clinicId: string;
  clinicName: string;
}

/** The "Invite" button of the members page, with its form. */
export function InviteDialog({ clinicId, clinicName }: Props) {
  const [open, setOpen] = useState(false);
  const { invite } = useInvitations(clinicId);
  const {
    register,
    handleSubmit,
    control,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<InvitationCreateRequest>({
    resolver: zodResolver(invitationCreateRequestSchema),
    defaultValues: { email: '', roles: ['PATIENT'] },
  });

  const onSubmit = async (data: InvitationCreateRequest) => {
    try {
      await invite(data);
      toast.success(`Invitation sent to ${data.email}`);
      setOpen(false);
      reset();
    } catch (error) {
      // Keep the dialog open, so nothing has to be typed again
      toastError(error);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button className="h-10 px-4" />}>
        <UserPlus />
        Invite someone
      </DialogTrigger>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Invite someone</DialogTitle>
          <DialogDescription>
            We will email them a link to join {clinicName} with the role you
            choose. It works for 7 days.
          </DialogDescription>
        </DialogHeader>
        <form
          onSubmit={handleSubmit(onSubmit)}
          className="space-y-4"
          noValidate
        >
          <div className="space-y-2">
            <Label htmlFor="invite-email">Email</Label>
            <Input
              id="invite-email"
              type="email"
              className="h-10"
              aria-invalid={!!errors.email}
              {...register('email')}
            />
            {errors.email && (
              <p className="text-sm text-error">{errors.email.message}</p>
            )}
          </div>
          <Controller
            control={control}
            name="roles"
            render={({ field }) => (
              <RolePicker value={field.value} onChange={field.onChange} />
            )}
          />
          <DialogFooter>
            <Button type="submit" className="h-10 px-4" disabled={isSubmitting}>
              {isSubmitting ? 'Sending...' : 'Send invitation'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
