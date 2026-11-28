"use client";

import { type ReactNode, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import Link from "next/link";

import type { AccountBrewLinkedDevice } from "@/hooks/reactQuery/useAccountBrews";
import {
  useLinkHydrometerDeviceToAccountBrew,
  useUnlinkHydrometerDeviceFromAccountBrew
} from "@/hooks/reactQuery/useAccountBrews";
import {
  useHydrometerInfo,
  type Device
} from "@/hooks/reactQuery/useHydrometerInfo";
import { useBrewLogs, type Log } from "@/hooks/reactQuery/useHydrometerLogs";
import {
  HydrometerData,
  type TempUnits
} from "@/components/ispindel/HydrometerData";
import { Button } from "@/components/ui/button";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger
} from "@/components/ui/accordion";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle
} from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from "@/components/ui/select";
import { toast } from "@/hooks/use-toast";
import { buildWirelessHydrometerChartData } from "@meadtools/brew-domain/hydrometer";
export { buildWirelessHydrometerChartData } from "@meadtools/brew-domain/hydrometer";
import {
  buildManualBrewChartData,
  manualTemperatureUnit,
  type BrewChartEntry
} from "@meadtools/brew-domain/brew-charts";
export { buildManualBrewChartData } from "@meadtools/brew-domain/brew-charts";
import { L_TO_VOLUME } from "@meadtools/core/recipe";
import type { VolumeUnit } from "@/types/recipeData";
import type { BrewViewLog } from "@/types/brewView";

type WirelessLog = {
  datetime: string;
  temperature: number;
  temp_units?: BrewViewLog["temp_units"];
  battery?: number | null;
  gravity: number;
  calculated_gravity: number | null;
};

function getWirelessTemperatureUnits(logs: WirelessLog[]): TempUnits {
  const logUnits = logs.find(
    (log) =>
      log.temp_units === "F" || log.temp_units === "C" || log.temp_units === "K"
  )?.temp_units;

  return logUnits ?? "F";
}

export function BrewTimelineCharts({
  brewId,
  entries,
  linkedDevices,
  volumeUnit = "L"
}: {
  brewId: string;
  entries: BrewChartEntry[];
  linkedDevices: AccountBrewLinkedDevice[];
  volumeUnit?: VolumeUnit;
}) {
  const { data: logs = [], isLoading: logsLoading } = useBrewLogs(brewId);

  return (
    <div className="space-y-4">
      <HydrometerLinkPanel
        brewId={brewId}
        linkedDevices={linkedDevices}
        logs={logs}
        logsLoading={logsLoading}
      />

      <BrewTimelineChartsView
        entries={entries}
        logs={logs}
        logsLoading={logsLoading}
        volumeUnit={volumeUnit}
      />
    </div>
  );
}

export function BrewTimelineChartsView({
  entries,
  logs,
  logsLoading = false,
  volumeUnit = "L"
}: {
  entries: BrewChartEntry[];
  logs: WirelessLog[];
  logsLoading?: boolean;
  volumeUnit?: VolumeUnit;
}) {
  const { t } = useTranslation();
  const manualChartData = useMemo(
    () =>
      buildManualBrewChartData(entries).map((point) => ({
        ...point,
        volume:
          typeof point.volume === "number"
            ? point.volume * L_TO_VOLUME[volumeUnit]
            : point.volume
      })),
    [entries, volumeUnit]
  );
  const wirelessChartData = useMemo(
    () => buildWirelessHydrometerChartData(logs),
    [logs]
  );
  const manualTempUnits = useMemo(
    () => manualTemperatureUnit(entries),
    [entries]
  );
  const wirelessTempUnits = useMemo(
    () => getWirelessTemperatureUnits(logs),
    [logs]
  );

  return (
    <div className="space-y-4">
      {logsLoading || wirelessChartData.length ? (
        <ChartSection
          title={t(
            "brews.charts.wirelessTitle",
            "Wireless hydrometer readings"
          )}
        >
          <HydrometerData
            chartData={wirelessChartData}
            tempUnits={wirelessTempUnits}
            loading={logsLoading}
            volumeUnit={volumeUnit}
            name={t(
              "brews.charts.wirelessTitle",
              "Wireless hydrometer readings"
            )}
          />
        </ChartSection>
      ) : (
        <div className="rounded-lg border border-dashed border-border p-6 text-sm text-muted-foreground">
          {t(
            "brews.charts.noWirelessReadings",
            "No wireless hydrometer readings are associated with this brew."
          )}
        </div>
      )}

      {manualChartData.length ? (
        <ChartSection
          title={t("brews.charts.manualTitle", "Manual timeline readings")}
        >
          <HydrometerData
            chartData={manualChartData}
            tempUnits={manualTempUnits}
            name={t("brews.charts.manualTitle", "Manual timeline readings")}
            volumeUnit={volumeUnit}
          />
        </ChartSection>
      ) : (
        <div className="rounded-lg border border-dashed border-border p-6 text-sm text-muted-foreground">
          {t(
            "brews.charts.noManualReadings",
            "No manual gravity, temperature, or pH readings have been logged yet."
          )}
        </div>
      )}
    </div>
  );
}

function ChartSection({
  title,
  children
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <Accordion type="single" defaultValue="chart" collapsible>
      <AccordionItem value="chart">
        <AccordionTrigger>{title}</AccordionTrigger>
        <AccordionContent>{children}</AccordionContent>
      </AccordionItem>
    </Accordion>
  );
}

