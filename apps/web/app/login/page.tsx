'use client';

import { useEffect, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { toast } from 'sonner';
import { Loader2 } from 'lucide-react';
import Image from 'next/image';
import { magicLinkRequestSchema, type MagicLinkRequest } from '@repo/contracts';
import { useAuth } from '@/hooks/use-auth';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ApiError } from '@/lib/api';

// Matches the API's cooldown between sign-in links for one email
const RESEND_COOLDOWN_SECONDS = 60;

export default function LoginPage() {
  const { requestMagicLink } = useAuth();
  const [isSubmitting, setIsSubmitting] = useState(false);
  // When each email's cooldown ends (ms since 1970), keyed by the normalized email
  const [cooldownEnds, setCooldownEnds] = useState<Record<string, number>>({});
  const [now, setNow] = useState(() => Date.now());

  // Tick once a second so the countdown updates
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  const {
    register,
    handleSubmit,
    control,
    formState: { errors },
  } = useForm<MagicLinkRequest>({
    resolver: zodResolver(magicLinkRequestSchema),
  });

  // The countdown belongs to the email in the field, so typing another
  // address enables the button again
  const email = (useWatch({ control, name: 'email' }) ?? '')
    .trim()
    .toLowerCase();
  const secondsLeft = Math.max(
    0,
    Math.ceil(((cooldownEnds[email] ?? 0) - now) / 1000),
  );

  const startCooldown = (address: string, seconds: number) => {
    const at = Date.now();
    setNow(at);
    setCooldownEnds((ends) => ({ ...ends, [address]: at + seconds * 1000 }));
  };

  const onSubmit = async (data: MagicLinkRequest) => {
    setIsSubmitting(true);
    try {
      await requestMagicLink(data);
      toast.success(
        'If that email has an account, a sign-in link is on its way. Check your inbox.',
      );
      startCooldown(data.email, RESEND_COOLDOWN_SECONDS);
    } catch (error) {
      if (error instanceof ApiError) {
        // The cooldown's 429 says how long to wait, for example after a refresh
        if (error.retryAfter) startCooldown(data.email, error.retryAfter);
        toast.error(error.message);
      } else {
        toast.error('Something went wrong. Please try again.');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen bg-white">
      {/* Left Panel - Hero Section */}
      <div className="relative hidden w-1/2 bg-gray-900 lg:flex lg:flex-col lg:justify-end">
        {/* Background Image */}
        <div className="relative flex-1">
          <Image
            src="https://images.unsplash.com/photo-1522071820081-009f0129c71c?auto=format&fit=crop&w=1200&q=80"
            alt="Team collaboration"
            fill
            className="object-cover"
            priority
          />
        </div>

        {/* Content Section with green top border */}
        <div className="flex flex-col gap-6 border-t-[5px] border-primary-base bg-gray-900 px-12.5 pb-15 pt-10">
          {/* Logo */}
          <div className="flex items-center gap-2.5">
            <div className="flex h-6 w-6 items-center justify-center">
              <span className="text-2xl text-primary-base">✦</span>
            </div>
            <span className="text-xl font-semibold text-white">
              Personal Health Log
            </span>
          </div>

          {/* Headline */}
          <h1 className="text-5xl font-bold leading-[1.2] tracking-[-0.5px] text-white">
            Log your health daily. Arrive at appointments prepared.
          </h1>

          {/* Subtext */}
          <p className="text-lg leading-normal text-white">
            A health diary you share with your clinic.
          </p>
        </div>
      </div>

      {/* Right Panel - Login Form */}
      <div className="relative flex w-full flex-col justify-between lg:w-1/2">
        {/* Form Section */}
        <div className="flex flex-1 items-center justify-center px-6 py-12">
          <div className="flex w-full max-w-120 flex-col items-center gap-8">
            {/* Title */}
            <h2 className="w-full text-center text-2xl font-bold leading-[1.3] text-gray-900">
              Login first to your account
            </h2>

            {/* Form */}
            <form
              onSubmit={handleSubmit(onSubmit)}
              className="w-78.75 space-y-6"
            >
              <div className="flex flex-col gap-2.5">
                <Label
                  htmlFor="email"
                  className="flex gap-0.5 text-sm font-medium leading-[1.6] text-gray-900"
                >
                  <span>Email Address</span>
                  <span className="text-error">*</span>
                </Label>
                <Input
                  id="email"
                  type="email"
                  placeholder="Input your registered email"
                  aria-invalid={!!errors.email}
                  {...register('email')}
                />
                {errors.email && (
                  <p className="text-sm text-error">{errors.email.message}</p>
                )}
              </div>

              <Button
                type="submit"
                className="h-14 w-full rounded-[10px] bg-gray-900 text-base font-bold leading-normal tracking-[0.3px] text-white hover:bg-gray-900/90 disabled:bg-gray-300 disabled:text-gray-700 disabled:opacity-100"
                disabled={isSubmitting || secondsLeft > 0}
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="mr-2 h-5 w-5 animate-spin" />
                    Sending...
                  </>
                ) : secondsLeft > 0 ? (
                  `Send again in ${secondsLeft}s`
                ) : (
                  'Send Magic Link'
                )}
              </Button>
              {secondsLeft > 0 && (
                <p className="text-center text-sm text-gray-500">
                  To use a different address, change the email above.
                </p>
              )}
            </form>

            {/* Info Text */}
            <p className="text-center text-sm font-medium leading-[1.6] text-gray-500">
              We&apos;ll send you a magic link to sign in instantly.
              <br />
              No password required.
            </p>
          </div>
        </div>

        {/* Footer */}
        <footer className="px-6 py-6">
          <div className="flex flex-wrap items-center justify-center gap-2.5 text-sm font-medium leading-[1.6]">
            <span className="text-gray-500">
              © {new Date().getFullYear()} Personal Health Log. All rights
              reserved.
            </span>
          </div>
        </footer>
      </div>
    </div>
  );
}
