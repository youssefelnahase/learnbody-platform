export interface AppEnv {
  NEXT_PUBLIC_SUPABASE_URL: string;
  NEXT_PUBLIC_SUPABASE_ANON_KEY: string;
  SUPABASE_SERVICE_ROLE_KEY: string;
  R2_ACCOUNT_ID: string;
  R2_ENDPOINT: string;
  R2_ACCESS_KEY_ID: string;
  R2_SECRET_ACCESS_KEY: string;
  R2_BUCKET_NAME: string;
  PRODUCT_DEFAULT_PRICE_EGP: number;
  NEXT_PUBLIC_SITE_URL: string;
  NEXT_PUBLIC_BLOG_URL: string;
  NEXT_PUBLIC_CONTACT_EMAIL: string;
  NEXT_PUBLIC_GA_MEASUREMENT_ID: string;
}

export function getEnv(key: keyof AppEnv): string {
  const fromProcess = typeof process !== "undefined" && process.env ? process.env[key] : undefined;
  return fromProcess ?? "";
}

export function getPublicConfig() {
  return {
    supabaseUrl: getEnv("NEXT_PUBLIC_SUPABASE_URL"),
    supabaseAnonKey: getEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY"),
    siteUrl: getEnv("NEXT_PUBLIC_SITE_URL") || "https://learn.elnahas.pp.ua",
    blogUrl: getEnv("NEXT_PUBLIC_BLOG_URL") || "https://blog.elnahas.pp.ua",
    contactEmail: getEnv("NEXT_PUBLIC_CONTACT_EMAIL") || "support@elnahas.pp.ua",
    gaMeasurementId: getEnv("NEXT_PUBLIC_GA_MEASUREMENT_ID"),
    defaultPriceEgp: Number(getEnv("PRODUCT_DEFAULT_PRICE_EGP")) || 75,
  };
}
