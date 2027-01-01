import type {
  BjcpChatSessionResponse,
  BjcpChatTurnRequestBody,
  BjcpChatTurnResponse
} from "@meadtools/api-contract/contracts";

export type ChatSession = BjcpChatSessionResponse;
export type ChatRequest = BjcpChatTurnRequestBody;
/** The parts of the reply the chat shows and checks. */
export type ChatAnswer = Omit<BjcpChatTurnResponse, "classification">;

export class ChatRequestError extends Error {
  readonly status: number;
  readonly code: string;
  readonly retryAt: number | null;

  constructor(
    message: string,
    status = 0,
    code = "REQUEST_FAILED",
    retryAt: number | null = null
  ) {
    super(message);
    this.name = "ChatRequestError";
    this.status = status;
    this.code = code;
    this.retryAt = retryAt;
  }
}

function retryTime(
  response: Response,
  seconds: unknown,
  now: number
): number | null {
  const header = response.headers.get("Retry-After");
  if (header) {
    const numeric = Number(header);
    if (Number.isFinite(numeric) && numeric >= 0) return now + numeric * 1000;
    const date = Date.parse(header);
    if (Number.isFinite(date)) return Math.max(now, date);
  }
  return typeof seconds === "number" && Number.isFinite(seconds) && seconds >= 0
    ? now + seconds * 1000
    : null;
}

const validTurns = (value: unknown): value is number =>
  Number.isInteger(value) && Number(value) >= 0 && Number(value) <= 3;
const validExpiry = (value: unknown): value is string =>
  typeof value === "string" && Number.isFinite(Date.parse(value));

export function parseSession(value: unknown): ChatSession {
  const session = value as Partial<ChatSession> | null;
  if (
    !session ||
    typeof session.token !== "string" ||
    !session.token ||
    !validExpiry(session.expiresAt) ||
    !validTurns(session.remainingTurns)
  )
    throw new ChatRequestError(
      "The chat service returned an invalid session. Please try again."
    );
  return session as ChatSession;
}

export function parseAnswer(value: unknown, requestId: string): ChatAnswer {
  const answer = value as Partial<ChatAnswer> | null;
  if (
    !answer ||
    answer.requestId !== requestId ||
    typeof answer.answer !== "string" ||
    !Array.isArray(answer.questions) ||
    !answer.questions.every((question) => typeof question === "string") ||
    !validTurns(answer.usage?.remainingTurns) ||
    !validExpiry(answer.expiresAt)
  )
    throw new ChatRequestError(
      "The reply could not be confirmed. Retry the same message to retrieve its result."
    );
  return answer as ChatAnswer;
}

export function describeChatError(error: ChatRequestError) {
  const exhausted =
    error.status === 429 &&
    error.code === "SESSION_QUOTA" &&
    error.retryAt === null;
  if (error.status === 401)
    return {
      message:
        "This chat session has expired or is no longer valid. Start a new conversation to continue.",
      retryable: false,
      ended: true
    };
  if (exhausted)
    return {
      message:
        "This conversation has used its three messages. You can still use the form or start a new conversation, subject to availability.",
      retryable: false,
      ended: true
    };
  if (error.status === 403)
    return {
      message:
        "Chat is not available from this site. The regular helper is still available.",
      retryable: false,
      ended: false
    };
  if (error.code === "SESSION_UNREACHABLE")
    return {
      message:
        "Chat couldn’t connect, so your message hasn’t been sent. Retry, or use the regular helper.",
      retryable: true,
      ended: false
    };
  if (error.status === 400 || error.status === 413)
    return { message: error.message, retryable: false, ended: false };
  if (error.code === "REQUEST_CONFLICT")
    return {
      message:
        "The service could not safely match this request. Start a new conversation rather than resending it as a new message.",
      retryable: false,
      ended: true
    };
  if (error.status === 409)
    return {
      message:
        "This message is still processing, or its outcome is uncertain. Wait, then retry the same message to check its result.",
      retryable: true,
      ended: false
    };
  if (error.status === 429)
    return {
      message:
        "Chat has reached a temporary usage limit. Please wait before retrying. The regular helper is still available.",
      retryable: true,
      ended: false
    };
  if (error.status === 503)
    return {
      message:
        "Chat is temporarily unavailable. You can retry later or use the regular helper.",
      retryable: true,
      ended: false
    };
  return {
    message:
      "We couldn’t confirm a reply. Retry the same message to check its result, or use the regular helper.",
    retryable: true,
    ended: false
  };
}

export function createChatClient(
  baseUrl: string,
  fetcher: typeof fetch = fetch
) {
  async function post(
    path: string,
    init: RequestInit,
    signal: AbortSignal
  ): Promise<unknown> {
    const controller = new AbortController();
    const abort = () => controller.abort();
    if (signal.aborted) abort();
    signal.addEventListener("abort", abort, { once: true });
    const timeout = setTimeout(abort, 45000);

    try {
      const response = await fetcher(
        `${baseUrl.replace(/\/$/, "")}/api/bjcp/chat/${path}`,
        {
          method: "POST",
          credentials: "omit",
          cache: "no-store",
          ...init,
          signal: controller.signal
        }
      );
      const payload = await response.json().catch(() => null);
      if (!response.ok) {
        const detail = payload?.error;
        throw new ChatRequestError(
          typeof detail?.message === "string"
            ? detail.message
            : "The chat request was rejected. Please try again.",
          response.status,
          typeof detail?.code === "string" ? detail.code : "REQUEST_FAILED",
          retryTime(response, detail?.retryAfterSeconds, Date.now())
        );
      }
      return payload;
    } catch (error) {
      if (error instanceof ChatRequestError) throw error;
      throw new ChatRequestError(
        "The chat service could not be reached. Please retry the same message.",
        0,
        "NETWORK"
      );
    } finally {
      clearTimeout(timeout);
      signal.removeEventListener("abort", abort);
    }
  }

  return {
    async createSession(signal: AbortSignal) {
      // Deliberately no body and no JSON Content-Type on session creation.
      try {
        return parseSession(await post("sessions", {}, signal));
      } catch (error) {
        // No turn was sent yet, so the message is safe to resend as-is.
        if (error instanceof ChatRequestError && error.code === "NETWORK")
          throw new ChatRequestError(
            error.message,
            0,
            "SESSION_UNREACHABLE"
          );
        throw error;
      }
    },
    async sendTurn(
      session: ChatSession,
      request: ChatRequest,
      signal: AbortSignal
    ) {
      if (Date.parse(session.expiresAt) <= Date.now())
        throw new ChatRequestError("Session expired.", 401, "SESSION_EXPIRED");
      const body = JSON.stringify(request);
      if (
        !request.message.trim() ||
        request.message.length > 2000 ||
        new TextEncoder().encode(body).length > 8192
      )
        throw new ChatRequestError(
          "Use a message of 1–2,000 characters and keep its encoded size below 8 KiB.",
          413,
          "TOO_LARGE"
        );
      return parseAnswer(
        await post(
          "turns",
          {
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${session.token}`
            },
            body
          },
          signal
        ),
        request.requestId
      );
    }
  };
}

export function isOfficialBjcpLink(url: string): boolean {
  try {
    const parsed = new URL(url);
    return (
      parsed.protocol === "https:" &&
      ["www.bjcp.org", "bjcp.org"].includes(parsed.hostname) &&
      !parsed.username &&
      !parsed.password &&
      !parsed.port
    );
  } catch {
    return false;
  }
}
