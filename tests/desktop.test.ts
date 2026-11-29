import { expect, test } from "bun:test";
import { RGBA } from "@opentui/core";
import { testRender } from "@opentui/react/test-utils";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { act, createElement } from "react";
import { useCalendar } from "../src/apps/calendar/navigation.ts";
import { palette, paper } from "../src/apps/drawing/tools.ts";
import { App } from "../src/desktop/app.tsx";
import { createI18n } from "../src/i18n/index.ts";
import { loadPreferences } from "../src/preferences.ts";
import { useDesktop } from "../src/desktop/store.ts";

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

  async function dispose() {
    await act(async () => { await terminal.dispose(); });
    useDesktop.setState(initial, true);
    useCalendar.setState(initialCalendar, true);
  }

  return { terminal, i18n, frame, key, dispose };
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
    await key("q");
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

test("drawing handles touch swatches, continuous strokes, brush sizes, and erasing", async () => {
  const { terminal, frame, key, dispose } = await renderDesktop();
  const mouse = terminal.mockMouse;
  const red = RGBA.fromHex(palette[1].fill);
  const blue = RGBA.fromHex(palette[4].fill);
  const blank = RGBA.fromHex(paper);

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
    expect(await click(70, 11)).toContain("绘图");
    expect(backgroundAt(10, 10)).toEqual(blank.toInts());

    expect(await click(15, 1)).toContain("红色画笔");
    await stroke(10, 22, 10);
    for (let column = 10; column <= 22; column++) {
      expect(backgroundAt(column, 10)).toEqual(red.toInts());
    }
    expect(backgroundAt(16, 9)).toEqual(blank.toInts());

    await click(49, 1);
    expect(await click(65, 3)).toContain("蓝色画笔 · 粗");
    await click(40, 14);
    expect(backgroundAt(40, 13)).toEqual(blue.toInts());
    expect(backgroundAt(40, 15)).toEqual(blue.toInts());

    await act(async () => { terminal.resize(36, 12); });
    await frame();
    expect(backgroundAt(10, 8)).toEqual(red.toInts());
    await act(async () => { terminal.resize(84, 25); });
    await frame();
    expect(backgroundAt(40, 14)).toEqual(blue.toInts());

    expect(await click(75, 1)).toContain("橡皮 · 粗");
    await stroke(10, 22, 10);
    expect(backgroundAt(16, 10)).toEqual(blank.toInts());
    expect(backgroundAt(40, 14)).toEqual(blue.toInts());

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
