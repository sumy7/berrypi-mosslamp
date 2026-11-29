import { createMetricsSampler, type Metrics } from "./metrics.ts";
import { createWeatherReader, type Weather } from "./weather.ts";

export type Status = Metrics & { weather: Weather | null };

export function createStatusSampler(): () => Promise<Status> {
  const sampleMetrics = createMetricsSampler();
  const readWeather = createWeatherReader();
  let pending: Promise<Status> | undefined;

  async function sample(): Promise<Status> {
    const weather = readWeather();
    return { ...await sampleMetrics(), weather };
  }

  return () => pending ??= sample().finally(() => { pending = undefined; });
}
