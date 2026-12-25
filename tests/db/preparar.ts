import type { TestProject } from "vitest/node";
import { migrarBase } from "./base";

export default (project: TestProject) =>
  migrarBase(project.config.env.DATABASE_URL ?? "");
