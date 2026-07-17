import { z } from 'zod';

const envSchema = z.object({
  VITE_SUPABASE_URL: z.string().url("VITE_SUPABASE_URL must be a valid URL"),
  VITE_SUPABASE_ANON_KEY: z.string().min(5, "VITE_SUPABASE_ANON_KEY must be configured"),
  VITE_RAZORPAY_KEY_ID: z.string().min(1, "VITE_RAZORPAY_KEY_ID must be configured"),
  VITE_GOOGLE_MAPS_API_KEY: z.string().min(1, "VITE_GOOGLE_MAPS_API_KEY must be configured"),
  VITE_VIDEO_PROVIDER: z.enum(['mock', 'daily', 'agora']).default('mock'),
});

const sanitizeEnvVal = (val: unknown): string => {
  if (typeof val !== 'string') return '';
  return val.trim().replace(/^['"]|['"]$/g, '');
};

const sanitizeUrl = (val: unknown): string => {
  if (typeof val !== 'string') return '';
  let cleaned = sanitizeEnvVal(val);
  cleaned = cleaned.replace(/\/rest\/v1\/?$/, '');
  cleaned = cleaned.replace(/\/+$/, '');
  return cleaned;
};

// Parse custom properties with process.env fallbacks for Node.js compatibility
const getSupabaseUrl = (): string => {
  try {
    if (import.meta.env.VITE_SUPABASE_URL) return import.meta.env.VITE_SUPABASE_URL;
  } catch {}
  if (typeof process !== 'undefined' && process.env) {
    return process.env.VITE_SUPABASE_URL || '';
  }
  return '';
};

const getSupabaseAnonKey = (): string => {
  try {
    if (import.meta.env.VITE_SUPABASE_ANON_KEY) return import.meta.env.VITE_SUPABASE_ANON_KEY;
  } catch {}
  if (typeof process !== 'undefined' && process.env) {
    return process.env.VITE_SUPABASE_ANON_KEY || '';
  }
  return '';
};

const getRazorpayKey = (): string => {
  try {
    if (import.meta.env.VITE_RAZORPAY_KEY_ID) return import.meta.env.VITE_RAZORPAY_KEY_ID;
  } catch {}
  if (typeof process !== 'undefined' && process.env) {
    return process.env.VITE_RAZORPAY_KEY_ID || '';
  }
  return '';
};

const getGoogleMapsKey = (): string => {
  try {
    if (import.meta.env.VITE_GOOGLE_MAPS_API_KEY) return import.meta.env.VITE_GOOGLE_MAPS_API_KEY;
  } catch {}
  if (typeof process !== 'undefined' && process.env) {
    return process.env.VITE_GOOGLE_MAPS_API_KEY || '';
  }
  return '';
};

const getVideoProvider = (): string => {
  try {
    if (import.meta.env.VITE_VIDEO_PROVIDER) return import.meta.env.VITE_VIDEO_PROVIDER;
  } catch {}
  if (typeof process !== 'undefined' && process.env) {
    return process.env.VITE_VIDEO_PROVIDER || 'mock';
  }
  return 'mock';
};

const parsed = envSchema.safeParse({
  VITE_SUPABASE_URL: sanitizeUrl(getSupabaseUrl()),
  VITE_SUPABASE_ANON_KEY: sanitizeEnvVal(getSupabaseAnonKey()),
  VITE_RAZORPAY_KEY_ID: sanitizeEnvVal(getRazorpayKey()),
  VITE_GOOGLE_MAPS_API_KEY: sanitizeEnvVal(getGoogleMapsKey()),
  VITE_VIDEO_PROVIDER: sanitizeEnvVal(getVideoProvider()) || 'mock',
});

if (!parsed.success) {
  console.error("❌ Invalid environment variables:", parsed.error.format());
  throw new Error("Invalid environment configuration");
}

export const env = parsed.data;
export type Env = z.infer<typeof envSchema>;
