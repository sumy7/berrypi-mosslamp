import { createMetricsSampler, type Metrics } from "./metrics.ts";
import { createWeatherReader, type Weather, type WeatherCity } from "../apps/weather/forecast.ts";

export type Status = Metrics & { weather: Weather | null };

type WeatherSettings = { showWeather: boolean; weatherCity: WeatherCity };

export function createStatusSampler(
  getWeatherSettings: () => WeatherSettings = () => ({ showWeather: true, weatherCity: "system" }),
) {
  const sampleMetrics = createMetricsSampler();
  let currentCity: WeatherCity | null = null;
  let reader: ReturnType<typeof createWeatherReader> | null = null;
  let disposed = false;
  let pending: Promise<Status> | undefined;

  function readWeather(): Weather | null {
    if (disposed) return null;
    const { showWeather, weatherCity } = getWeatherSettings();
    const city = showWeather ? weatherCity : null;
    if (city !== currentCity) {
      reader?.dispose();
      reader = city ? createWeatherReader(city) : null;
      currentCity = city;
    }
    return reader?.read() ?? null;
  }

  async function collectStatus(): Promise<Status> {
    const metrics = await sampleMetrics();
    return { ...metrics, weather: readWeather() };
  }

  return {
    sample() {
      readWeather();
      return pending ??= collectStatus().finally(() => { pending = undefined; });
    },
    dispose() {
      disposed = true;
      reader?.dispose();
    },
  };
}
