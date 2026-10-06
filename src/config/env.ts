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
  return val.trim().replace(/^['"']|['"']$/g, '');
};

const sanitizeUrl = (val: unknown): string => {
  if (typeof val !== 'string') return '';
  let cleaned = sanitizeEnvVal(val);
  cleaned = cleaned.replace(/\/rest\/v1\/?$/, '');
  cleaned = cleaned.replace(/\/+$/, '');
  return cleaned;
};

// Canonical public fallbacks to ensure client builds never crash with a blank white screen
// if host environment variables are not injected at build time (e.g. Vercel deployments).
const DEFAULT_SUPABASE_URL = 'https://ctctmmvbvsfwpgblxktk.supabase.co';
const DEFAULT_SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImN0Y3RtbXZidnNmd3BnYmx4a3RrIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODM1MDk2MjgsImV4cCI6MjA5OTA4NTYyOH0.nHMDXNSEexlIOuKqgEMCCGew9TATpHCoGisndbHlkQk';
const DEFAULT_RAZORPAY_KEY_ID = 'rzp_test_TJNgXRVVwutyRo';
const DEFAULT_GOOGLE_MAPS_API_KEY = 'dummy-maps-key';

const rawUrl = sanitizeUrl(import.meta.env.VITE_SUPABASE_URL) || DEFAULT_SUPABASE_URL;
const rawAnon = sanitizeEnvVal(import.meta.env.VITE_SUPABASE_ANON_KEY) || DEFAULT_SUPABASE_ANON_KEY;
const rawRzp = sanitizeEnvVal(import.meta.env.VITE_RAZORPAY_KEY_ID) || DEFAULT_RAZORPAY_KEY_ID;
const rawMaps = sanitizeEnvVal(import.meta.env.VITE_GOOGLE_MAPS_API_KEY) || DEFAULT_GOOGLE_MAPS_API_KEY;
const rawVideo = sanitizeEnvVal(import.meta.env.VITE_VIDEO_PROVIDER) || 'mock';

const parsed = envSchema.safeParse({
  VITE_SUPABASE_URL: rawUrl,
  VITE_SUPABASE_ANON_KEY: rawAnon,
  VITE_RAZORPAY_KEY_ID: rawRzp,
  VITE_GOOGLE_MAPS_API_KEY: rawMaps,
  VITE_VIDEO_PROVIDER: rawVideo,
});

if (!parsed.success) {
  console.warn("⚠️ Warning: Environment configuration warning:", parsed.error.format());
}

export const env = parsed.success ? parsed.data : {
  VITE_SUPABASE_URL: DEFAULT_SUPABASE_URL,
  VITE_SUPABASE_ANON_KEY: DEFAULT_SUPABASE_ANON_KEY,
  VITE_RAZORPAY_KEY_ID: DEFAULT_RAZORPAY_KEY_ID,
  VITE_GOOGLE_MAPS_API_KEY: DEFAULT_GOOGLE_MAPS_API_KEY,
  VITE_VIDEO_PROVIDER: 'mock' as const,
};

export type Env = z.infer<typeof envSchema>;
