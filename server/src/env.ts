import { config } from "dotenv";
import { z } from "zod";
config({ path: "server/.env", quiet: true });
export const env = z
  .object({
    PORT: z.coerce.number().int().min(1).max(65535).default(3100),
    NODE_ENV: z
      .enum(["development", "test", "production"])
      .default("development"),
    MONGODB_URI: z.string().regex(/^mongodb(\+srv)?:[/][/]/),
    JWT_SECRET: z.string().min(32),
    APP_ORIGIN: z.url().transform((s) => new URL(s).origin),
  })
  .parse(process.env);
