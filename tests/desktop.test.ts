import { expect, mock, spyOn, test } from "bun:test";
import { RGBA } from "@opentui/core";
import { testRender } from "@opentui/react/test-utils";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { act, createElement } from "react";
import { useCalendar } from "../src/apps/calendar/navigation.ts";
import { palette, paper } from "../src/apps/drawing/tools.ts";
import { bouncePosition } from "../src/apps/pet/model.ts";
import { loadSprite } from "../src/apps/pet/sprite.ts";
import { App } from "../src/desktop/app.tsx";
import { createMockSources } from "../src/desktop/mock-sources.ts";
import { createI18n } from "../src/i18n/index.ts";
import { loadPreferences } from "../src/preferences.ts";
import { useDesktop } from "../src/desktop/store.ts";
import { themePalette } from "../src/ui/theme.ts";

const spriteGlyphs = /[▀▄]/;

async function renderDesktop(quit: () => void = () => {}) {
  const initial = useDesktop.getState();
  const initialCalendar = useCalendar.getState();
  const i18n = await createI18n(initial.preferences.locale);
  const terminal = await testRender(createElement(App, { i18n, quit }), {
    width: 84, height: 25, useMouse: true, enableMouseMovement: false, useKittyKeyboard: null, exitOnCtrlC: false,
  });

  async function frame() {
    await act(async () => { await terminal.renderOnce(); });
    return terminal.captureCharFrame();
  }

  async function key(name: string, waitForSave = false) {
    await act(async () => {
      terminal.mockInput.pressKey(name);
      if (waitForSave) await loadPreferences();
    });
    return frame();
  }

  async function waitForPetFrame(previous?: string) {
    const deadline = performance.now() + 1000;
    do {
      const current = terminal.captureCharFrame();
      if (current !== previous && spriteGlyphs.test(current)) return current;
      await Bun.sleep(10);
    } while (performance.now() < deadline);
    throw new Error("The pet did not paint a new frame");
  }

  async function dispose() {
    await act(async () => { await terminal.dispose(); });
    useDesktop.setState(initial, true);
    useCalendar.setState(initialCalendar, true);
  }

  return { terminal, i18n, frame, key, waitForPetFrame, dispose };
}

test("desktop routes keyboard and mouse input through React views and the exit dialog", async () => {
  let quits = 0;
  const { terminal, frame, key, dispose } = await renderDesktop(() => { quits++; });
  try {
    expect(await frame()).toContain("苔灯 · Mosslamp");
    await act(async () => { await terminal.mockMouse.click(20, 23); });
    const launcher = await frame();
    expect(launcher).toContain("启动器");
    expect(launcher).toContain("CPU、内存、存储和网络");
    expect(launcher).toContain("五点落点检测");

    expect(await key("q")).toContain("关闭苔灯并回到桌面？");
    expect(await key("RETURN")).toContain("启动器");
    expect(quits).toBe(0);
    expect(await key("8")).toContain("关闭苔灯并回到桌面？");
    await key("ARROW_DOWN");
    await key("RETURN");
    expect(quits).toBe(1);

    expect(await key("s")).toContain("语言");
    expect(await key("RETURN")).toContain("日本語");
    await key("b");
    expect(await key("2")).toContain("显示秒数");
    expect(await key("b")).toContain("苔灯 · Mosslamp");

    expect(await key("m")).toContain("月历");
    expect(await key("2")).toContain("节假日");
    expect(await key("b")).toContain("苔灯 · Mosslamp");

    await key("l");
    expect(await key("d")).toContain("系统监控");
    expect(await key("3")).toContain("物理内存");
    await key("b");

    await key("l");
    expect(await key("t")).toContain("1 / 5");
    await act(async () => { await terminal.mockMouse.click(5, 4); });
    expect(await frame()).toContain("2 / 5");
    expect(await key("r")).toContain("1 / 5");
    await key("b");

    await key("l");
    expect(await key("c")).toContain("颜色测试");
    await key("RETURN");
    expect(await key("b")).toContain("颜色测试");
    await key("b");

    await act(async () => { terminal.resize(36, 10); });
    const compact = await frame();
    expect(compact).toContain("[L 启动器]");
    expect(compact).toContain("天气暂不可用");
    expect(compact).toContain("IP --");
  } finally {
    await dispose();
  }
});

