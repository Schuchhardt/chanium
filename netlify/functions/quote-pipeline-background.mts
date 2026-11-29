// Netlify Background Function (the "-background" suffix gives it 15 minutes and an immediate 202).
// /api/quote calls it with a quote id after saving the lead. The URL is public, but the pipeline
// claims the row once, so calling it again or with a made-up id does nothing.
import { runQuotePipelineById } from "../../lib/quote/pipeline";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function quotePipelineBackground(req: Request) {
  if (req.method !== "POST") return;
  const body = (await req.json().catch(() => null)) as { id?: unknown } | null;
  const id = body?.id;
  if (typeof id !== "string" || !UUID.test(id)) return;
  await runQuotePipelineById(id);
}
