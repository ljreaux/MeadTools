/**
 * TanStack AI repeats `forwardedProps` in a legacy `data` field, which would
 * send a photo twice and push the request over the server's limit. The server
 * reads only `forwardedProps`.
 */
export function withoutLegacyData(
  init: RequestInit | undefined,
): RequestInit | undefined {
  if (typeof init?.body !== "string") return init;
  const { data: _legacy, ...body } = JSON.parse(init.body) as Record<
    string,
    unknown
  >;
  return { ...init, body: JSON.stringify(body) };
}
