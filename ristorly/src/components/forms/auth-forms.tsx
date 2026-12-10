'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/field';
import { Alert } from '@/components/ui/misc';
import { forgotPasswordAction, resetPasswordAction, signInAction, signUpAction } from '@/actions/auth';
import { useT } from '@/i18n/client';
import {
  forgotPasswordSchema, resetPasswordSchema, signInSchema, signUpSchema,
  type ActionResult, type ForgotPasswordInput, type ResetPasswordInput, type SignInInput, type SignUpInput,
} from '@/lib/validation';

function useResult() {
  const [result, setResult] = useState<ActionResult | null>(null);
  return { result, setResult };
}

export function Feedback({ result }: { result: ActionResult | null }) {
  const { err } = useT();
  if (!result) return null;
  return <Alert kind={result.ok ? 'success' : 'error'}>{err(result.ok ? result.message : result.error)}</Alert>;
}

export function SignInForm({ next }: { next?: string }) {
  const { t, err } = useT();
  const { result, setResult } = useResult();
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<SignInInput>({ resolver: zodResolver(signInSchema) });
  const onSubmit = handleSubmit(async (values) => {
    setResult(null);
    const r = await signInAction(values, next); // redirects on success
    if (r) setResult(r);
  });
  return (
    <form onSubmit={onSubmit} className="space-y-4" noValidate>
      <Feedback result={result} />
      <Input label={t('field.email')} type="email" autoComplete="email" inputMode="email" error={err(errors.email?.message)} {...register('email')} />
      <Input label={t('field.password')} type="password" autoComplete="current-password" error={err(errors.password?.message)} {...register('password')} />
      <div className="text-right text-sm"><Link href="/forgot-password" className="text-gold-dark underline-offset-2 hover:underline">{t('auth.forgotLink')}</Link></div>
      <Button type="submit" loading={isSubmitting} className="w-full">{t('auth.signIn')}</Button>
    </form>
  );
}

export function SignUpForm() {
  const { t, err } = useT();
  const { result, setResult } = useResult();
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<SignUpInput>({ resolver: zodResolver(signUpSchema) });
  const onSubmit = handleSubmit(async (values) => {
    setResult(null);
    const r = await signUpAction(values);
    if (r) setResult(r);
  });
  return (
    <form onSubmit={onSubmit} className="space-y-4" noValidate>
      <Feedback result={result} />
      <Input label={t('field.fullName')} autoComplete="name" error={err(errors.fullName?.message)} {...register('fullName')} />
      <Input label={t('field.email')} type="email" autoComplete="email" inputMode="email" error={err(errors.email?.message)} {...register('email')} />
      <Input label={t('field.password')} type="password" autoComplete="new-password" hint={t('field.passwordHint')} error={err(errors.password?.message)} {...register('password')} />
      <Input label={t('field.confirmPassword')} type="password" autoComplete="new-password" error={err(errors.confirmPassword?.message)} {...register('confirmPassword')} />
      <Button type="submit" loading={isSubmitting} className="w-full">{t('auth.createAccount')}</Button>
    </form>
  );
}

export function ForgotPasswordForm() {
  const { t, err } = useT();
  const { result, setResult } = useResult();
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<ForgotPasswordInput>({ resolver: zodResolver(forgotPasswordSchema) });
  const onSubmit = handleSubmit(async (values) => setResult(await forgotPasswordAction(values)));
  return (
    <form onSubmit={onSubmit} className="space-y-4" noValidate>
      <Feedback result={result} />
      <Input label={t('field.email')} type="email" autoComplete="email" inputMode="email" error={err(errors.email?.message)} {...register('email')} />
      <Button type="submit" loading={isSubmitting} className="w-full">{t('auth.sendReset')}</Button>
    </form>
  );
}

export function ResetPasswordForm() {
  const { t, err } = useT();
  const { result, setResult } = useResult();
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<ResetPasswordInput>({ resolver: zodResolver(resetPasswordSchema) });
  const onSubmit = handleSubmit(async (values) => {
    const r = await resetPasswordAction(values); // redirects on success
    if (r) setResult(r);
  });
  return (
    <form onSubmit={onSubmit} className="space-y-4" noValidate>
      <Feedback result={result} />
      <Input label={t('field.newPassword')} type="password" autoComplete="new-password" hint={t('field.passwordHint')} error={err(errors.password?.message)} {...register('password')} />
      <Input label={t('field.confirmNewPassword')} type="password" autoComplete="new-password" error={err(errors.confirmPassword?.message)} {...register('confirmPassword')} />
      <Button type="submit" loading={isSubmitting} className="w-full">{t('auth.updatePassword')}</Button>
    </form>
  );
}
