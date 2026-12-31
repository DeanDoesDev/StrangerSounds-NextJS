import { send, mailEnabled } from "./mail";
import { betterAuth } from "better-auth";
import { sql } from "./db";
const id = process.env.GOOGLE_CLIENT_ID,
  secret = process.env.GOOGLE_CLIENT_SECRET;
export const googleEnabled = !!(id && secret);
export const auth = betterAuth({
  appName: "StrangerSounds",
  database: sql,
  baseURL: process.env.BETTER_AUTH_URL,
  emailAndPassword: {
    enabled: true,
    requireEmailVerification: mailEnabled,
    ...(mailEnabled
      ? {
          sendResetPassword: async ({
            user,
            url,
          }: {
            user: { email: string };
            url: string;
          }) => {
            await send(
              user.email,
              "Reset your StrangerSounds password",
              "Open this link to choose a new password: " + url,
            );
          },
        }
      : {}),
    minPasswordLength: 10,
    maxPasswordLength: 128,
  },
  emailVerification: mailEnabled
    ? {
        sendOnSignUp: true,
        sendOnSignIn: true,
        autoSignInAfterVerification: true,
        sendVerificationEmail: async ({ user, url }) => {
          await send(
            user.email,
            "Confirm your StrangerSounds email",
            "Confirm your email to join your first band: " + url,
          );
        },
      }
    : undefined,
  socialProviders:
    id && secret ? { google: { clientId: id, clientSecret: secret } } : {},
  account: { accountLinking: { enabled: false } },
  rateLimit: { enabled: true, window: 60, max: 80, storage: "database" },
});
