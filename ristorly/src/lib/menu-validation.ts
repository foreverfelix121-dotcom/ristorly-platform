import { z } from 'zod';
import { CURRENCIES, parseMoneyInput } from '@/lib/money';

export const categorySchema = z.object({
  name: z.string().trim().min(1, 'v.categoryName').max(80, 'v.categoryName'),
  description: z.string().trim().max(300, 'v.descShort').optional(),
  isVisible: z.boolean().default(true),
});
export type CategoryInput = z.input<typeof categorySchema>;

const priceString = z.string().trim().min(1, 'v.price');
const child = z.object({
  id: z.string().uuid().optional().or(z.literal('')),
  name: z.string().trim().min(1, 'v.optionName').max(80, 'v.optionName'),
  price: priceString,
  isAvailable: z.boolean().default(true),
});

export const itemSchema = z
  .object({
    id: z.string().uuid().optional().or(z.literal('')),
    categoryId: z.string().uuid('v.category'),
    name: z.string().trim().min(1, 'v.itemName').max(120, 'v.itemName'),
    description: z.string().trim().max(1000, 'v.descMax').optional(),
    price: priceString,
    currency: z.enum(CURRENCIES),
    imagePath: z.string().max(300).nullable().optional(),
    isPublished: z.boolean().default(true),
    isFeatured: z.boolean().default(false),
    isPopular: z.boolean().default(false),
    variants: z.array(child).max(20, 'v.tooMany').default([]),
    addons: z.array(child).max(30, 'v.tooMany').default([]),
  })
  .superRefine((v, ctx) => {
    if (parseMoneyInput(v.price, v.currency) === null) ctx.addIssue({ code: 'custom', path: ['price'], message: 'v.price' });
    v.variants.forEach((x, i) => parseMoneyInput(x.price, v.currency) === null && ctx.addIssue({ code: 'custom', path: ['variants', i, 'price'], message: 'v.price' }));
    v.addons.forEach((x, i) => parseMoneyInput(x.price, v.currency) === null && ctx.addIssue({ code: 'custom', path: ['addons', i, 'price'], message: 'v.price' }));
  });
export type ItemInput = z.input<typeof itemSchema>;

export const availabilityModes = ['available', 'today', 'off'] as const;
export const flagSchema = z.enum(['is_published', 'is_featured', 'is_popular']);

const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'v.time');
export const storefrontSchema = z.object({
  isPublished: z.boolean(),
  whatsapp: z.union([z.literal(''), z.string().trim().regex(/^\+[1-9][0-9 -]{7,18}$/, 'v.whatsapp')]).optional(),
  logoPath: z.string().max(300).nullable().optional(),
  coverPath: z.string().max(300).nullable().optional(),
  hours: z.record(
    z.enum(['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun']),
    z.object({ closed: z.boolean(), open: hhmm, close: hhmm }),
  ),
});
export type StorefrontInput = z.input<typeof storefrontSchema>;
