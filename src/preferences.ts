import { mkdir, mkdtemp, readFile, rename, rm, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { petIds, type PetId } from "./apps/pet/model.ts";
import { defaultLocale, resolveLocale, type Locale } from "./i18n/locales.ts";
import { themes, type ThemeId } from "./ui/theme.ts";
import { weatherCities, type WeatherCity } from "./apps/weather/forecast.ts";

export type Preferences = {
  locale: Locale;
  theme: ThemeId;
  clockFormat: "24h" | "12h";
  showSeconds: boolean;
  weekStart: "sunday" | "monday";
  showWeather: boolean;
  weatherCity: WeatherCity;
  showPet: boolean;
  pet: PetId;
};

export const defaultPreferences: Readonly<Preferences> = Object.freeze({
  locale: defaultLocale,
  theme: "paper",
  clockFormat: "24h",
  showSeconds: false,
  weekStart: "sunday",
  showWeather: true,
  weatherCity: "system",
  showPet: false,
  pet: "mosslamp",
});

const pendingWrites = new Map<string, Promise<void>>();

function preferencePath(): string {
  const override = process.env.MOSSLAMP_PREFERENCES_PATH;
  return override ? resolve(override) : join(homedir(), ".config", "mosslamp", "preferences.json");
}

function validated(value: unknown): Preferences | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const { locale, theme, clockFormat, showSeconds, weekStart, showWeather, weatherCity, showPet, pet } = value as Partial<Preferences>;
  if (!theme || !themes.some((item) => item.id === theme) ||
      (clockFormat !== "24h" && clockFormat !== "12h") || typeof showSeconds !== "boolean" ||
      (weekStart !== "sunday" && weekStart !== "monday") || typeof showWeather !== "boolean" ||
      !weatherCity || !weatherCities.some((city) => city.id === weatherCity)) return null;
  return {
    locale: resolveLocale(locale), theme, clockFormat, showSeconds, weekStart, showWeather, weatherCity,
    showPet: typeof showPet === "boolean" ? showPet : defaultPreferences.showPet,
    pet: pet && petIds.includes(pet) ? pet : defaultPreferences.pet,
  };
}

export async function loadPreferences(): Promise<Preferences> {
  const path = preferencePath();
  await pendingWrites.get(path)?.catch(() => undefined);
  try {
    const text = await readFile(path, "utf8");
    return validated(JSON.parse(text)) ?? { ...defaultPreferences };
  } catch {
    return { ...defaultPreferences };
  }
}

async function replaceFile(path: string, contents: string): Promise<void> {
  const directory = dirname(path);
  await mkdir(directory, { recursive: true, mode: 0o700 });
  const scratch = await mkdtemp(join(directory, ".preferences-"));
  try {
    const temporary = join(scratch, "preferences.json");
    await writeFile(temporary, contents, { encoding: "utf8", mode: 0o600, flag: "wx" });
    await rename(temporary, path);
  } finally {
    await rm(scratch, { recursive: true, force: true }).catch(() => undefined);
  }
}

export async function savePreferences(value: Preferences): Promise<void> {
  const preferences = validated(value);
  if (!preferences) throw new TypeError("Invalid Mosslamp preferences");

  const path = preferencePath();
  const contents = JSON.stringify(preferences, null, 2) + "\n";
  const earlier = pendingWrites.get(path) ?? Promise.resolve();
  const pending = earlier.catch(() => undefined).then(() => replaceFile(path, contents));
  pendingWrites.set(path, pending);
  try {
    await pending;
  } finally {
    if (pendingWrites.get(path) === pending) pendingWrites.delete(path);
  }
}
