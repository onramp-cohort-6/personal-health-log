import { z } from 'zod';

const membershipIds = z.array(z.uuid()).max(500);

// Request for PATCH /members/:id/assignments. Only the changes, so two admins
// who edit at the same time do not undo each other's work.
export const assignmentUpdateRequestSchema = z.object({
  add: membershipIds,
  remove: membershipIds,
});
export type AssignmentUpdateRequest = z.infer<
  typeof assignmentUpdateRequestSchema
>;