test("the desktop calendar widget pages independently and opens the selected date", async () => {
  const { terminal, frame, key, dispose } = await renderDesktop();
  try {
    act(() => {
      useDesktop.setState({ today: { year: 2026, month: 11, day: 29 } });
    });
    expect(await frame()).toContain("2026年 11月");
    expect(await key("ARROW_RIGHT")).toContain("2026年 12月");

    // This cell is December 1 in the widget's Sunday-first grid at 84 columns.
    await act(async () => { await terminal.mockMouse.click(61, 6); });
    expect(await frame()).toContain("12月1日");
    expect(useCalendar.getState().initialDate).toEqual({ year: 2026, month: 12, day: 1 });

    expect(await key("b")).toContain("2026年 12月");
    expect(await key("0")).toContain("2026年 11月");
  } finally {
    await dispose();
  }
});

test("both desktop layouts open clock and weather by clicking their own widgets", async () => {
  const { terminal, frame, key, dispose } = await renderDesktop();
  const directory = await mkdtemp(join(tmpdir(), "mosslamp-clock-"));
  const previousPath = process.env.MOSSLAMP_PREFERENCES_PATH;
  process.env.MOSSLAMP_PREFERENCES_PATH = join(directory, "preferences.json");
  const sources = createMockSources();
  const metrics = await sources.metrics();
  const weather = sources.weather("shanghai").read()!;

  async function click(x: number, y: number) {
    await act(async () => { await terminal.mockMouse.click(x, y); });
    return frame();
  }

  try {
    await frame();
    const clock = await click(24, 8);
    expect(useDesktop.getState().view).toBe("clock");
    expect(clock).toContain("显示秒数");
    expect(clock).toContain("12 小时制");
    expect(clock).toContain("█");
    expect(await key("f", true)).toContain("24 小时制");
    expect(await click(70, 23)).toContain("隐藏秒数");
    expect(await loadPreferences()).toMatchObject({ clockFormat: "12h", showSeconds: true });
    expect(await click(20, 23)).toContain("苔灯 · Mosslamp");

    expect(await click(24, 16)).toContain("天气暂不可用");
    expect(useDesktop.getState().view).toBe("weather");
    expect(await key("b")).toContain("苔灯 · Mosslamp");
    await act(async () => {
      useDesktop.setState({ status: { ...metrics, weather: { ...weather, stale: true } } });
    });
    await frame();
    const forecast = await click(24, 17);
    expect(forecast).toContain("上海");
    expect(forecast).toContain("21.6°C");
    expect(forecast).toContain("显示上次预报");
    expect(forecast).toContain("五日预报");
    expect(forecast).toContain("21°C / 29°C");
    expect(forecast).toContain("Open-Meteo");
    await key("b");

    await act(async () => { terminal.resize(36, 10); });
    await frame();
    expect(await click(10, 2)).toMatch(/\d{2}:\d{2}:\d{2}/);
    expect(useDesktop.getState().view).toBe("clock");
    await click(5, 9);
    expect(await click(10, 4)).toContain("观测时间");
    expect(useDesktop.getState().view).toBe("weather");
    for (let row = 0; row < 8; row++) await key("ARROW_DOWN");
    expect(await frame()).toContain("Open-Meteo");
    await click(18, 9);
    expect(await key("h")).toContain("时钟");
    await key("b");
    expect(await key("w")).toContain("五日预报");
  } finally {
    await dispose();
    if (previousPath === undefined) delete process.env.MOSSLAMP_PREFERENCES_PATH;
    else process.env.MOSSLAMP_PREFERENCES_PATH = previousPath;
    await rm(directory, { recursive: true, force: true });
  }
});

