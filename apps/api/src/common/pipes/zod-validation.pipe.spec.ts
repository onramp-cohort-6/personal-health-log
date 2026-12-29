import { BadRequestException } from '@nestjs/common';
import { z } from 'zod';
import { ZodValidationPipe } from './zod-validation.pipe';

describe('ZodValidationPipe', () => {
  const pipe = new ZodValidationPipe(z.object({ mood: z.number().min(1) }));

  it('returns a valid body', () => {
    expect(pipe.transform({ mood: 2 }, { type: 'body' })).toEqual({ mood: 2 });
  });

  it('answers with a message the patient can read', () => {
    expect(() => pipe.transform({ mood: 0 }, { type: 'body' })).toThrow(
      BadRequestException,
    );
    try {
      pipe.transform({ mood: 0 }, { type: 'body' });
    } catch (error) {
      expect((error as BadRequestException).getResponse()).toMatchObject({
        message: "Something you entered isn't valid. Check it and try again.",
      });
    }
  });
});
