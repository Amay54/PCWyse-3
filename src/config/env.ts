import { z } from 'zod';

const envSchema = z.object({
  VITE_SUPABASE_URL: z.string().url("VITE_SUPABASE_URL must be a valid URL"),
  VITE_SUPABASE_ANON_KEY: z.string().min(5, "VITE_SUPABASE_ANON_KEY must be configured"),
  VITE_RAZORPAY_KEY_ID: z.string().min(1, "VITE_RAZORPAY_KEY_ID must be configured"),
  VITE_GOOGLE_MAPS_API_KEY: z.string().min(1, "VITE_GOOGLE_MAPS_API_KEY must be configured"),
  VITE_VIDEO_PROVIDER: z.enum(['mock', 'daily', 'agora']).default('mock'),
});

// Parse custom import.meta.env properties
const parsed = envSchema.safeParse({
  VITE_SUPABASE_URL: import.meta.env.VITE_SUPABASE_URL,
  VITE_SUPABASE_ANON_KEY: import.meta.env.VITE_SUPABASE_ANON_KEY,
  VITE_RAZORPAY_KEY_ID: import.meta.env.VITE_RAZORPAY_KEY_ID,
  VITE_GOOGLE_MAPS_API_KEY: import.meta.env.VITE_GOOGLE_MAPS_API_KEY,
  VITE_VIDEO_PROVIDER: import.meta.env.VITE_VIDEO_PROVIDER || 'mock',
});

if (!parsed.success) {
  console.error("❌ Invalid environment variables:", parsed.error.format());
  throw new Error("Invalid environment configuration");
}

export const env = parsed.data;
export type Env = z.infer<typeof envSchema>;
