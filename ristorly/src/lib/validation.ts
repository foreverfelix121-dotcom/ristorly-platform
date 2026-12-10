import { z } from 'zod';

const email = z.string().trim().toLowerCase().email('v.email').max(254);
const password = z
  .string()
  .min(10, 'v.passwordMin')
  .max(72, 'v.passwordMax')
  .regex(/[A-Za-z]/, 'v.passwordLetter')
  .regex(/[0-9]/, 'v.passwordNumber');
const phone = z
  .string()
  .trim()
  .regex(/^\+?[0-9][0-9\s-]{6,19}$/, 'v.phone');
const optionalPhone = z.union([phone, z.literal('')]).optional();

export const signInSchema = z.object({ email, password: z.string().min(1, 'v.passwordRequired') });
export const signUpSchema = z
  .object({
    fullName: z.string().trim().min(2, 'v.fullName').max(120),
    email,
    password,
    confirmPassword: z.string(),
  })
  .refine((v) => v.password === v.confirmPassword, { path: ['confirmPassword'], message: 'v.passwordMatch' });
export const forgotPasswordSchema = z.object({ email });
export const resetPasswordSchema = z
  .object({ password, confirmPassword: z.string() })
  .refine((v) => v.password === v.confirmPassword, { path: ['confirmPassword'], message: 'v.passwordMatch' });

export const SLUG_REGEX = /^[a-z0-9]+(-[a-z0-9]+)*$/;
export function slugify(input: string): string {
  return input
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)
    .replace(/-+$/g, '');
}

export const onboardingSchema = z.object({
  name: z.string().trim().min(2, 'v.restaurantName').max(120),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .min(3, 'v.slugMin')
    .max(60)
    .regex(SLUG_REGEX, 'v.slugFormat'),
  phone: optionalPhone,
  city: z.string().trim().max(80).optional(),
  address: z.string().trim().max(200).optional(),
  branchName: z.string().trim().max(120).optional(),
});

export const restaurantSettingsSchema = z.object({
  name: z.string().trim().min(2, 'v.restaurantName').max(120),
  phone: optionalPhone,
  email: z.union([email, z.literal('')]).optional(),
  description: z.string().trim().max(1000, 'v.descMax').optional(),
});

const coordinate = (min: number, max: number, key: 'v.latRange' | 'v.lngRange') =>
  z.union([z.literal(''), z.coerce.number().min(min, key).max(max, key)]).optional();

export const branchSchema = z.object({
  name: z.string().trim().min(2, 'v.branchName').max(120),
  addressLine: z.string().trim().max(200).optional(),
  city: z.string().trim().max(80).optional(),
  phone: optionalPhone,
  latitude: coordinate(-90, 90, 'v.latRange'),
  longitude: coordinate(-180, 180, 'v.lngRange'),
});

export type SignInInput = z.infer<typeof signInSchema>;
export type SignUpInput = z.infer<typeof signUpSchema>;
export type ForgotPasswordInput = z.infer<typeof forgotPasswordSchema>;
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;
export type OnboardingInput = z.infer<typeof onboardingSchema>;
export type RestaurantSettingsInput = z.infer<typeof restaurantSettingsSchema>;
export type BranchInput = z.infer<typeof branchSchema>;

/** `message` / `error` are message KEYS (see src/i18n/messages/en.ts); the UI translates them. */
export type ActionResult = { ok: true; message?: string } | { ok: false; error: string };
