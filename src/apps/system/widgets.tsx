import type { ReactNode } from "react";
import type { TFunction } from "i18next";
import { useTranslation } from "react-i18next";
import { useDesktop } from "../../desktop/store.ts";
import type { Status } from "../../system/status.ts";
import { useTheme } from "../../ui/hooks.ts";
import { Label, position } from "../../ui/primitives.tsx";
import type { WidgetProps } from "../types.ts";

function number(value: number | null | undefined, suffix: string, decimals = 0) {
  return value != null && Number.isFinite(value) ? value.toFixed(decimals) + suffix : "--";
}

function speed(value: number | null | undefined) {
  if (value == null) return "--";
  if (value < 1000) return number(value, "B/s");
  if (value < 1_000_000) return number(value / 1000, "KB/s", 1);
  return number(value / 1_000_000, "MB/s", 1);
}

function networkName(t: TFunction<"system">, network: Status["network"] | undefined) {
  if (!network) return "--";
  if (!network.connected) return t("widget.network.offline");
  if (network.kind === "wifi") return "Wi-Fi";
  return network.kind === "ethernet" ? t("widget.network.ethernet") : t("widget.network.connected");
}

export function NetworkWidget({ x, y, width, height, mode }: WidgetProps): ReactNode {
  const { t } = useTranslation("system");
  const colors = useTheme();
  const network = useDesktop((state) => state.status?.network);
  const ip = `IP ${network?.ipv4 ?? "--"} · ${networkName(t, network)}`;
  const rates = `↑ ${speed(network?.txBytesPerSecond)}  ↓ ${speed(network?.rxBytesPerSecond)}`;
  return mode === "overview" ? (
    <>
      <Label x={x + 1} y={y} width={width - 27} fg={colors.accent}>{ip}</Label>
      <Label x={x + width - 25} y={y} width={24} fg={colors.muted} align="right">{rates}</Label>
    </>
  ) : (
    <>
      <Label x={x} y={y} width={width} fg={colors.ink}>{ip}</Label>
      {height > 1 && <Label x={x} y={y + 1} width={width} fg={colors.ink}>{rates}</Label>}
    </>
  );
}

export function ResourcesWidget({ x, y, width, height, mode }: WidgetProps): ReactNode {
  const { t } = useTranslation("system");
  const colors = useTheme();
  const status = useDesktop((state) => state.status);
  const resources = [
    ["CPU", number(status?.cpu.percent, "%")],
    [t("widget.resources.memory"), number(status?.memory.percent, "%")],
    [t("widget.resources.disk"), number(status?.disk.percent, "%")],
    [t("widget.resources.temperature"), number(status?.temperature.celsius, "°C", 1)],
  ];

  if (mode === "compact") {
    return resources.slice(0, height).map(([label, value], index) => (
      <Label key={index} x={x} y={y + index} width={width} fg={colors.ink}>{`${label} ${value}`}</Label>
    ));
  }

  const slotWidth = Math.floor(width / resources.length);
  return (
    <box {...position(x, y, width, height)} backgroundColor={colors.marker}>
      {resources.map(([label, value], index) => (
        <box key={index} {...position(index * slotWidth, 0, slotWidth, 2)}>
          <Label width={slotWidth} fg={colors.muted} align="center">{label}</Label>
          <Label y={1} width={slotWidth} fg={colors.accent} align="center">{value}</Label>
        </box>
      ))}
    </box>
  );
}

export function SamplingWidget({ x, y, width }: WidgetProps): ReactNode {
  const { t } = useTranslation("system");
  const colors = useTheme();
  const status = useDesktop((state) => state.status);
  const now = useDesktop((state) => state.now);
  const available = useDesktop((state) => state.samplingAvailable);
  const polling = useDesktop((state) => state.polling);
  if (available && status && now.getTime() - Date.parse(status.sampledAt) <= 10_000) return null;
  const text = status ? t("widget.status.lastReadings") : polling ? t("widget.status.reading") : t("widget.status.unavailable");
  return <Label x={x} y={y} width={width} fg={colors.chromeText} align="right">{text}</Label>;
}

export function ThermalWidget({ x, y, width }: WidgetProps): ReactNode {
  const { t } = useTranslation("system");
  const colors = useTheme();
  const temperature = useDesktop((state) => state.status?.temperature);
  const text = temperature?.undervoltage
    ? t("widget.alerts.undervoltage")
    : temperature?.throttled || temperature?.softLimit ? t("widget.alerts.thermalThrottling") : "";
  return text ? <Label x={x} y={y} width={width} fg={colors.alert}>{text}</Label> : null;
}
