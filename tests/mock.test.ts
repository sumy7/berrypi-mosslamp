import { expect, test } from "bun:test";
import { createMockSources } from "../src/desktop/mock-sources.ts";
import { defaultPreferences, type Preferences } from "../src/preferences.ts";
import { createStatusSampler } from "../src/system/status.ts";

test("mock samples provide device readings and follow desktop weather settings", async () => {
  const preferences: Preferences = { ...defaultPreferences, weatherCity: "beijing" };
  const sources = createMockSources();
  const sampler = createStatusSampler(() => preferences, sources);

  try {
    const initial = await sampler.sample();
    expect(initial.network.ipv4).toBe("192.0.2.42");
    expect(initial.weather).toMatchObject({ location: "北京", temperatureC: 18.4 });
    expect((await sources.telemetry()).network.interfaces[0].ipv4).toEqual([initial.network.ipv4]);

    preferences.weatherCity = "shanghai";
    expect((await sampler.sample()).weather).toMatchObject({ location: "上海", temperatureC: 21.6 });

    preferences.showWeather = false;
    expect((await sampler.sample()).weather).toBeNull();
  } finally {
    sampler.dispose();
  }
});
