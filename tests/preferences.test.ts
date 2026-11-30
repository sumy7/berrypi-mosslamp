import { expect, test } from "bun:test";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { loadPreferences, savePreferences } from "../src/preferences.ts";

test("existing settings gain default locale and pet settings, and preserve saved choices", async () => {
  const previousPath = process.env.MOSSLAMP_PREFERENCES_PATH;
  const directory = await mkdtemp(join(tmpdir(), "mosslamp-preferences-"));
  const path = join(directory, "preferences.json");
  process.env.MOSSLAMP_PREFERENCES_PATH = path;

  const existing = {
    theme: "ice",
    clockFormat: "12h",
    showSeconds: true,
    weekStart: "monday",
    showWeather: false,
    weatherCity: "shanghai",
  };
  const petDefaults = { showPet: false, pet: "mosslamp" };

  try {
    await writeFile(path, JSON.stringify(existing));
    const loaded = await loadPreferences();
    expect(loaded).toEqual({ ...existing, ...petDefaults, locale: "zh-CN" });

    for (const locale of ["zh-TW", "ja", "en"] as const) {
      await savePreferences({ ...loaded, locale, showPet: true, pet: "raspberrypi" });
      expect(await loadPreferences()).toEqual({ ...existing, locale, showPet: true, pet: "raspberrypi" });
    }
    await savePreferences({ ...loaded, pet: "raspberrypi-fruit" });
    expect((await loadPreferences()).pet).toBe("raspberrypi-fruit");

    await writeFile(path, JSON.stringify({ ...existing, locale: "fr", showPet: "false", pet: "unknown" }));
    expect(await loadPreferences()).toEqual({ ...existing, ...petDefaults, locale: "zh-CN" });
  } finally {
    if (previousPath === undefined) delete process.env.MOSSLAMP_PREFERENCES_PATH;
    else process.env.MOSSLAMP_PREFERENCES_PATH = previousPath;
    await rm(directory, { recursive: true, force: true });
  }
});
