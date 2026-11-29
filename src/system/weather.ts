export type Weather = {
  location: string;
  temperatureC: number;
  code: number;
  isDay: boolean;
  observedAt: string;
  stale: boolean;
};

const cities = [
  { id: "beijing", label: "北京", latitude: 39.9075, longitude: 116.39723 },
  { id: "shanghai", label: "上海", latitude: 31.22222, longitude: 121.45806 },
  { id: "guangzhou", label: "广州", latitude: 23.11667, longitude: 113.25 },
  { id: "chengdu", label: "成都", latitude: 30.66667, longitude: 104.06667 },
] as const;

export const weatherCities = [
  { id: "system", label: "系统配置" },
  ...cities.map(({ id, label }) => ({ id, label })),
] as const;

export type WeatherCity = (typeof weatherCities)[number]["id"];

type WeatherReader = { read: () => Weather | null; dispose: () => void };

const refreshInterval = 30 * 60_000;
const retryInterval = 5 * 60_000;
const maxAge = 60 * 60_000;

function coordinate(value: string | undefined, fallback: number, limit: number): number | null {
  const number = value?.trim() ? Number(value) : fallback;
  return Number.isFinite(number) && Math.abs(number) <= limit ? number : null;
}

export function createWeatherReader(city: WeatherCity = "system"): WeatherReader {
  const beijing = cities[0];
  const setting = city === "system" ? {
    label: process.env.MOSSLAMP_WEATHER_LOCATION?.trim() || beijing.label,
    latitude: coordinate(process.env.MOSSLAMP_WEATHER_LATITUDE, beijing.latitude, 90),
    longitude: coordinate(process.env.MOSSLAMP_WEATHER_LONGITUDE, beijing.longitude, 180),
  } : cities.find(({ id }) => id === city);
  if (!setting || setting.latitude === null || setting.longitude === null) {
    return { read: () => null, dispose: () => {} };
  }

  const { label: location, latitude, longitude } = setting;
  const forecast = new URL("https://api.open-meteo.com/v1/forecast");
  forecast.search = new URLSearchParams({
    latitude: String(latitude),
    longitude: String(longitude),
    current: "temperature_2m,weather_code,is_day",
    timeformat: "unixtime",
  }).toString();

  const controller = new AbortController();
  let lastWeather: Omit<Weather, "stale"> | null = null;
  let refreshFailed = false;
  let refreshInProgress = false;
  let refreshAfter = -Infinity;

  async function refresh() {
    refreshInProgress = true;
    try {
      const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(10_000)]);
      const response = await fetch(forecast, { signal });
      if (!response.ok) throw new Error(`Open-Meteo HTTP ${response.status}`);

      const { current } = await response.json() as { current?: Record<string, unknown> };
      const temperature = current?.temperature_2m;
      const code = current?.weather_code;
      const time = current?.time;
      if (typeof temperature !== "number" || !Number.isFinite(temperature) ||
          typeof code !== "number" || !Number.isInteger(code) ||
          typeof time !== "number" || !Number.isFinite(time)) {
        throw new Error("Open-Meteo returned incomplete current conditions");
      }

      if (controller.signal.aborted) return;
      lastWeather = {
        location,
        temperatureC: temperature,
        code,
        isDay: current?.is_day === 1,
        observedAt: new Date(time * 1000).toISOString(),
      };
      refreshFailed = false;
    } catch {
      refreshFailed = true;
    } finally {
      refreshAfter = performance.now() + (refreshFailed ? retryInterval : refreshInterval);
      refreshInProgress = false;
    }
  }

  // Dashboard samples drive refreshes. Slow or unavailable weather never delays system metrics.
  return {
    read() {
      if (controller.signal.aborted) return null;
      if (!refreshInProgress && performance.now() >= refreshAfter) void refresh();
      return lastWeather && {
        ...lastWeather,
        stale: refreshFailed || Date.now() - Date.parse(lastWeather.observedAt) > maxAge,
      };
    },
    dispose() {
      controller.abort();
      lastWeather = null;
    },
  };
}
