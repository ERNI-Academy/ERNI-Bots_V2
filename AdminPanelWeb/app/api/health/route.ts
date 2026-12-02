// Health check for containers: answers without auth or backend calls.
export function GET(): Response {
  return Response.json({ status: "ok" });
}