test("drawing handles touch swatches, continuous strokes, brush sizes, and erasing", async () => {
  const { terminal, frame, key, dispose } = await renderDesktop();
  const mouse = terminal.mockMouse;
  const red = RGBA.fromHex(palette[1].fill);
  const blue = RGBA.fromHex(palette[4].fill);
  const blank = RGBA.fromHex(paper);
  const active = RGBA.fromHex(themePalette("paper").active);

  function backgroundAt(x: number, y: number) {
    let column = 0;
    for (const span of terminal.captureSpans().lines[y].spans) {
      column += span.width;
      if (x < column) return span.bg.toInts();
    }
    throw new Error(`No cell at (${x}, ${y})`);
  }

  async function click(x: number, y: number) {
    await act(async () => { await mouse.click(x, y); });
    return frame();
  }

  async function stroke(from: number, to: number, row: number) {
    await act(async () => {
      await mouse.pressDown(from, row);
      await mouse.emitMouseEvent("drag", to, row);
      await mouse.release(to, row);
    });
    await frame();
  }

  try {
    await frame();
    expect(await key("l")).toContain("触屏画笔和橡皮");
    const drawingFrame = await click(70, 11);
    expect(drawingFrame).toContain("绘图");
    expect(drawingFrame).not.toMatch(/画笔|橡皮|细|中|粗/);
    expect(backgroundAt(10, 10)).toEqual(blank.toInts());
    expect(backgroundAt(78, 2)).toEqual(red.toInts());
    expect(backgroundAt(67, 6)).toEqual(blue.toInts());
    const previewRow = drawingFrame.split("\n")[14];
    expect(previewRow.slice(62, 68)).toContain("▀");
    expect(previewRow.slice(69, 75)).toContain("▀█▀");
    expect(previewRow.slice(76, 83)).toContain("▀███▀");

    expect((await click(78, 2)).split("\n")[2].slice(73)).toContain("✓");
    await stroke(10, 22, 10);
    for (let column = 10; column <= 22; column++) {
      expect(backgroundAt(column, 10)).toEqual(red.toInts());
    }
    expect(backgroundAt(16, 9)).toEqual(blank.toInts());

    await click(67, 6);
    await click(79, 14);
    expect(backgroundAt(79, 14)).toEqual(active.toInts());
    await click(40, 14);
    expect(backgroundAt(40, 13)).toEqual(blue.toInts());
    expect(backgroundAt(40, 15)).toEqual(blue.toInts());

    await act(async () => { terminal.resize(36, 12); });
    const compact = await frame();
    expect(compact.split("\n")[7].slice(30, 35)).toContain("▀███▀");
    expect(backgroundAt(10, 9)).toEqual(red.toInts());
    await act(async () => { terminal.resize(84, 25); });
    await frame();
    expect(backgroundAt(40, 14)).toEqual(blue.toInts());

    await click(78, 10);
    expect(backgroundAt(78, 10)).toEqual(active.toInts());
    await stroke(10, 22, 10);
    expect(backgroundAt(16, 10)).toEqual(blank.toInts());
    expect(backgroundAt(40, 14)).toEqual(blue.toInts());
    await click(67, 10);
    await click(27, 17);
    expect(backgroundAt(27, 17)).toEqual(blue.toInts());

    await click(40, 23);
    await key("l");
    expect(await key("p")).toContain("绘图");
    expect(backgroundAt(40, 14)).toEqual(blue.toInts());
  } finally {
    await dispose();
  }
});

test("the language picker updates the mounted UI and saves the selected locale", async () => {
  const directory = await mkdtemp(join(tmpdir(), "mosslamp-language-"));
  const previousPath = process.env.MOSSLAMP_PREFERENCES_PATH;
  process.env.MOSSLAMP_PREFERENCES_PATH = join(directory, "preferences.json");
  try {
    const { i18n, frame, key, dispose } = await renderDesktop();
    try {
      await frame();
      await key("l");
      expect(await key("s")).toContain("语言");
      await key("RETURN");
      await key("END");
      expect(await key("RETURN", true)).toContain("Language");
      expect(i18n.resolvedLanguage).toBe("en");
      expect((await loadPreferences()).locale).toBe("en");

      await key("RETURN");
      await key("HOME");
      await key("ARROW_DOWN");
      expect(await key("RETURN", true)).toContain("語言");
      expect(i18n.resolvedLanguage).toBe("zh-TW");

      await key("RETURN");
      await key("ARROW_DOWN");
      expect(await key("RETURN", true)).toContain("言語");
      expect(i18n.resolvedLanguage).toBe("ja");
      expect((await loadPreferences()).locale).toBe("ja");
      expect(await key("b")).toContain("[L ランチャー]");
      expect(await key("m")).toContain("カレンダー");
    } finally {
      await dispose();
    }
  } finally {
    if (previousPath === undefined) delete process.env.MOSSLAMP_PREFERENCES_PATH;
    else process.env.MOSSLAMP_PREFERENCES_PATH = previousPath;
    await rm(directory, { recursive: true, force: true });
  }
});

