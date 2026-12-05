import { describe, expect, test } from "vitest";
import {
  ChatRequestError,
  createChatClient,
  describeChatError,
  isOfficialBjcpLink,
  parseAnswer,
  parseSession
} from "../src/lib/mead2026/chat";

const expiresAt = () => new Date(Date.now() + 30 * 60000).toISOString();
const session = () => ({
  token: "test-session-token",
  expiresAt: expiresAt(),
  remainingTurns: 3
});
const request = {
  requestId: "da3badb6-b780-48de-ac8a-1b4d0a9fdf45",
  message: "Pear mead"
};
const answer = () => ({
  requestId: request.requestId,
  answer:
    "Best fit: [M2A Cyser](https://www.bjcp.org/style/2026/M2/M2A/cyser/).",
  classification: null,
  questions: [],
  usage: { remainingTurns: 2 },
  expiresAt: expiresAt()
});
const signal = () => new AbortController().signal;

describe("anonymous BJCP chat contract", () => {
  test("session POST has no body, token stays out of URL/body, and cookies are omitted", async () => {
    const calls: { url: string; init: RequestInit }[] = [];
    const fetcher = (async (
      url: string | URL | Request,
      init?: RequestInit
    ) => {
      calls.push({ url: String(url), init: init! });
      return Response.json(calls.length === 1 ? session() : answer());
    }) as typeof fetch;
    const client = createChatClient("http://localhost:3000/", fetcher);
    const created = await client.createSession(signal());
    await client.sendTurn(created, request, signal());

    expect(calls[0].url).toBe("http://localhost:3000/api/bjcp/chat/sessions");
    expect(calls[0].init.method).toBe("POST");
    expect(calls[0].init.body).toBeUndefined();
    expect(calls[0].init.headers).toBeUndefined();
    expect(
      calls.every(
        (call) =>
          call.init.credentials === "omit" && call.init.cache === "no-store"
      )
    ).toBe(true);
    expect(calls[1].url).toBe("http://localhost:3000/api/bjcp/chat/turns");
    expect(calls[1].init.headers).toEqual({
      "Content-Type": "application/json",
      Authorization: "Bearer test-session-token"
    });
    expect(JSON.parse(calls[1].init.body as string)).toEqual(request);
    expect(calls[1].init.body).not.toContain(created.token);
    expect(calls[1].url).not.toContain(created.token);
  });

  test("retry sends exactly the same request ID and message", async () => {
    const bodies: string[] = [];
    const fetcher = (async (_url: unknown, init: RequestInit) => {
      bodies.push(init.body as string);
      return bodies.length === 1
        ? Response.json(
            {
              error: {
                code: "REQUEST_IN_PROGRESS",
                message: "Pending",
                retryAfterSeconds: 2
              }
            },
            { status: 409 }
          )
        : Response.json(answer());
    }) as typeof fetch;
    const client = createChatClient("http://localhost:3000", fetcher);
    await expect(
      client.sendTurn(session(), request, signal())
    ).rejects.toBeInstanceOf(ChatRequestError);
    const result = await client.sendTurn(session(), request, signal());
    expect(bodies).toEqual([JSON.stringify(request), JSON.stringify(request)]);
    expect(result.usage.remainingTurns).toBe(2);
  });

  test("rate-limit headers and error codes remain available to the UI", async () => {
    const client = createChatClient("http://localhost:3000", (async () =>
      Response.json(
        {
          error: { code: "IP_QUOTA", message: "Limit", retryAfterSeconds: 10 }
        },
        { status: 429, headers: { "Retry-After": "2" } }
      )) as typeof fetch);
    const before = Date.now();
    try {
      await client.sendTurn(session(), request, signal());
      throw new Error("Expected rejection");
    } catch (error) {
      expect(error).toBeInstanceOf(ChatRequestError);
      const detail = error as ChatRequestError;
      expect(detail.status).toBe(429);
      expect(detail.code).toBe("IP_QUOTA");
      expect(detail.retryAt!).toBeGreaterThanOrEqual(before + 2000);
      expect(detail.retryAt!).toBeLessThanOrEqual(Date.now() + 2000);
      expect(describeChatError(detail).retryable).toBe(true);
    }
  });

  test("expiry and exhausted quota end the conversation without automatic renewal", async () => {
    let called = false;
    const client = createChatClient("http://localhost:3000", (async () => {
      called = true;
      return Response.json(answer());
    }) as typeof fetch);
    await expect(
      client.sendTurn(
        { ...session(), expiresAt: "2000-01-01T00:00:00.000Z" },
        request,
        signal()
      )
    ).rejects.toMatchObject({ status: 401 });
    expect(called).toBe(false);
    expect(describeChatError(new ChatRequestError("Expired", 401)).ended).toBe(
      true
    );
    expect(
      describeChatError(new ChatRequestError("Quota", 429, "SESSION_QUOTA"))
        .ended
    ).toBe(true);
    expect(
      describeChatError(
        new ChatRequestError("Quota", 429, "SESSION_QUOTA", Date.now() + 1000)
      ).ended
    ).toBe(false);
  });

  test("request errors, unavailability, conflicts, and timeouts have distinct handling", () => {
    expect(
      describeChatError(new ChatRequestError("Invalid message", 400)).message
    ).toBe("Invalid message");
    expect(
      describeChatError(new ChatRequestError("Too large", 413)).retryable
    ).toBe(false);
    expect(
      describeChatError(new ChatRequestError("Forbidden", 403)).retryable
    ).toBe(false);
    expect(
      describeChatError(
        new ChatRequestError("Conflict", 409, "REQUEST_CONFLICT")
      ).ended
    ).toBe(true);
    expect(
      describeChatError(
        new ChatRequestError("Busy", 409, "REQUEST_IN_PROGRESS")
      ).retryable
    ).toBe(true);
    expect(
      describeChatError(new ChatRequestError("Offline", 503)).message
    ).toContain("temporarily unavailable");
    expect(
      describeChatError(new ChatRequestError("Timeout", 504)).retryable
    ).toBe(true);
  });

  test("malformed and mismatched replies cannot be presented as confirmed turns", () => {
    for (const value of [
      null,
      {},
      { ...session(), remainingTurns: 4 },
      { ...session(), expiresAt: "invalid" }
    ])
      expect(() => parseSession(value)).toThrow();
    for (const value of [
      null,
      {},
      { ...answer(), requestId: "different" },
      { ...answer(), usage: { remainingTurns: -1 } }
    ])
      expect(() => parseAnswer(value, request.requestId)).toThrow();
  });

  test("network/JSON errors are retryable and oversized messages never reach the service", async () => {
    const client = createChatClient("http://localhost:3000", (async () => {
      throw new Error("Network unavailable");
    }) as typeof fetch);
    await expect(
      client.sendTurn(session(), request, signal())
    ).rejects.toMatchObject({ status: 0 });
    const malformed = createChatClient(
      "http://localhost:3000",
      (async () => new Response("<html>not JSON</html>")) as typeof fetch
    );
    await expect(
      malformed.sendTurn(session(), request, signal())
    ).rejects.toBeInstanceOf(ChatRequestError);
    let called = false;
    const oversized = createChatClient("http://localhost:3000", (async () => {
      called = true;
      return Response.json(answer());
    }) as typeof fetch);
    await expect(
      oversized.sendTurn(
        session(),
        { ...request, message: "x".repeat(2001) },
        signal()
      )
    ).rejects.toMatchObject({ status: 413 });
    await expect(
      oversized.sendTurn(
        session(),
        { ...request, message: "\u0000".repeat(2000) },
        signal()
      )
    ).rejects.toMatchObject({ status: 413 });
    expect(called).toBe(false);
  });

  test("only returned official HTTPS links can become clickable", () => {
    expect(
      isOfficialBjcpLink("https://www.bjcp.org/style/2026/M2/M2A/cyser/")
    ).toBe(true);
    for (const url of [
      "javascript:alert(1)",
      "http://www.bjcp.org/",
      "https://www.bjcp.org.evil.test/",
      "https://meadtools.com/",
      "https://user:password@www.bjcp.org/"
    ])
      expect(isOfficialBjcpLink(url)).toBe(false);
  });
});

describe("session connection failures", () => {
  test("a failed session request says the message was not sent and allows retry", async () => {
    const client = createChatClient("http://localhost:3000", (async () => {
      throw new Error("Network unavailable");
    }) as typeof fetch);
    const error = await client
      .createSession(new AbortController().signal)
      .catch((caught) => caught);

    expect(error).toBeInstanceOf(ChatRequestError);
    expect(error.code).toBe("SESSION_UNREACHABLE");
    const detail = describeChatError(error);
    expect(detail.retryable).toBe(true);
    expect(detail.ended).toBe(false);
    expect(detail.message).toContain("hasn’t been sent");
  });
});
