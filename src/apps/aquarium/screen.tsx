import { FrameBufferRenderable, type MouseEvent } from "@opentui/core";
import { extend, useRenderer } from "@opentui/react";
import { useCallback, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useDesktop } from "../../desktop/store.ts";
import { isBackKey, isSelectKey, useAppKeys, useTheme } from "../../ui/hooks.ts";
import { position } from "../../ui/primitives.tsx";
import { EnlargeTerminal, Window } from "../../ui/window.tsx";
import type { ScreenProps } from "../types.ts";
import { Aquarium } from "./aquarium.ts";
import { AquariumArt } from "./art.ts";

declare module "@opentui/react" {
  interface OpenTUIComponents {
    "aquarium-surface": typeof FrameBufferRenderable;
  }
}

extend({ "aquarium-surface": FrameBufferRenderable });

export function AquariumScreen({ width, height }: ScreenProps) {
  const { t } = useTranslation("aquarium");
  const renderer = useRenderer();
  const theme = useTheme();
  const show = useDesktop((state) => state.show);
  const [tank] = useState(() => new Aquarium());
  const surface = useRef<FrameBufferRenderable>(null);
  const art = useMemo(() => new AquariumArt(theme), [theme]);
  const canShowTank = width >= 20 && height >= 7;
  const back = () => show("home");

  const paint = useCallback((target: FrameBufferRenderable, seconds = 0) => {
    const buffer = target.frameBuffer;
    if (buffer.width < 1 || buffer.height < 3) return;
    tank.resize(buffer.width, buffer.height);
    if (seconds > 0) tank.advance(seconds);
    art.draw(buffer, tank);
  }, [art, tank]);

  useLayoutEffect(() => {
    if (!canShowTank || !surface.current) return;
    paint(surface.current);
    surface.current.requestRender();
    return renderer.onAnimationTick(15, (milliseconds) => {
      if (surface.current) paint(surface.current, Math.min(milliseconds / 1000, 0.12));
    });
  }, [renderer, canShowTank, paint]);

  function feed(target: FrameBufferRenderable, x: number, y: number) {
    tank.feed(x, y);
    paint(target);
    target.requestRender();
  }

  function feedCenter() {
    if (surface.current) feed(surface.current, tank.width / 2, tank.height / 3);
  }

  function tap(event: MouseEvent) {
    const target = surface.current;
    if (!target || event.button !== 0) return;
    event.stopPropagation();
    event.preventDefault();
    feed(target, event.x - target.screenX, event.y - target.screenY);
  }

  useAppKeys(({ name }) => {
    if (isBackKey(name)) back();
    else if (isSelectKey(name) && canShowTank) feedCenter();
    else return false;
    return true;
  });

  return (
    <Window width={width} height={height} title={t("launcher.title")}
      status={canShowTank && width >= 37 ? t("hint") : ""} back={back}
      menu={canShowTank ? [{ label: t("feed"), action: feedCenter }] : []}>
      {({ width, height }) => canShowTank
        ? <aquarium-surface id="aquarium-tank" ref={surface} {...position(0, 0, width, height)}
          onSizeChange={function () { paint(this); }} onMouseDown={tap} />
        : <EnlargeTerminal width={width} />}
    </Window>
  );
}