test("the aquarium opens from the launcher and fish eat food dropped at the touch point", async () => {
  const { terminal, frame, key, dispose } = await renderDesktop();
  const stop = mock(() => {});
  const animation = spyOn(terminal.renderer, "onAnimationTick").mockImplementation(() => stop);
  const random = spyOn(Math, "random").mockReturnValue(0.5);

  async function click(x: number, y: number) {
    await act(async () => { await terminal.mockMouse.click(x, y); });
    return frame();
  }

  function visibleFood() {
    return terminal.captureCharFrame().split("\n").flatMap((line, y) =>
      Array.from(line.matchAll(/\*/g), ({ index: x }) => ({ x, y })),
    );
  }

  function expectTankBackground(theme: "paper" | "ocean") {
    const background = RGBA.fromHex(themePalette(theme).paper).toInts();
    const tank = terminal.captureSpans().lines.slice(1, -1 - Number(terminal.renderer.height >= 16));
    expect(tank.flatMap(({ spans }) => spans).every(({ bg }) =>
      bg.toInts().every((component, index) => component === background[index]),
    )).toBe(true);
  }

  try {
    expect(await key("l")).toContain("观赏游鱼，触屏投喂");
    const idle = await click(42, 18);
    expect(idle).toContain("轻触水中投喂");
    expect(idle).toContain(">==)  ><   (    )   o>");
    expect(idle).toContain("<(o ||  || )>");
    expect(idle).toContain("<o /  \\  ><=={");
    expect(idle).toContain(">... ><'--- o>");
    expect(idle).toContain("\\|/");
    expect(idle).toContain("O");
    expect(idle).toContain("--.,-");
    expectTankBackground("paper");
    expect(useDesktop.getState().view).toBe("aquarium");
    expect(visibleFood()).toEqual([]);

    await click(72, 5);
    expect(visibleFood()).toContainEqual({ x: 72, y: 5 });
    const tick = animation.mock.calls[0][1];
    let elapsed = 0;
    function swim(frames: number) {
      for (let index = 0; index < frames; index++) {
        elapsed += 100;
        tick(100, 1, elapsed);
      }
    }
    swim(4);
    await frame();
    expect(visibleFood().some(({ y }) => y > 5)).toBe(true);
    swim(36);
    await frame();
    expect(visibleFood()).toEqual([]);

    await key(" ");
    expect(visibleFood().length).toBeGreaterThan(0);
    expect(await click(15, 23)).toContain("苔灯 · Mosslamp");
    expect(stop).toHaveBeenCalledTimes(1);
    await key("l");
    expect(await key("9")).toContain("投喂鱼食");
    await act(async () => { terminal.resize(36, 10); });
    const compact = await frame();
    expect(compact).toContain(">~<(  o )>");
    expect(compact).toContain("<(o||)-{");
    expect(compact).not.toContain(">==)  ><   (    )   o>");
    expect(visibleFood()).toEqual([]);
    await click(27, 3);
    expect(visibleFood().some(({ y }) => y === 3)).toBe(true);

    act(() => {
      const { preferences } = useDesktop.getState();
      useDesktop.setState({ preferences: { ...preferences, theme: "ocean" } });
    });
    await frame();
    expectTankBackground("ocean");
    expect(visibleFood().some(({ y }) => y === 3)).toBe(true);
  } finally {
    random.mockRestore();
    animation.mockRestore();
    await dispose();
  }
});

test("the pet bounces in both directions and stays in bounds after skipped frames", () => {
  expect([0, 3, 6, 9, 12, 15, 18, 38].map((distance) => bouncePosition(distance, 6)))
    .toEqual([0, 3, 6, 3, 0, 3, 6, 2]);
  expect(bouncePosition(0.4, 6)).toBe(0);
  expect(bouncePosition(100, 0)).toBe(0);
});

test("the Raspberry Pi board and fruit load distinct sprites", async () => {
  const [board, fruit] = await Promise.all([loadSprite("raspberrypi", 24, 12), loadSprite("raspberrypi-fruit", 24, 12)]);
  expect(board).toHaveLength(2);
  expect(fruit).toHaveLength(1);
  expect([...board, ...fruit].every((frame) => frame.length > 0)).toBe(true);
});

