import type { ResourceLanguage } from "i18next";
import type { ComponentType } from "react";
import type { Locale } from "../i18n/locales.ts";

export type ScreenProps = { width: number; height: number };

export type WidgetProps = ScreenProps & {
  x: number;
  y: number;
  mode: "overview" | "compact";
};

type Widgets = Readonly<Record<string, ComponentType<WidgetProps>>>;

type LaunchableApp = {
  launcher: { shortcut: string; open?: () => void };
  Screen: ComponentType<ScreenProps>;
  translations: Record<Locale, ResourceLanguage & { launcher: { title: string; description: string } }>;
  widgets?: Widgets;
};

type WidgetApp = {
  launcher?: never;
  Screen?: ComponentType<ScreenProps>;
  translations: Record<Locale, ResourceLanguage>;
  widgets: Widgets;
};

export type AppModule = { id: string } & (LaunchableApp | WidgetApp);
