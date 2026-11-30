import type { MouseEvent } from "@opentui/core";
import type { ScrollBoxProps } from "@opentui/react";

export function position(left: number, top: number, width: number, height: number) {
  return { position: "absolute" as const, left, top, width, height };
}

export function press(action: () => void) {
  return (event: MouseEvent) => {
    if (event.button !== 0) return;
    event.stopPropagation();
    event.preventDefault();
    action();
  };
}

export function clipText(value: string, width: number): string {
  if (width <= 0) return "";
  if (Bun.stringWidth(value) <= width) return value;
  let clipped = "";
  for (const character of value) {
    if (Bun.stringWidth(clipped + character + "…") > width) break;
    clipped += character;
  }
  return clipped + "…";
}

type LabelProps = {
  x?: number;
  y?: number;
  width: number;
  height?: number;
  fg: string;
  bg?: string;
  align?: "left" | "center" | "right";
  href?: string;
  children: string;
};

export function Label({ x = 0, y = 0, width, height = 1, fg, bg, align = "left", href, children }: LabelProps) {
  if (width < 1 || height < 1) return null;
  const label = children.split("\n").map((line) => clipText(line, width)).join("\n");
  return (
    <text {...position(x, y, width, height)} fg={fg} bg={bg ?? "transparent"} textAlign={align} wrapMode="none" selectable={false}>
      {href ? <a href={href}>{label}</a> : label}
    </text>
  );
}

type ButtonProps = {
  x: number;
  y: number;
  width: number;
  height: number;
  fill: string;
  fg: string;
  action: () => void;
  children: string;
};

export function Button({ x, y, width, height, fill, fg, action, children }: ButtonProps) {
  if (width < 1 || height < 1) return null;
  const labelHeight = Math.min(height, children.split("\n").length);
  return (
    <box {...position(x, y, width, height)} backgroundColor={fill} onMouseDown={press(action)}>
      <Label y={Math.floor((height - labelHeight) / 2)} width={width} height={labelHeight} fg={fg} align="center">{children}</Label>
    </box>
  );
}

type ScrollListProps = ScrollBoxProps & {
  barWidth: number;
  track: string;
  thumb: string;
  gutter?: number;
};

export function ScrollList({ barWidth, track, thumb, gutter = 0, ...props }: ScrollListProps) {
  return (
    <scrollbox
      scrollX={false} scrollY={true} focusable={false}
      contentOptions={{ flexDirection: "column" }}
      viewportOptions={{ paddingLeft: gutter, paddingRight: gutter }}
      verticalScrollbarOptions={{
        width: barWidth, showArrows: false,
        trackOptions: { backgroundColor: track, foregroundColor: thumb },
      }}
      {...props}
    />
  );
}
