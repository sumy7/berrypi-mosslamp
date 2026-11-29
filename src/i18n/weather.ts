import { tr } from "./index.ts";

const locationNames = new Map<string, readonly [string, string, string]>([
  ["北京", ["Beijing", "北京", "北京"]],
  ["上海", ["Shanghai", "上海", "上海"]],
  ["广州", ["Guangzhou", "廣州", "広州"]],
  ["成都", ["Chengdu", "成都", "成都"]],
]);

export function weatherLocationLabel(name: string): string {
  const translation = locationNames.get(name);
  return translation ? tr(name, ...translation) : name;
}
