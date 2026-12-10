'use server';

import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { getPublicEnv } from '@/lib/env';
import { safeNext } from '@/lib/utils';
import { getLocale } from '@/i18n/server';
import { LOCALE_COOKIE, isLocale } from '@/i18n/config';
import { cookies } from 'next/headers';
import {
  forgotPasswordSchema,
  resetPasswordSchema,
  signInSchema,
  signUpSchema,
  type ActionResult,
  type ForgotPasswordInput,
  type ResetPasswordInput,
  type SignInInput,
  type SignUpInput,
} from '@/lib/validation';

const firstIssue = (e: { issues: { message: string }[] }) => e.issues[0]?.message ?? 'v.invalid';

export async function signInAction(input: SignInInput, next?: string): Promise<ActionResult> {
  const parsed = signInSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };

  const supabase = createClient();
  const { data: signedIn, error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error) {
    // One generic message: never reveal whether the email exists.
    const unconfirmed = error.code === 'email_not_confirmed';
    return {
      ok: false,
      error: unconfirmed
        ? 'err.emailNotConfirmed'
        : 'err.invalidCredentials',
    };
  }
  // Restore the user's saved language on this device.
  if (signedIn.user) {
    const { data: profile } = await supabase.from('profiles').select('locale').eq('id', signedIn.user.id).maybeSingle();
    const saved = (profile as { locale?: string } | null)?.locale;
    if (isLocale(saved)) {
      cookies().set(LOCALE_COOKIE, saved, { path: '/', maxAge: 60 * 60 * 24 * 365, sameSite: 'lax' });
    }
  }
  redirect(safeNext(next));
}

export async function signUpAction(input: SignUpInput): Promise<ActionResult> {
  const parsed = signUpSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };

  const { data, error } = await createClient().auth.signUp({
    email: parsed.data.email,
    password: parsed.data.password,
    options: {
      data: { full_name: parsed.data.fullName, locale: getLocale() },
      emailRedirectTo: `${getPublicEnv().NEXT_PUBLIC_SITE_URL}/auth/callback?next=/onboarding`,
    },
  });
  if (error) {
    return { ok: false, error: 'err.signUpFailed' };
  }
  if (data.session) redirect('/onboarding');
  return { ok: true, message: 'msg.checkEmail' };
}

export async function signOutAction() {
  await createClient().auth.signOut();
  redirect('/login');
}

export async function forgotPasswordAction(input: ForgotPasswordInput): Promise<ActionResult> {
  const parsed = forgotPasswordSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };
  await createClient().auth.resetPasswordForEmail(parsed.data.email, {
    redirectTo: `${getPublicEnv().NEXT_PUBLIC_SITE_URL}/auth/callback?next=/reset-password`,
  });
  // Same answer whether or not the account exists.
  return { ok: true, message: 'msg.resetSent' };
}

export async function resetPasswordAction(input: ResetPasswordInput): Promise<ActionResult> {
  const parsed = resetPasswordSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };
  const { error } = await createClient().auth.updateUser({ password: parsed.data.password });
  if (error) return { ok: false, error: 'err.resetFailed' };
  redirect('/dashboard');
}
