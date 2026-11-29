import "server-only";
import { packages } from "@/content/packages";
import { employees } from "@/content/employees";

/** Packages with their prices, as both the chat assistant and the proposal writer see them. */
export const PACKAGES_PROMPT = packages
  .map(
    (p) =>
      `- ${p.slug} — ${p.name}: ${p.outcome}. Price: ${p.price}. Timeline: ${p.timeline}. Segments: ${p.segments.join(", ")}. Standard scope: ${p.includes.join("; ")}.`,
  )
  .join("\n");

export const EMPLOYEES_PROMPT = employees
  .map((e) => `- ${e.name} (${e.segment.join(", ")}): ${e.oneLiner}. Connects: ${e.connects.join(", ")}. Package: ${e.buildPackage ?? "custom"}.`)
  .join("\n");
