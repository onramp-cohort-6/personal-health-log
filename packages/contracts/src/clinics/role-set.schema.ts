import { z } from 'zod';
import { roleSchema } from './role.schema';

// The roles one member may hold together: PATIENT alone, DOCTOR, ADMIN, or
// DOCTOR with ADMIN. The database has the same rule.
export const roleSetSchema = z
  .array(roleSchema)
  .min(1, 'Choose a role')
  .refine((roles) => new Set(roles).size === roles.length, 'Name a role once')
  .refine(
    (roles) => !roles.includes('PATIENT') || roles.length === 1,
    'A patient cannot also be staff at the same clinic',
  );
