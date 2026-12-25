import { migrarBase } from "../db/base.ts";

await migrarBase(process.env.DATABASE_URL ?? "");
