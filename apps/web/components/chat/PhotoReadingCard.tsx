"use client";

import { useState } from "react";
import { useTranslation } from "react-i18next";
import type { ChatPhotoCheck } from "@meadtools/chat-domain";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";

/** Gravity is always written with three decimals, such as 1.050. */
function format(name: ChatPhotoCheck["name"], value: number): string {
  return name === "specific_gravity" ? value.toFixed(3) : String(value);
}

/**
 * Lets the brewer confirm or correct numbers read from their photo. It sends
 * them as an ordinary message, so the values used are always ones they sent.
 */
export function PhotoReadingCard({
  checks,
  disabled,
  onSend,
}: {
  checks: ChatPhotoCheck[];
  disabled: boolean;
  onSend: (message: string) => void;
}) {
  const { t } = useTranslation();
  const [values, setValues] = useState(() =>
    checks.map((check) =>
      check.action === "confirm" ? format(check.name, check.value) : "",
    ),
  );
  if (checks.some((check) => check.action === "ask_scale")) {
    return (
      <Card className="mt-2 w-full max-w-md shadow-none">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm">
            {t("chatbotTest.photo.whichScale")}
          </CardTitle>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-2">
          {(["specific_gravity", "brix"] as const).map((scale) => (
            <Button
              disabled={disabled}
              key={scale}
              onClick={() =>
                onSend(
                  t("chatbotTest.photo.scaleMessage", {
                    scale: t(`chatbotTest.photo.reading.${scale}`),
                  }),
                )
              }
              size="sm"
              type="button"
              variant="outline"
            >
              {t(`chatbotTest.photo.reading.${scale}`)}
            </Button>
          ))}
        </CardContent>
      </Card>
    );
  }

  // Accepts a decimal comma, which German keyboards type.
  const valid = values.every(
    (value) => value.trim() && Number.isFinite(Number(value.replace(",", "."))),
  );
  return (
    <Card className="mt-2 w-full max-w-md shadow-none">
      <CardHeader className="space-y-1 pb-2">
        <CardTitle className="text-sm">
          {t("chatbotTest.photo.checkTitle")}
        </CardTitle>
        <p className="text-sm text-muted-foreground">
          {t("chatbotTest.photo.checkDescription")}
        </p>
      </CardHeader>
      <CardContent>
        <form
          className="space-y-3"
          onSubmit={(event) => {
            event.preventDefault();
            if (!valid || disabled) return;
            onSend(
              t("chatbotTest.photo.confirmMessage", {
                values: checks
                  .map((check, index) =>
                    [
                      t(`chatbotTest.photo.reading.${check.name}`),
                      values[index]!.trim().replace(",", "."),
                      check.unit,
                    ]
                      .filter(Boolean)
                      .join(" "),
                  )
                  .join("; "),
              }),
            );
          }}
        >
          {checks.map((check, index) => (
            <label className="grid gap-1 text-sm font-medium" key={index}>
              <span>
                {t(`chatbotTest.photo.reading.${check.name}`)}
                {check.unit ? ` (${check.unit})` : ""}
              </span>
              <Input
                disabled={disabled}
                inputMode="decimal"
                onChange={(event) => {
                  const next = event.currentTarget.value;
                  setValues((current) =>
                    current.map((value, i) => (i === index ? next : value)),
                  );
                }}
                value={values[index]}
              />
              {check.action === "confirm" && check.low < check.high ? (
                <span className="text-xs font-normal text-muted-foreground">
                  {t("chatbotTest.photo.range", {
                    low: format(check.name, check.low),
                    high: format(check.name, check.high),
                  })}
                </span>
              ) : null}
            </label>
          ))}
          <Button disabled={disabled || !valid} size="sm" type="submit">
            {t("chatbotTest.photo.confirm")}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
