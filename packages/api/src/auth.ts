import { betterAuth } from "better-auth";
import pg from "pg";

// set by this server from the socket address, replacing anything a client sends
export const CLIENT_IP_HEADER = "x-bid-desk-client-ip";

export interface AuthSettings { databaseUrl: string; secret: string; origin: string }

export function authOptions(settings: AuthSettings) {
  return {
    // its own database role: only this one can read sessions and password hashes
    database: new pg.Pool({ connectionString: settings.databaseUrl, max: 3 }),
    secret: settings.secret,
    baseURL: settings.origin,
    trustedOrigins: [settings.origin],
    emailAndPassword: { enabled: true },
    rateLimit: {
      enabled: true,
      customRules: {
        "/sign-in/email": { window: 60, max: 5 },
        "/sign-up/email": { window: 60, max: 5 },
      },
    },
    advanced: { ipAddress: { ipAddressHeaders: [CLIENT_IP_HEADER] } },
    telemetry: { enabled: false },
  };
}

export function createAuth(settings: AuthSettings) {
  const options = authOptions(settings);
  return { auth: betterAuth(options), options };
}
