export async function listingRequest(path: string, options?: RequestInit) {
  const response = await fetch(path, options);
  if (!response.ok) {
    const body: unknown = await response.json().catch(() => undefined);
    const message = typeof body === "object" && body && "message" in body && typeof body.message === "string"
      ? body.message : "Stay could not complete this request. Try again.";
    throw new Response(message, { status: response.status });
  }
  return response;
}

export function listingJson(method: string, data: object): RequestInit {
  return { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) };
}

export async function listingErrorMessage(error: unknown) {
  return error instanceof Response ? await error.text() : "Stay could not complete this request. Try again.";
}
