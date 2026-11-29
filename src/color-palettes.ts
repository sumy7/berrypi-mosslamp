export type ColorSwatch = { name: string; hex: string };

export const commonColors: readonly ColorSwatch[] = [
  { name: "黑", hex: "#000000" },
  { name: "白", hex: "#FFFFFF" },
  { name: "红", hex: "#FF0000" },
  { name: "绿", hex: "#00FF00" },
  { name: "蓝", hex: "#0000FF" },
  { name: "青", hex: "#00FFFF" },
  { name: "品红", hex: "#FF00FF" },
  { name: "黄", hex: "#FFFF00" },
  { name: "橙", hex: "#FF8000" },
  { name: "深灰", hex: "#404040" },
  { name: "中灰", hex: "#808080" },
  { name: "浅灰", hex: "#BFBFBF" },
];

export type TestTheme = { name: string; background: string; colors: readonly ColorSwatch[] };

// Representative foreground colors from SystemPi's indexed palettes, expressed as RGB.
// The background colors are for Mosslamp's contrast previews.
export const systemPiThemes: readonly TestTheme[] = [
  {
    name: "Matrix",
    background: "#101A12",
    colors: [
      { name: "荧光绿", hex: "#00FF00" }, { name: "深绿", hex: "#005F00" },
      { name: "黄绿", hex: "#87FF00" }, { name: "浅绿", hex: "#87FF87" },
    ],
  },
  {
    name: "Amber",
    background: "#21160E",
    colors: [
      { name: "琥珀", hex: "#FFAF00" }, { name: "金黄", hex: "#FFD700" },
      { name: "暖褐", hex: "#D7AF87" }, { name: "奶白", hex: "#FFFFD7" },
    ],
  },
  {
    name: "Ocean",
    background: "#102336",
    colors: [
      { name: "亮青", hex: "#00FFFF" }, { name: "海蓝", hex: "#0087FF" },
      { name: "薄荷", hex: "#5FFFD7" }, { name: "浅蓝", hex: "#87D7FF" },
    ],
  },
  {
    name: "Raspberry Pi",
    background: "#29212A",
    colors: [
      { name: "树莓红", hex: "#D7005F" }, { name: "亮绿", hex: "#5FD700" },
      { name: "粉红", hex: "#D75F87" }, { name: "白", hex: "#FFFFFF" },
    ],
  },
  {
    name: "Synthwave",
    background: "#261634",
    colors: [
      { name: "霓虹粉", hex: "#FF00FF" }, { name: "紫", hex: "#AF87FF" },
      { name: "亮青", hex: "#00FFFF" }, { name: "浅粉", hex: "#FFD7FF" },
    ],
  },
  {
    name: "Ice",
    background: "#172635",
    colors: [
      { name: "冰青", hex: "#5FFFFF" }, { name: "冰蓝", hex: "#87AFFF" },
      { name: "浅紫", hex: "#AFAFFF" }, { name: "亮冰青", hex: "#AFFFFF" },
    ],
  },
];
