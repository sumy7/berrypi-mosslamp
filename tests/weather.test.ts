import { expect, spyOn, test } from "bun:test";
import { createWeatherReader } from "../src/apps/weather/forecast.ts";

test("the weather reader shares current conditions and local forecast dates in one request", async () => {
  const current = { temperature_2m: 12.3, weather_code: 2, is_day: 1, time: Math.floor(Date.now() / 1000) };
  const localMidnight = Date.parse("2027-01-01T00:00:00+08:00") / 1000;
  const fetch = spyOn(globalThis, "fetch").mockResolvedValueOnce(Response.json({
    current,
    utc_offset_seconds: 28_800,
    daily: {
      time: [localMidnight, localMidnight + 86_400],
      temperature_2m_min: [-2.4, null],
      temperature_2m_max: [15.1, 16.7],
      weather_code: [2, 3],
    },
  }));
  const reader = createWeatherReader("beijing");

  try {
    expect(reader.read()).toBeNull();
    await Bun.sleep(0);
    expect(reader.read()).toMatchObject({
      location: "北京",
      temperatureC: 12.3,
      observedAt: new Date(current.time * 1000).toISOString(),
      utcOffsetSeconds: 28_800,
      stale: false,
      daily: [{ date: "2027-01-01", lowC: -2.4, highC: 15.1, code: 2 }],
    });
    expect(fetch).toHaveBeenCalledTimes(1);
    const [url] = fetch.mock.calls[0];
    expect(url).toBeInstanceOf(URL);
    expect((url as URL).searchParams.get("timezone")).toBe("auto");
    expect((url as URL).searchParams.get("forecast_days")).toBe("5");
  } finally {
    reader.dispose();
    fetch.mockRestore();
  }
});
