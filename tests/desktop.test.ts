import { expect, test } from "bun:test";
import { testRender } from "@opentui/react/test-utils";
import { act, createElement } from "react";
import { App } from "../src/desktop/app.tsx";
import { useDesktop } from "../src/desktop/store.ts";

test("desktop routes keyboard and mouse input through React views and the exit dialog", async () => {
  const initial = useDesktop.getState();
  let quits = 0;
  const terminal = await testRender(createElement(App, { quit: () => { quits++; } }), {
    width: 84, height: 25, useMouse: true, useKittyKeyboard: null, exitOnCtrlC: false,
  });

  async function frame() {
    await act(async () => { await terminal.renderOnce(); });
    return terminal.captureCharFrame();
  }

  async function key(name: string) {
    await act(async () => { terminal.mockInput.pressKey(name); });
    return frame();
  }

  try {
    expect(await frame()).toContain("苔灯 · Mosslamp");
    await act(async () => { await terminal.mockMouse.click(20, 23); });
    expect(await frame()).toContain("启动器");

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
    expect(await frame()).toContain("[L 启动器]");
  } finally {
    await act(async () => { await terminal.dispose(); });
    useDesktop.setState(initial, true);
  }
});
