import { createHmac } from "node:crypto";
import { isIP } from "node:net";
export class BjcpHttpError extends Error {
    constructor(readonly status: number, readonly code: string, message: string, readonly retryAfterSeconds?: number) { super(message); }
}
export const bjcpPublicCors = {
    "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type", "Access-Control-Expose-Headers": "ETag,Retry-After",
};
/** A POST may have an empty stream under Next.js even when no body was sent. */
export async function requireEmptyBjcpBody(request: Request, signal = AbortSignal.timeout(5000)): Promise<void> {
    const reader = request.body?.getReader();
    if (!reader) return;
    let onAbort: (() => void) | undefined;
    const aborted = new Promise<never>((_, reject) => {
        onAbort = () => {
            reject(new BjcpHttpError(504, "TIMEOUT", "Request body timed out."));
            void reader.cancel().catch(() => {});
        };
        signal.addEventListener("abort", onAbort, { once: true });
    });
    try {
        if (signal.aborted) throw new BjcpHttpError(504, "TIMEOUT", "Request body timed out.");
        for (;;) {
            const { done, value } = await Promise.race([reader.read(), aborted]);
            if (done) return;
            if (value.byteLength > 0) {
                await reader.cancel();
                throw new BjcpHttpError(400, "INVALID_INPUT", "Session creation accepts no body.");
            }
        }
    } finally {
        if (onAbort) signal.removeEventListener("abort", onAbort);
        reader.releaseLock();
    }
}

export async function readBjcpJson(request: Request, maxBytes: number, signal = AbortSignal.timeout(5000)): Promise<unknown> {
    if (request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json")
        throw new BjcpHttpError(400, "INVALID_INPUT", "Send an application/json request.");
    if (Number(request.headers.get("content-length")) > maxBytes)
        throw new BjcpHttpError(413, "TOO_LARGE", "Request is too large.");
    const reader = request.body?.getReader();
    if (!reader)
        throw new BjcpHttpError(400, "INVALID_INPUT", "A JSON body is required.");
    const chunks: Uint8Array[] = [];
    let size = 0;
    let onAbort: (() => void) | undefined;
    const aborted = new Promise<never>((_, reject) => {
        onAbort = () => {
            reject(new BjcpHttpError(504, "TIMEOUT", "Request body timed out."));
            void reader.cancel().catch(() => { });
        };
        signal.addEventListener("abort", onAbort, { once: true });
    });
    try {
        if (signal.aborted)
            throw new BjcpHttpError(504, "TIMEOUT", "Request body timed out.");
        for (;;) {
            const chunk = await Promise.race([reader.read(), aborted]);
            if (chunk.done)
                break;
            size += chunk.value.byteLength;
            if (size > maxBytes) {
                await reader.cancel();
                throw new BjcpHttpError(413, "TOO_LARGE", "Request is too large.");
            }
            chunks.push(chunk.value);
        }
        return JSON.parse(Buffer.concat(chunks).toString("utf8"));
    }
    catch (error) {
        if (error instanceof BjcpHttpError)
            throw error;
        throw new BjcpHttpError(400, "INVALID_INPUT", "Invalid JSON body.");
    }
    finally {
        if (onAbort)
            signal.removeEventListener("abort", onAbort);
        reader.releaseLock();
    }
}
export function bjcpErrorResponse(error: unknown, headers: Record<string, string>) {
    const e = error instanceof BjcpHttpError ? error : new BjcpHttpError(503, "SERVICE_UNAVAILABLE", "BJCP service is unavailable. Please try again later.");
    return Response.json({ error: { code: e.code, message: e.message, ...(e.retryAfterSeconds === undefined ? {} : { retryAfterSeconds: e.retryAfterSeconds }) } }, {
        status: e.status, headers: { ...headers, "Cache-Control": "no-store", ...(e.retryAfterSeconds === undefined ? {} : { "Retry-After": String(e.retryAfterSeconds) }) },
    });
}
/** Vercel overwrites its private forwarding header. Direct local requests use loopback. */
export function bjcpIpHash(request: Request, environment: Readonly<Record<string, string | undefined>> = process.env): string {
    const secret = environment.BJCP_CHAT_ABUSE_SECRET;
    if (!secret || secret.length < 32)
        throw new BjcpHttpError(503, "SERVICE_UNAVAILABLE", "Abuse controls are not configured.");
    let ip: string;
    if (environment.VERCEL === "1")
        ip = request.headers.get("x-vercel-forwarded-for")?.split(",")[0].trim() ?? "";
    else if (environment.NODE_ENV !== "production")
        ip = "127.0.0.1";
    else
        throw new BjcpHttpError(503, "SERVICE_UNAVAILABLE", "Trusted client addressing is unavailable.");
    if (!isIP(ip))
        throw new BjcpHttpError(503, "SERVICE_UNAVAILABLE", "Trusted client addressing is unavailable.");
    // URL normalization merges equivalent IPv6 spellings; mapped IPv4 shares its IPv4 bucket.
    if (isIP(ip) === 6) {
        const host = new URL(`http://[${ip}]`).hostname.slice(1, -1);
        const mapped = /^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/i.exec(host);
        if (mapped) {
            const n = parseInt(mapped[1], 16) * 65536 + parseInt(mapped[2], 16);
            ip = [24, 16, 8, 0].map(shift => (n >>> shift) & 255).join(".");
        }
        else
            ip = host;
    }
    return createHmac("sha256", secret).update(ip).digest("hex");
}
