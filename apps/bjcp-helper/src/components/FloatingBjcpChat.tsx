import { lazy, Suspense, useCallback, useState, type ReactNode } from "react";
import { MessageCircle, X } from "lucide-react";
import { useBjcpChat } from "@/hooks/useBjcpChat";
import { ChatLauncherContext } from "@/hooks/useChatLauncher";
import { Button } from "./ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "./ui/popover";
import { Skeleton } from "./ui/skeleton";

const AnonymousBjcpChat = lazy(() => import("./AnonymousBjcpChat"));

export default function BjcpChatProvider({
  children
}: {
  children: ReactNode;
}) {
  const chat = useBjcpChat();
  const [draft, setDraft] = useState("");
  const [open, setOpen] = useState(false);
  const [visited, setVisited] = useState(false);
  const canDraft = !chat.ended && !chat.busy && !chat.hasPending;

  const openChat = useCallback(
    (message?: string) => {
      if (message && canDraft) setDraft(message);
      setVisited(true);
      setOpen(true);
    },
    [canDraft]
  );

  return (
    <ChatLauncherContext.Provider value={openChat}>
      {children}
      <Popover
        open={open}
        onOpenChange={(value) => {
          setOpen(value);
          if (value) setVisited(true);
        }}
      >
        <PopoverTrigger asChild>
          <Button
            aria-label="Ask about your mead"
            className="fixed right-4 bottom-4 z-40 rounded-full shadow-lg data-[state=open]:invisible lg:right-6 lg:bottom-6 lg:size-12"
          >
            <MessageCircle aria-hidden="true" className="size-4 lg:size-5" />
            <span className="lg:sr-only">Chat</span>
          </Button>
        </PopoverTrigger>

        {visited && (
          <PopoverContent
            side="top"
            align="end"
            sideOffset={-48}
            collisionPadding={12}
            aria-label="Mead category chat"
            className="h-[min(40rem,calc(100dvh-2rem))] w-[min(28rem,calc(100vw-2rem))] overflow-hidden rounded-xl p-0 shadow-xl"
            onInteractOutside={(event) => event.preventDefault()}
            onOpenAutoFocus={(event) => {
              const composer =
                event.currentTarget instanceof HTMLElement
                  ? event.currentTarget.querySelector<HTMLTextAreaElement>(
                      "[data-chat-composer]"
                    )
                  : null;
              if (composer && window.matchMedia?.("(pointer: fine)").matches) {
                event.preventDefault();
                composer.focus();
              }
            }}
          >
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label="Close chat"
              className="absolute top-2 right-2 z-10 size-8"
              onClick={() => setOpen(false)}
            >
              <X aria-hidden="true" className="size-4" />
            </Button>

            <Suspense fallback={<Skeleton className="m-4 h-64" />}>
              <AnonymousBjcpChat
                active={open}
                chat={chat}
                draft={draft}
                setDraft={setDraft}
              />
            </Suspense>
          </PopoverContent>
        )}
      </Popover>
    </ChatLauncherContext.Provider>
  );
}
