import { z } from 'zod';

// Response from GET and PATCH /members/:id/assignments: who this member can
// be assigned to, by name. Doctors for a patient, patients for a doctor.
export const assignmentListResponseSchema = z.object({
  options: z.array(
    z.object({
      /** The membership ID of the other person */
      id: z.uuid(),
      name: z.string(),
      assigned: z.boolean(),
    }),
  ),
});
export type AssignmentListResponse = z.infer<
  typeof assignmentListResponseSchema
>;
