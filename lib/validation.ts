import { z } from 'zod'
import { SERVICE_NAMES } from './rules'

export const leadInputSchema = z.object({
  customerName: z.string().trim().min(2, 'Name must be at least 2 characters').max(100, 'Name is too long'),
  mobileNumber: z
    .string()
    .trim()
    .regex(/^[0-9]{10}$/, 'Mobile number must be exactly 10 digits'),
  city: z.string().trim().min(2, 'City must be at least 2 characters').max(80, 'City is too long'),
  serviceType: z.enum(SERVICE_NAMES, { message: 'Choose a valid service' }),
  description: z
    .string()
    .trim()
    .min(5, 'Description must be at least 5 characters')
    .max(1000, 'Description is too long'),
})

export type LeadInput = z.infer<typeof leadInputSchema>

export const paymentWebhookSchema = z.object({
  event_id: z.string().trim().min(1).max(200),
  type: z.enum(['payment.success', 'payment.failed']),
  data: z.object({
    payment_reference: z.string().trim().min(1).max(200),
    provider_id: z.number().int().positive(),
    amount_cents: z.number().int().positive(),
    currency: z.string().trim().min(3).max(3),
  }),
})

export type PaymentWebhookEvent = z.infer<typeof paymentWebhookSchema>
