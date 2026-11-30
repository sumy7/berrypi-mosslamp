import { weatherCities, type WeatherCity } from "../apps/weather/forecast.ts";
import type { DesktopSources } from "./store.ts";

const MiB = 1024 ** 2;
const GiB = 1024 * MiB;
const ipv4 = "192.0.2.42";
const gateway = "192.0.2.1";
const rxBytesPerSecond = 240_000;
const txBytesPerSecond = 38_000;
const dayMs = 24 * 60 * 60_000;
const utcOffsetSeconds = 8 * 60 * 60;
const forecasts = {
  system: { temperatureC: 18.4, code: 2 },
  beijing: { temperatureC: 18.4, code: 2 },
  shanghai: { temperatureC: 21.6, code: 3 },
  guangzhou: { temperatureC: 27.2, code: 61 },
  chengdu: { temperatureC: 19.8, code: 45 },
} satisfies Record<WeatherCity, { temperatureC: number; code: number }>;

export function createMockSources(): DesktopSources {
  const startedAt = performance.now();
  const elapsedSeconds = () => Math.floor((performance.now() - startedAt) / 1000);
  const cpuPercent = (seconds: number) => 22 + Math.floor(seconds / 3) % 6 * 4;

  return {
    async metrics() {
      const seconds = elapsedSeconds();
      const percent = cpuPercent(seconds);
      return {
        sampledAt: new Date().toISOString(),
        network: { interface: "wlan0", ipv4, kind: "wifi", connected: true, rxBytesPerSecond, txBytesPerSecond },
        cpu: { percent, frequencyMHz: 1200 },
        memory: { usedBytes: 384 * MiB, totalBytes: GiB, percent: 38 },
        disk: { availableBytes: 20 * GiB, totalBytes: 32 * GiB, percent: 38 },
        temperature: { celsius: 46 + percent / 10, undervoltage: false, throttled: false, softLimit: false },
      };
    },
    async telemetry() {
      const seconds = elapsedSeconds();
      return {
        identity: {
          model: "Raspberry Pi 3 Model B+ (Mock)",
          os: "Raspberry Pi OS",
          hostname: "mosslamp-mock",
          architecture: "arm64",
          kernel: "6.12.0-mock",
          uptimeSeconds: 98_100 + seconds,
        },
        cpu: {
          loadAverage: [0.84, 0.62, 0.48],
          perCore: [-8, 8, -4, 4].map((offset, index) => ({ id: `cpu${index}`, percent: cpuPercent(seconds) + offset })),
          governor: "ondemand",
          minMHz: 600,
          maxMHz: 1400,
        },
        memory: { availableBytes: 640 * MiB, cachedBytes: 128 * MiB, swapUsedBytes: 16 * MiB, swapTotalBytes: 512 * MiB },
        storage: { source: "/dev/mmcblk0p2", filesystem: "ext4", readBytesPerSecond: 860_000, writeBytesPerSecond: 96_000 },
        network: {
          gateway,
          interfaces: [{
            name: "wlan0",
            ipv4: [ipv4],
            ipv6: ["2001:db8::42"],
            rxBytes: 68 * MiB + rxBytesPerSecond * seconds,
            txBytes: 12 * MiB + txBytesPerSecond * seconds,
          }],
        },
      };
    },
    weather(city = "system") {
      const location = city === "system"
        ? process.env.MOSSLAMP_WEATHER_LOCATION?.trim() || "北京"
        : weatherCities.find(({ id }) => id === city)?.label ?? city;
      const observedAt = new Date();
      const localToday = Math.floor((observedAt.getTime() + utcOffsetSeconds * 1000) / dayMs) * dayMs;
      const { temperatureC, code } = forecasts[city];
      const daily = [code, 2, 3, 61, 0].map((weatherCode, index) => ({
        date: new Date(localToday + index * dayMs).toISOString().slice(0, 10),
        code: weatherCode,
        highC: temperatureC + 3 + index,
        lowC: temperatureC - 5 + index,
      }));
      const weather = { location, temperatureC, code, isDay: true, observedAt: observedAt.toISOString(), utcOffsetSeconds, daily, stale: false };
      return { read: () => weather, dispose() {} };
    },
  };
}
