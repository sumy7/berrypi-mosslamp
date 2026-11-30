import { fileURLToPath } from "node:url";
import { createMockSources } from "./mock-sources.ts";

process.env.MOSSLAMP_PREFERENCES_PATH = fileURLToPath(new URL("../../.mosslamp-mock/preferences.json", import.meta.url));
delete process.env.MOSSLAMP_TOUCH_LOG;
delete process.env.MOSSLAMP_VTE_HOST;

// The touch screen reads its log path at import time.
const { runDesktop } = await import("./index.ts");
await runDesktop(createMockSources());
