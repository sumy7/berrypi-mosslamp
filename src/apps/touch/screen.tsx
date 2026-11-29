import type { MouseEvent } from "@opentui/core";
import { appendFile } from "node:fs/promises";
import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { useDesktop } from "../../desktop/store.ts";
import type { TFunction } from "i18next";
import { useTranslation } from "react-i18next";
import { isBackKey, useAppKeys, useTheme } from "../../ui/hooks.ts";
import { Label, position } from "../../ui/primitives.tsx";
import { Window } from "../../ui/window.tsx";
import type { ScreenProps } from "../types.ts";

type Point = { x: number; y: number };
type Bounds = Point & { width: number; height: number };
type Feedback = { kind: "hit" | "miss"; x: number; y: number } | { kind: "error" } | null;

const targets = [
  { id: "topLeft", logLabel: "左上" },
  { id: "topRight", logLabel: "右上" },
  { id: "bottomRight", logLabel: "右下" },
  { id: "bottomLeft", logLabel: "左下" },
  { id: "center", logLabel: "中央" },
] as const;
const logPath = process.env.MOSSLAMP_TOUCH_LOG;
let touchLog = Promise.resolve();
let attempt = 0;

export function flushTouchLog() {
  return touchLog;
}

function feedbackLabel(t: TFunction<"touch">, feedback: Feedback) {
  if (!feedback) return "";
  if (feedback.kind === "error") return t("logError");
  const { x, y } = feedback;
  return feedback.kind === "hit"
    ? t("hit", { x, y })
    : t("miss", { x, y });
}

export function TouchTest({ width, height }: ScreenProps): ReactNode {
  const { t } = useTranslation("touch");
  const colors = useTheme();
  const show = useDesktop((state) => state.show);
  const [step, setStep] = useState(0);
  const [misses, setMisses] = useState(0);
  const [maxOffset, setMaxOffset] = useState(0);
  const [feedback, setFeedback] = useState<Feedback>(null);
  const lastPress = useRef(-Infinity);
  const currentAttempt = useRef(0);
  const back = () => show("home");

  useLayoutEffect(() => {
    currentAttempt.current = ++attempt;
    return () => { currentAttempt.current = 0; };
  }, []);

  function reset() {
    currentAttempt.current = ++attempt;
    setStep(0);
    setMisses(0);
    setMaxOffset(0);
    setFeedback(null);
    lastPress.current = -Infinity;
  }

  function logPoint(event: "hit" | "miss", point: Point, target: Point) {
    if (!logPath) return;
    const id = currentAttempt.current;
    const record = JSON.stringify({
      ts: new Date().toISOString(), event, step: step + 1, target: targets[step].logLabel,
      x: point.x, y: point.y, targetX: target.x, targetY: target.y,
      dx: point.x - target.x, dy: point.y - target.y,
      width, height, attempt: id,
    });
    touchLog = touchLog.then(() => appendFile(logPath, record + "\n")).catch(() => {
      if (currentAttempt.current === id) setFeedback({ kind: "error" });
    });
  }

  function handleTouch(event: MouseEvent, bounds: Bounds, bodyTop: number) {
    if (event.button !== 0) return;
    event.stopPropagation();
    event.preventDefault();
    const pressed = performance.now();
    if (pressed - lastPress.current < 180) return;
    lastPress.current = pressed;
    const point = { x: event.x, y: event.y };
    const top = bounds.y + bodyTop;
    const target = { x: bounds.x + Math.floor(bounds.width / 2), y: top + Math.floor(bounds.height / 2) };
    const hit = point.x >= bounds.x && point.x < bounds.x + bounds.width
      && point.y >= top && point.y < top + bounds.height;
    logPoint(hit ? "hit" : "miss", point, target);
    if (!hit) {
      setMisses((misses) => misses + 1);
      setFeedback({ kind: "miss", ...point });
      return;
    }
    const dx = point.x - target.x;
    const dy = point.y - target.y;
    setMaxOffset((maxOffset) => Math.max(maxOffset, Math.hypot(dx, dy)));
    setFeedback({ kind: "hit", x: dx, y: dy });
    setStep((step) => step + 1);
  }

  useAppKeys(({ name }) => {
    if (isBackKey(name)) back();
    else if (name === "r") reset();
    else return false;
    return true;
  });

  return (
    <Window width={width} height={height} title={t("title")} back={back}
      menu={[{ label: t("reset"), action: reset }]}>
      {({ height: bodyHeight, top }) => {
        if (width < 22 || bodyHeight < 7) {
          return <Label x={1} width={width - 2} fg={colors.ink}>
            {t("enlargeTerminal")}
          </Label>;
        }

        const targetWidth = width >= 50 ? 9 : 7;
        const targetHeight = 3;
        const bottom = bodyHeight - targetHeight - 1;
        const right = width - targetWidth - 1;
        const positions = [[1, 2], [right, 2], [right, bottom], [1, bottom],
          [Math.floor((width - targetWidth) / 2), Math.floor((height - targetHeight) / 2) - top]];
        const target = positions[step];
        const bounds = target && { x: target[0], y: target[1], width: targetWidth, height: targetHeight };
        const tap = (event: MouseEvent) => { if (bounds) handleTouch(event, bounds, top); };
        const instruction = bounds
          ? t("instruction", { step: step + 1, target: t(`targets.${targets[step].id}`) })
          : t("complete", { offset: maxOffset.toFixed(1) });
        const result = [
          t("misses", { misses }),
          feedbackLabel(t, feedback),
        ].filter(Boolean).join(" · ");

        return <>
          <box {...position(0, 2, width, bodyHeight - 3)} backgroundColor={colors.panel} onMouseDown={tap} />
          <Label x={1} width={width - 2} fg={colors.accent}>{instruction}</Label>
          <Label x={1} y={bodyHeight - 1} width={width - 2} fg={colors.muted}>{result}</Label>
          {bounds && <box {...position(bounds.x, bounds.y, bounds.width, bounds.height)} backgroundColor={colors.accent} onMouseDown={tap}>
            <Label y={1} width={bounds.width} fg={colors.onAccent} align="center">{`[${step + 1}]`}</Label>
          </box>}
        </>;
      }}
    </Window>
  );
}
