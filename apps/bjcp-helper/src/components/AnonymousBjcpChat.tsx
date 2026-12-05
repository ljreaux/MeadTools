import {
  type FormEvent,
  useEffect,
  useId,
  useLayoutEffect,
  useRef
} from "react";
import { LoaderCircle, MessageCircle, RotateCcw, Send } from "lucide-react";
import type { useBjcpChat } from "@/hooks/useBjcpChat";
import { ChatResponse } from "./ChatResponse";
import { Bubble, BubbleContent } from "./ui/bubble";
import { Message, MessageContent } from "./ui/message";
import { Alert, AlertDescription } from "./ui/alert";
import { Badge } from "./ui/badge";
import { Button } from "./ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle
} from "./ui/card";
import { HelpTooltip } from "./HelpTooltip";
import { Field, FieldLabel } from "./ui/field";
import { ScrollArea } from "./ui/scroll-area";
import { Textarea } from "./ui/textarea";

export default function AnonymousBjcpChat({
  active = true,
  chat,
  draft,
  setDraft
}: {
  active?: boolean;
  chat: ReturnType<typeof useBjcpChat>;
  draft: string;
  setDraft: (value: string) => void;
}) {
  const historyRef = useRef<HTMLDivElement>(null);
  const composerRef = useRef<HTMLTextAreaElement>(null);

  useLayoutEffect(() => {
    if (!active) return;
    const viewport = historyRef.current?.querySelector<HTMLDivElement>(
      '[data-slot="scroll-area-viewport"]'
    );
    if (!viewport) return;
    const exchanges = viewport.querySelectorAll<HTMLElement>("[data-exchange]");
    const latest = exchanges[exchanges.length - 1];
    const bottom = viewport.scrollHeight - viewport.clientHeight;
    if (!latest) {
      viewport.scrollTop = bottom;
      return;
    }
    // Show the start of the latest exchange; a long reply is read from its top
    // instead of landing on its last line.
    const top =
      latest.getBoundingClientRect().top -
      viewport.getBoundingClientRect().top +
      viewport.scrollTop -
      12;
    viewport.scrollTop = Math.min(top, bottom);
  }, [active, chat.exchanges, chat.busy, chat.failure, chat.ended]);
  // The first open renders after the lazy chunk loads, past the popover's own
  // autofocus. Skip coarse pointers so phones don't raise the keyboard.
  useEffect(() => {
    if (active && window.matchMedia?.("(pointer: fine)").matches)
      composerRef.current?.focus();
  }, [active]);
  const id = useId();
  const remaining = chat.session?.remainingTurns ?? 3;
  const locked = chat.busy || chat.hasPending || chat.ended;
  const needsRecovery = !!chat.failure || chat.ended;

  const reset = () => {
    chat.reset();
    setDraft("");
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (chat.send(draft)) setDraft("");
  };

  return (
    <Card className="h-full gap-3 overflow-hidden border-0 py-4 shadow-none">
      <CardHeader className="shrink-0 px-4 pr-12">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <CardTitle>Ask about your mead</CardTitle>
          <Badge variant="secondary">Anonymous</Badge>
        </div>

        <CardDescription>
          BJCP 2026 category guidance, powered by MeadTools.
        </CardDescription>
      </CardHeader>

      <CardContent className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-4">
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2">
          <p role="status" className="text-sm font-medium">
            {chat.expired
              ? "Session expired"
              : chat.session?.remainingTurns === 0
                ? "0 messages remaining"
                : chat.ended
                  ? "Conversation ended"
                  : `${remaining} ${remaining === 1 ? "message" : "messages"} remaining`}
          </p>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={chat.busy}
            className={
              chat.ended || !chat.exchanges.length ? "invisible" : undefined
            }
            onClick={reset}
          >
            <RotateCcw aria-hidden="true" className="size-4" /> New conversation
          </Button>
        </div>

        <ScrollArea
          ref={historyRef}
          className="min-h-32 flex-1 rounded-lg bg-muted/30"
        >
          <div
            role="log"
            aria-label="BJCP conversation"
            aria-live="polite"
            className="space-y-4 p-3"
          >
            {chat.exchanges.length === 0 && (
              <div className="space-y-3 py-6 text-center">
                <MessageCircle
                  aria-hidden="true"
                  className="mx-auto size-7 text-muted-foreground"
                />
                <p className="text-sm font-medium">What’s in your mead?</p>
                <p className="text-sm leading-relaxed text-muted-foreground">
                  Tell us the ingredients, sweetness, and any special processes.
                  You can ask two follow-up questions.
                </p>
              </div>
            )}

            {chat.exchanges.map((exchange) => (
              <div
                key={exchange.request.requestId}
                data-exchange
                className="space-y-3"
              >
                <Message align="end" aria-label="Your message">
                  <MessageContent>
                    <Bubble align="end" variant="tinted">
                      <BubbleContent className="whitespace-pre-wrap">
                        {exchange.request.message}
                      </BubbleContent>
                    </Bubble>
                  </MessageContent>
                </Message>

                {exchange.response && (
                  <Message aria-label="BJCP reply">
                    <MessageContent>
                      <Bubble variant="outline" className="w-full max-w-full">
                        <BubbleContent className="w-full py-3">
                          <ChatResponse text={exchange.response.answer} />
                          {exchange.response.questions.some(
                            (question) =>
                              !exchange.response!.answer.includes(question)
                          ) && (
                            <ul className="mt-3 list-disc space-y-2 pl-5 text-sm">
                              {exchange.response.questions
                                .filter(
                                  (question) =>
                                    !exchange.response!.answer.includes(
                                      question
                                    )
                                )
                                .map((question, index) => (
                                  <li key={index}>
                                    <ChatResponse text={question} />
                                  </li>
                                ))}
                            </ul>
                          )}
                        </BubbleContent>
                      </Bubble>
                    </MessageContent>
                  </Message>
                )}
              </div>
            ))}
            {chat.busy && (
              <p
                role="status"
                className="flex items-center gap-2 text-sm text-muted-foreground"
              >
                <LoaderCircle
                  aria-hidden="true"
                  className="size-4 animate-spin"
                />{" "}
                Getting a reply…
              </p>
            )}
            {chat.failure && (
              <Alert
                variant="destructive"
                className="border-destructive/20 bg-background"
              >
                <AlertDescription className="text-sm leading-relaxed">
                  {chat.failure.message}
                </AlertDescription>
              </Alert>
            )}

            {chat.expired && !chat.failure && (
              <p
                role="status"
                className="text-sm leading-relaxed text-muted-foreground"
              >
                This session has expired. Start a new conversation to continue.
              </p>
            )}

            {chat.session?.remainingTurns === 0 &&
              !chat.expired &&
              !chat.failure && (
                <p
                  role="status"
                  className="text-sm leading-relaxed text-muted-foreground"
                >
                  You’ve used all three messages. You can start a new
                  conversation, subject to availability.
                </p>
              )}
          </div>
        </ScrollArea>

        {needsRecovery ? (
          <div className="shrink-0 border-t pt-3">
            {chat.ended ? (
              <Button type="button" className="w-full" onClick={reset}>
                <RotateCcw aria-hidden="true" className="size-4" />
                New conversation
              </Button>
            ) : chat.failure?.canEdit ? (
              <Button
                type="button"
                variant="outline"
                className="w-full"
                onClick={() => {
                  const message = chat.editPending();
                  if (message !== null) {
                    setDraft(message);
                    requestAnimationFrame(() => composerRef.current?.focus());
                  }
                }}
              >
                Edit message
              </Button>
            ) : chat.failure?.retryable ? (
              <Button
                type="button"
                variant="outline"
                className="w-full tabular-nums"
                disabled={chat.busy || chat.cooldown > 0}
                onClick={chat.retry}
              >
                <RotateCcw aria-hidden="true" className="size-4" />
                {chat.cooldown > 0
                  ? `Retry in ${chat.cooldown}s`
                  : "Retry same message"}
              </Button>
            ) : (
              <p className="text-center text-sm text-muted-foreground">
                The helper form is still available.
              </p>
            )}
          </div>
        ) : (
          <form onSubmit={submit} className="shrink-0 space-y-2">
            <Field>
              <FieldLabel htmlFor={id} className="sr-only">
                Your mead description or follow-up
              </FieldLabel>
              <Textarea
                ref={composerRef}
                id={id}
                data-chat-composer
                value={draft}
                maxLength={2000}
                rows={3}
                className="max-h-32 min-h-20 resize-none"
                readOnly={locked}
                aria-describedby={`${id}-limit ${id}-keyboard`}
                placeholder="For example: a semi-sweet mead with pears and vanilla."
                onChange={(event) => setDraft(event.target.value)}
                onKeyDown={(event) => {
                  if (
                    event.key === "Enter" &&
                    !event.shiftKey &&
                    !event.nativeEvent.isComposing &&
                    event.nativeEvent.keyCode !== 229
                  ) {
                    event.preventDefault();
                    if (!locked && draft.trim() && !event.repeat)
                      event.currentTarget.form?.requestSubmit();
                  }
                }}
              />
            </Field>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs leading-relaxed text-muted-foreground">
                <p id={`${id}-keyboard`}>
                  Enter to send · Shift+Enter for a new line
                </p>
                <p id={`${id}-limit`}>{draft.length} / 2,000</p>
              </div>
              <Button type="submit" disabled={locked || !draft.trim()}>
                {chat.busy ? (
                  <LoaderCircle
                    aria-hidden="true"
                    className="size-4 animate-spin"
                  />
                ) : (
                  <Send aria-hidden="true" className="size-4" />
                )}
                Send
              </Button>
            </div>
          </form>
        )}

        <div className="flex shrink-0 items-center gap-1 text-xs text-muted-foreground">
          <span>About this chat</span>
          <HelpTooltip label="chat privacy and limits">
            BJCP category guidance only. MeadTools processes and temporarily
            retains messages for this conversation. Sessions allow an initial
            message and two follow-ups, expire after 30 minutes, and are lost
            when you reload.
          </HelpTooltip>
        </div>
      </CardContent>
    </Card>
  );
}
