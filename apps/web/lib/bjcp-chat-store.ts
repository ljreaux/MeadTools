import { createHash, randomBytes } from "node:crypto";
import { Prisma, type PrismaClient } from "@prisma/client";
import { bjcpAnonymousLimits, type BjcpChatMessage } from "@meadtools/bjcp-domain";
import { bjcpChatTurnResponseSchema } from "@meadtools/api-contract/bjcp";
import { BjcpHttpError } from "./bjcp-http";
type Tx = Prisma.TransactionClient;
type Pricing = {
    model: string;
    version: string;
    input: bigint;
    output: bigint;
};
const hash = (s: string) => createHash("sha256").update(s).digest("hex");
const minute = 60000, hour = 60 * minute, day = 24 * hour;
export function bjcpTokenCost(inputTokens: number, outputTokens: number, price: Pricing) {
    return (BigInt(inputTokens) * price.input + BigInt(outputTokens) * price.output + BigInt(999999)) / BigInt(1000000);
}
export function createBjcpChatStore(db: PrismaClient, clock = () => new Date()) {
    async function serialized<T>(fn: (tx: Tx, now: Date) => Promise<T>) {
        return db.$transaction(async (tx) => {
            // Low-volume anonymous admission is serialized globally across instances.
            await tx.$queryRaw `SELECT 1 AS locked FROM pg_advisory_xact_lock(620, 1)`;
            return fn(tx, clock());
        }, { maxWait: 5000, timeout: 10000 });
    }
    async function enabled(tx: Tx) {
        if (!(await tx.bjcpChatControl.findUnique({ where: { id: true } }))?.enabled)
            throw new BjcpHttpError(503, "CHAT_DISABLED", "BJCP chat is currently unavailable. The deterministic helper remains available.");
    }
    async function cleanup(tx: Tx, now: Date) {
        await tx.bjcpChatTurn.updateMany({ where: { OR: [{ session: { expires_at: { lte: now } } }, { session_id: null }] }, data: { response: Prisma.DbNull, request_hash: "" } });
        await tx.bjcpChatSession.deleteMany({ where: { expires_at: { lte: now } } });
        await tx.bjcpRateBucket.deleteMany({ where: { expires_at: { lte: now } } });
        await tx.bjcpChatTurn.updateMany({ where: { created_at: { lt: new Date(+now - 2 * day) }, ip_hash: { not: "" } }, data: { ip_hash: "" } });
        await tx.bjcpChatTurn.deleteMany({ where: { created_at: { lt: new Date(+now - 90 * day) } } });
    }
    async function bucket(tx: Tx, subject: string, label: string, span: number, limit: number, now: Date) {
        const start = Math.floor(+now / span) * span;
        const key = `${label}:${subject}:${start}`;
        const row = await tx.bjcpRateBucket.findUnique({ where: { key } });
        if ((row?.count ?? 0) >= limit)
            throw new BjcpHttpError(429, subject.startsWith("session:") ? "SESSION_QUOTA" : "IP_QUOTA", "BJCP request limit reached. Please try again later.", Math.ceil((start + span - +now) / 1000));
        await tx.bjcpRateBucket.upsert({ where: { key }, create: { key, count: 1, expires_at: new Date(start + span) }, update: { count: { increment: 1 } } });
    }
    async function session(tx: Tx, token: string, ip: string, origin: string, now: Date) {
        if (!/^bjcp_[A-Za-z0-9_-]{43}$/.test(token))
            throw new BjcpHttpError(401, "INVALID_SESSION", "Start a new BJCP chat session.");
        const row = await tx.bjcpChatSession.findUnique({ where: { token_hash: hash(token) } });
        if (!row || row.expires_at <= now || row.ip_hash !== ip || row.origin !== origin)
            throw new BjcpHttpError(401, "INVALID_SESSION", "This chat session expired or is unavailable. Start a new session.");
        return row;
    }
    return {
        async deterministic(ip: string) {
            return serialized(async (tx, now) => { await bucket(tx, ip, "deterministic", minute, 60, now); });
        },
        async issue(ip: string, origin: string) {
            return serialized(async (tx, now) => {
                await enabled(tx);
                await cleanup(tx, now);
                await bucket(tx, ip, "issue-hour", hour, 5, now);
                await bucket(tx, ip, "issue-day", day, 20, now);
                await bucket(tx, "global", "issue-global", hour, 100, now);
                const token = `bjcp_${randomBytes(32).toString("base64url")}`;
                const row = await tx.bjcpChatSession.create({ data: { token_hash: hash(token), ip_hash: ip, origin, created_at: now, expires_at: new Date(+now + bjcpAnonymousLimits.sessionMinutes * minute) } });
                return { token, expiresAt: row.expires_at.toISOString(), remainingTurns: bjcpAnonymousLimits.turnsPerSession };
            });
        },
        async admit(token: string, ip: string, origin: string, requestId: string, message: string, price: Pricing) {
            return serialized(async (tx, now) => {
                await enabled(tx);
                await cleanup(tx, now);
                const s = await session(tx, token, ip, origin, now);
                const requestHash = hash(message);
                const previous = await tx.bjcpChatTurn.findUnique({ where: { session_id_request_id: { session_id: s.id, request_id: requestId } } });
                if (previous) {
                    if (previous.request_hash !== requestHash)
                        throw new BjcpHttpError(409, "REQUEST_CONFLICT", "Request ID was already used with different input.");
                    if (previous.response)
                        return { replay: bjcpChatTurnResponseSchema.parse({ ...(previous.response as Prisma.JsonObject), usage: { remainingTurns: Math.max(0, bjcpAnonymousLimits.turnsPerSession - s.turn_count) } }) };
                    throw new BjcpHttpError(409, "REQUEST_IN_PROGRESS", "This request is pending or its outcome is uncertain. Do not automatically replay it.", 2);
                }
                if (s.turn_count >= bjcpAnonymousLimits.turnsPerSession)
                    throw new BjcpHttpError(429, "SESSION_QUOTA", "This session reached its turn limit.");
                await bucket(tx, `session:${s.id}`, "turn-minute", minute, 5, now);
                await bucket(tx, ip, "turn-hour", hour, 30, now);
                await bucket(tx, ip, "turn-day", day, 100, now);
                const lease = { completed_at: null, lease_expires_at: { gt: now } };
                if (await tx.bjcpChatTurn.count({ where: { ...lease, session_id: s.id } }) >= 1 ||
                    await tx.bjcpChatTurn.count({ where: { ...lease, ip_hash: ip } }) >= 2 ||
                    await tx.bjcpChatTurn.count({ where: lease }) >= 5)
                    throw new BjcpHttpError(429, "BUSY", "BJCP chat is busy. Please try again shortly.", 2);
                const reserved = bjcpTokenCost(bjcpAnonymousLimits.inputTokensPerCall * bjcpAnonymousLimits.providerCalls, bjcpAnonymousLimits.outputTokensPerCall * bjcpAnonymousLimits.providerCalls, price);
                const startDay = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
                const startMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
                const [totals] = await tx.$queryRaw<{
                    daily: bigint;
                    monthly: bigint;
                }[]> `SELECT
          COALESCE(SUM(CASE WHEN accounted_at >= ${startDay} OR actual_picousd IS NULL THEN COALESCE(actual_picousd,reserved_picousd) ELSE 0 END),0)::bigint AS daily,
          COALESCE(SUM(COALESCE(actual_picousd,reserved_picousd)),0)::bigint AS monthly
          FROM bjcp_chat_turns WHERE accounted_at >= ${startMonth} OR actual_picousd IS NULL`;
                if (reserved <= BigInt(0) || totals.daily + reserved > bjcpAnonymousLimits.dailyPicousd || totals.monthly + reserved > bjcpAnonymousLimits.monthlyPicousd)
                    throw new BjcpHttpError(503, "BUDGET_EXHAUSTED", "The BJCP chat budget is exhausted. The deterministic helper remains available.");
                const turn = await tx.bjcpChatTurn.create({ data: { session_id: s.id, request_id: requestId, request_hash: requestHash, ip_hash: ip, model: price.model, pricing_version: price.version, reserved_picousd: reserved, created_at: now, accounted_at: now, lease_expires_at: new Date(+now + 35000) } });
                await tx.bjcpChatSession.update({ where: { id: s.id }, data: { turn_count: { increment: 1 } } });
                const history = s.transcript as BjcpChatMessage[];
                return { turn, session: s, history: [...history, { role: "user" as const, content: message }], remainingTurns: bjcpAnonymousLimits.turnsPerSession - s.turn_count - 1 };
            });
        },
        async checkEnabled() { await enabled(db); },
        async finish(id: string, response: BjcpTurnResponse, history: BjcpChatMessage[], cost: bigint) {
            return serialized(async (tx, now) => {
                const turn = await tx.bjcpChatTurn.findUniqueOrThrow({ where: { id }, include: { session: true } });
                const active = turn.session && turn.session.expires_at > now;
                await tx.bjcpChatTurn.update({ where: { id }, data: { completed_at: now, accounted_at: now,
                        ...(cost <= turn.reserved_picousd && cost >= BigInt(0) ? { actual_picousd: cost } : {}),
                        response: active ? response as unknown as Prisma.InputJsonValue : Prisma.DbNull } });
                if (active)
                    await tx.bjcpChatSession.update({ where: { id: turn.session!.id }, data: { transcript: [...history, { role: "assistant", content: response.answer }] as unknown as Prisma.InputJsonValue } });
            });
        },
        async fail(id: string) {
            // Keep unknown provider spend reserved, even after the short concurrency lease ends.
            await db.bjcpChatTurn.update({ where: { id }, data: { response: Prisma.DbNull } });
        },
        async remove(token: string, ip: string, origin: string) {
            return serialized(async (tx, now) => {
                const s = await session(tx, token, ip, origin, now);
                await tx.bjcpChatTurn.updateMany({ where: { session_id: s.id }, data: { response: Prisma.DbNull, request_hash: "" } });
                await tx.bjcpChatSession.delete({ where: { id: s.id } });
            });
        },
        async purge() { return serialized(cleanup); },
    };
}
type BjcpTurnResponse = import("zod").infer<typeof bjcpChatTurnResponseSchema>;
