import { useState } from "react";
import { Info } from "lucide-react";
import { Button } from "./ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "./ui/tooltip";

export function HelpTooltip({
  label,
  children,
  descriptionId
}: {
  label: string;
  children: string;
  descriptionId?: string;
}) {
  const [open, setOpen] = useState(false);

  return (
    <>
      {descriptionId && (
        <span id={descriptionId} className="sr-only">
          {children}
        </span>
      )}

      <Tooltip open={open} onOpenChange={setOpen}>
        <TooltipTrigger asChild>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="size-7 shrink-0 text-muted-foreground"
            aria-label={`Help for ${label}`}
            onClick={() => setOpen(true)}
          >
            <Info aria-hidden="true" className="size-4" />
          </Button>
        </TooltipTrigger>

        <TooltipContent
          sideOffset={6}
          collisionPadding={16}
          className="max-w-xs text-sm leading-relaxed"
        >
          {children}
        </TooltipContent>
      </Tooltip>
    </>
  );
}