test("the desktop pet slows as CPU usage rises without jumping to a new position", async () => {
  const { terminal, frame, waitForPetFrame, dispose } = await renderDesktop();
  const animation = spyOn(terminal.renderer, "onAnimationTick").mockImplementation(() => () => {});
  const spriteLeft = (screen: string) => Math.min(...screen.split("\n").filter((line) => spriteGlyphs.test(line))
    .map((line) => Bun.stringWidth(line.slice(0, line.search(spriteGlyphs)))));

  try {
    const metrics = await createMockSources().metrics();
    const setCpu = (percent: number | null) => {
      useDesktop.setState({ status: { ...metrics, cpu: { ...metrics.cpu, percent }, weather: null } });
    };

    await act(async () => {
      terminal.resize(48, 18);
      const { preferences } = useDesktop.getState();
      useDesktop.setState({ preferences: { ...preferences, showPet: true, pet: "raspberrypi-fruit" } });
      setCpu(0);
    });

    const initial = spriteLeft(await waitForPetFrame());
    expect(animation).toHaveBeenCalledTimes(1);
    const tick = animation.mock.calls[0][1];
    tick(800, 1, 800);
    const fast = spriteLeft(await frame());
    expect(fast - initial).toBe(9);

    act(() => setCpu(100));
    expect(spriteLeft(await frame())).toBe(fast);
    tick(800, 1, 1600);
    const slow = spriteLeft(await frame());
    expect(slow - fast).toBe(2);

    act(() => setCpu(50));
    tick(800, 1, 2400);
    const medium = spriteLeft(await frame());
    expect(medium - slow).toBe(6);

    act(() => setCpu(null));
    tick(800, 1, 3200);
    expect(spriteLeft(await frame()) - medium).toBe(9);
    expect(animation).toHaveBeenCalledTimes(1);
  } finally {
    animation.mockRestore();
    await dispose();
  }
});

test("the Pet app saves its settings, animates on the desktop, and opens a dismissible screensaver", async () => {
  const directory = await mkdtemp(join(tmpdir(), "mosslamp-pet-"));
  const previousPath = process.env.MOSSLAMP_PREFERENCES_PATH;
  process.env.MOSSLAMP_PREFERENCES_PATH = join(directory, "preferences.json");
  try {
    const { terminal, frame, key, waitForPetFrame, dispose } = await renderDesktop();
    try {
      await act(async () => { terminal.resize(48, 18); });
      expect(await frame()).not.toMatch(spriteGlyphs);
      await key("l");
      expect(await key("e")).toContain("在桌面显示");
      expect(await key("RETURN", true)).toContain("开启");
      expect((await loadPreferences()).showPet).toBe(true);

      await key("b");
      const first = await waitForPetFrame();
      await waitForPetFrame(first);
      await act(async () => { await terminal.mockMouse.click(12, 16); });
      expect(await frame()).toContain("启动器");

      expect(await key("7")).toContain("在桌面显示");
      await key("ARROW_DOWN");
      const petChoices = await key("RETURN");
      expect(petChoices).toContain("苔灯看板娘");
      expect(petChoices).toContain("树莓果");
      await key("ARROW_DOWN");
      expect(await key("RETURN", true)).toContain("树莓派主板");
      expect((await loadPreferences()).pet).toBe("raspberrypi");
      await key("ARROW_DOWN");
      await key("RETURN");
      await waitForPetFrame();
      expect(await frame()).not.toContain("在桌面显示");
      expect(terminal.captureSpans().lines[0].spans[0].bg.toInts().slice(0, 3)).toEqual([0, 0, 0]);

      await act(async () => { terminal.resize(9, 3); });
      await frame();
      await waitForPetFrame();
      expect(await key("x")).not.toMatch(spriteGlyphs);
      await act(async () => { terminal.resize(48, 18); });
      expect(await frame()).toContain("在桌面显示");
      await key("ARROW_DOWN");
      await key("ARROW_DOWN");
      await key("RETURN");
      await act(async () => { await terminal.mockMouse.click(12, 7); });
      expect(await frame()).toContain("在桌面显示");
      expect(await key("RETURN", true)).toContain("关闭");
      expect((await loadPreferences()).showPet).toBe(false);
      expect(await key("b")).not.toMatch(spriteGlyphs);
    } finally {
      await dispose();
    }
  } finally {
    if (previousPath === undefined) delete process.env.MOSSLAMP_PREFERENCES_PATH;
    else process.env.MOSSLAMP_PREFERENCES_PATH = previousPath;
    await rm(directory, { recursive: true, force: true });
  }
});
