import { appendFile } from "node:fs/promises";
import { BoxRenderable, TextRenderable, type CliRenderer, type MouseEvent } from "@opentui/core";
import { tr } from "../i18n/index.ts";
import { colors } from "../ui/theme.ts";
import { clipText, createWindow } from "../ui/window.ts";

type Point = { x: number; y: number };
type Bounds = Point & { width: number; height: number };

const targets = [
  ["左上", "top-left"], ["右上", "top-right"], ["右下", "bottom-right"],
  ["左下", "bottom-left"], ["中央", "center"],
] as const;

export function createTouchTest(renderer: CliRenderer, back: () => void) {
  const logPath = process.env.MOSSLAMP_TOUCH_LOG;
  let window: ReturnType<typeof createWindow> | undefined;
  let parent: BoxRenderable | undefined;
  let feedbackText: TextRenderable | undefined;
  let touchLog = Promise.resolve();
  let step = 0;
  let misses = 0;
  let maxOffset = 0;
  let feedback = "";
  let lastPress = -Infinity;
  let attempt = 0;

  function updateFeedback() {
    if (!feedbackText) return;
    const message = tr(`未命中 ${misses} 次`, `Misses: ${misses}`, `未命中 ${misses} 次`, `失敗 ${misses} 回`) + (feedback ? " · " + feedback : "");
    feedbackText.content = clipText(message, renderer.width - 2);
  }

  function logPoint(event: "hit" | "miss", point: Point, target: Point) {
    if (!logPath) return;
    const record = JSON.stringify({
      ts: new Date().toISOString(), event, step: step + 1, target: targets[step][0],
      x: point.x, y: point.y, targetX: target.x, targetY: target.y,
      dx: point.x - target.x, dy: point.y - target.y,
      width: renderer.width, height: renderer.height, attempt,
    });
    touchLog = touchLog.then(() => appendFile(logPath, record + "\n")).catch(() => {
      feedback = tr("无法写入测试日志", "Could not write the test log", "無法寫入測試日誌", "テストログを書き込めません");
      updateFeedback();
    });
  }

  function handleTouch(event: MouseEvent, bounds: Bounds, bodyTop: number) {
    if (event.button !== 0 || step >= targets.length) return;
    event.stopPropagation();
    event.preventDefault();
    const pressed = performance.now();
    if (pressed - lastPress < 180) return;
    lastPress = pressed;
    const point = { x: event.x, y: event.y };
    const top = bounds.y + bodyTop;
    const target = { x: bounds.x + Math.floor(bounds.width / 2), y: top + Math.floor(bounds.height / 2) };
    const hit = point.x >= bounds.x && point.x < bounds.x + bounds.width
      && point.y >= top && point.y < top + bounds.height;
    logPoint(hit ? "hit" : "miss", point, target);
    if (!hit) {
      misses++;
      feedback = tr(`未命中 · 落点 (${point.x}, ${point.y})`, `Miss at (${point.x}, ${point.y})`, `未命中 · 觸控位置 (${point.x}, ${point.y})`, `範囲外 · タップ位置 (${point.x}, ${point.y})`);
      updateFeedback();
      return;
    }
    const dx = point.x - target.x;
    const dy = point.y - target.y;
    maxOffset = Math.max(maxOffset, Math.hypot(dx, dy));
    feedback = tr(`已记录 · 偏移 (${dx}, ${dy}) 格`, `Offset (${dx}, ${dy}) cells`, `已記錄 · 偏移 (${dx}, ${dy}) 格`, `記録済み · ずれ (${dx}, ${dy}) マス`);
    step++;
    draw();
  }

  function text(owner: BoxRenderable, x: number, y: number, w: number, value: string, fg: string, align: "left" | "center" = "left") {
    const node = new TextRenderable(renderer, {
      position: "absolute", left: x, top: y, width: w, height: 1,
      content: clipText(value, w), fg, textAlign: align, selectable: false, wrapMode: "none",
    });
    owner.add(node);
    return node;
  }

  function clear() {
    window?.root.parent?.remove(window.root);
    window?.root.destroyRecursively();
    window = undefined;
    feedbackText = undefined;
  }

  function draw() {
    clear();
    if (!parent) return;
    const { width, height } = renderer;
    window = createWindow(renderer, parent, width, height, {
      title: tr("触控落点测试", "Touch Test", "觸控落點測試", "タッチ位置テスト"),
      back,
      menu: [
        { label: tr("[R 重测]", "[R Reset]", "[R 重測]", "[R やり直す]"), action: reset },
      ],
    });
    const { body, bodyHeight, bodyTop } = window;
    if (width < 22 || bodyHeight < 7) {
      if (width > 2 && bodyHeight > 0) text(body, 1, 0, width - 2, tr("请放大终端窗口", "Enlarge the terminal", "請放大終端機視窗", "端末ウィンドウを拡大してください"), colors.ink);
      renderer.requestRender();
      return;
    }

    const targetWidth = width >= 50 ? 9 : 7;
    const targetHeight = 3;
    const bottom = bodyHeight - targetHeight - 1;
    const right = width - targetWidth - 1;
    const positions = [[1, 2], [right, 2], [right, bottom], [1, bottom],
      [Math.floor((width - targetWidth) / 2), Math.floor((height - targetHeight) / 2) - bodyTop]];
    const position = positions[step];
    const bounds = position && { x: position[0], y: position[1], width: targetWidth, height: targetHeight };
    const press = (event: MouseEvent) => { if (bounds) handleTouch(event, bounds, bodyTop); };
    const area = new BoxRenderable(renderer, {
      position: "absolute", left: 0, top: 2, width, height: bodyHeight - 3,
      backgroundColor: colors.panel, onMouseDown: press,
    });
    body.add(area);
    const instruction = bounds
      ? tr(`${step + 1} / 5 · 点按${targets[step][0]}目标中心`, `${step + 1} / 5 · Tap the ${targets[step][1]} target`, `${step + 1} / 5 · 點按${targets[step][0]}目標中心`, `${step + 1} / 5 · ${targets[step][0]}の目印の中心をタップ`)
      : tr(`5 / 5 · 最大偏移 ${maxOffset.toFixed(1)} 格`, `5 / 5 · Max offset: ${maxOffset.toFixed(1)} cells`,
        `5 / 5 · 最大偏移 ${maxOffset.toFixed(1)} 格`, `5 / 5 · 最大のずれ ${maxOffset.toFixed(1)} マス`);
    text(body, 1, 0, width - 2, instruction, colors.accent);
    feedbackText = text(body, 1, bodyHeight - 1, width - 2, "", colors.muted);
    updateFeedback();
    if (bounds) {
      const tile = new BoxRenderable(renderer, {
        position: "absolute", left: bounds.x, top: bounds.y, width: bounds.width, height: bounds.height,
        backgroundColor: colors.accent, onMouseDown: press,
      });
      body.add(tile);
      text(tile, 0, 1, bounds.width, `[${step + 1}]`, colors.onAccent, "center");
    }
    renderer.requestRender();
  }

  function reset() {
    attempt++;
    step = 0;
    misses = 0;
    maxOffset = 0;
    feedback = "";
    lastPress = -Infinity;
    draw();
  }

  return {
    mount(owner: BoxRenderable) { parent = owner; draw(); },
    unmount() { clear(); parent = undefined; },
    reset,
    handleKey(name: string) {
      if (name === "escape" || name === "b") back();
      else if (name === "r") reset();
      else return false;
      return true;
    },
    flush: () => touchLog,
  };
}