function HydrometerLinkPanel({
  brewId,
  linkedDevices,
  logs,
  logsLoading
}: {
  brewId: string;
  linkedDevices: AccountBrewLinkedDevice[];
  logs: Log[];
  logsLoading: boolean;
}) {
  const { t } = useTranslation();
  const { data: hydrometerInfo, isLoading } = useHydrometerInfo();
  const linkDevice = useLinkHydrometerDeviceToAccountBrew();
  const unlinkDevice = useUnlinkHydrometerDeviceFromAccountBrew();
  const devices = hydrometerInfo?.devices ?? [];
  const linkableDevices = devices.filter((device) => !device.brew_id);
  const [selectedDeviceId, setSelectedDeviceId] = useState("");
  const selectedDevice = linkableDevices.find(
    (device) => device.id === selectedDeviceId
  );
  const hasActiveLinkedDevice = linkedDevices.length > 0;
  const linkedNames = linkedDevices
    .map((device) => device.device_name || device.id)
    .join(", ");
  const logDeviceIds = Array.from(
    new Set(logs.map((log) => log.device_id).filter(Boolean))
  );
  const logDeviceNames = logDeviceIds.map((deviceId) => {
    const device = devices.find((item) => item.id === deviceId);
    return device?.device_name || deviceId;
  });
  const logDeviceLabel = logDeviceNames.join(", ");
  const hasWirelessBrew = hasActiveLinkedDevice || logs.length > 0;
  const linkedDevice = linkedDevices[0];

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          {t("brews.charts.hydrometerLinkTitle", "Wireless hydrometer")}
        </CardTitle>
        <CardDescription className="space-y-1">
          <span className="block">
            {linkedDevices.length
              ? t(
                  "brews.charts.activeLinkedDevices",
                  "Active device: {{devices}}",
                  {
                    devices: linkedNames
                  }
                )
              : t(
                  "brews.charts.noActiveLinkedDevice",
                  "No active wireless hydrometer device is attached to this brew."
                )}
          </span>
          {logDeviceNames.length ? (
            <span className="block">
              {t(
                "brews.charts.historicalWirelessLogs",
                "Wireless logs are associated with this brew from: {{devices}}.",
                { devices: logDeviceLabel }
              )}
            </span>
          ) : null}
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-3 sm:flex-row sm:items-center">
        {hasWirelessBrew ? (
          <>
            <Button variant="secondary" asChild>
              <Link href={`/account/hydrometer/logs/${brewId}`}>
                {t("brews.charts.openHydrometerBrew", "Open hydrometer brew")}
              </Link>
            </Button>

            {linkedDevice ? (
              <Button
                type="button"
                variant="destructive"
                disabled={unlinkDevice.isPending}
                onClick={async () => {
                  try {
                    await unlinkDevice.mutateAsync({
                      brewId,
                      deviceId: linkedDevice.id
                    });
                    toast({
                      description: t(
                        "brews.charts.unlinkedHydrometerToast",
                        "Hydrometer unlinked. Existing wireless logs remain with this brew."
                      )
                    });
                  } catch (error) {
                    console.error(error);
                    toast({
                      description: t("error", "Something went wrong."),
                      variant: "destructive"
                    });
                  }
                }}
              >
                {unlinkDevice.isPending
                  ? t("brews.charts.unlinkingHydrometer", "Unlinking...")
                  : t("brews.charts.unlinkHydrometer", "Unlink hydrometer")}
              </Button>
            ) : null}
          </>
        ) : logsLoading ? (
          <div className="text-sm text-muted-foreground">
            {t(
              "brews.charts.checkingWirelessBrew",
              "Checking wireless hydrometer status..."
            )}
          </div>
        ) : (
          <>
            <Select
              value={selectedDeviceId}
              onValueChange={setSelectedDeviceId}
              disabled={
                isLoading || linkDevice.isPending || !linkableDevices.length
              }
            >
              <SelectTrigger className="w-full sm:max-w-md">
                <SelectValue
                  placeholder={
                    linkableDevices.length
                      ? t(
                          "brews.charts.selectDevice",
                          "Select a hydrometer device"
                        )
                      : t(
                          "brews.charts.noAvailableDevices",
                          "No available hydrometer devices"
                        )
                  }
                />
              </SelectTrigger>
              <SelectContent>
                {linkableDevices.map((device) => (
                  <SelectItem key={device.id} value={device.id}>
                    {formatDeviceOption(device, brewId)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Button
              type="button"
              disabled={!selectedDevice || linkDevice.isPending}
              onClick={async () => {
                if (!selectedDevice) return;
                try {
                  const result = await linkDevice.mutateAsync({
                    brewId,
                    deviceId: selectedDevice.id
                  });
                  toast({
                    description:
                      result.adopted_count > 0
                        ? t(
                            "brews.charts.linkedHydrometerToast",
                            "Linked hydrometer and adopted {{count}} log entries.",
                            { count: result.adopted_count }
                          )
                        : t(
                            "brews.charts.linkedHydrometerNoLogsToast",
                            "Linked hydrometer. New readings will appear here as they are recorded."
                          )
                  });
                } catch (error) {
                  console.error(error);
                  toast({
                    description: t("error", "Something went wrong."),
                    variant: "destructive"
                  });
                }
              }}
            >
              {linkDevice.isPending
                ? t("linking", "Linking...")
                : t("brews.charts.linkDevice", "Link hydrometer")}
            </Button>
          </>
        )}
      </CardContent>
    </Card>
  );
}

function formatDeviceOption(device: Device, currentBrewId: string) {
  const name = device.device_name || device.id;
  if (device.brew_id === currentBrewId) return `${name} (linked here)`;
  if (device.brews?.name) return `${name} (${device.brews.name})`;
  if (device.brew_id) return `${name} (linked brew)`;
  return `${name} (unassigned)`;
}
