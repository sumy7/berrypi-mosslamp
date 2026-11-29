import type { AppModule } from "../types.ts";
import { translations } from "./i18n/index.ts";
import { NetworkWidget, ResourcesWidget, SamplingWidget, ThermalWidget } from "./widgets.tsx";
import { SystemDashboard } from "./screen.tsx";

export const systemApp = {
  id: "system",
  launcher: { shortcut: "d" },
  Screen: SystemDashboard,
  translations,
  widgets: { network: NetworkWidget, resources: ResourcesWidget, sampling: SamplingWidget, thermal: ThermalWidget },
} as const satisfies AppModule;
