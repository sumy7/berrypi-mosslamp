export type ThemeId = "paper" | "moss" | "matrix" | "amber" | "ocean" | "raspberrypi" | "synthwave" | "ice";

export type ThemePalette = {
  paper: string;
  panel: string;
  forest: string;
  button: string;
  ink: string;
  muted: string;
  line: string;
  accent: string;
  active: string;
  marker: string;
  alert: string;
  track: string;
  chromeText: string;
  onActive: string;
  onAccent: string;
  subtleActive: string;
};

type Theme = { id: ThemeId; name: string; palette: ThemePalette };

// The six SystemPi themes preserve representative RGB equivalents of its indexed colors.
// Surface, text, and selection roles are adapted for Mosslamp's application screens.
export const themes: readonly Theme[] = [
  {
    id: "paper", name: "纸白", palette: {
      paper: "#F1F0E2", panel: "#FCFBF0", forest: "#153A2A", button: "#20553C",
      ink: "#162D23", muted: "#4E6254", line: "#799480", accent: "#116940",
      active: "#176341", marker: "#DBECDA", alert: "#903518", track: "#C7D8C5",
      chromeText: "#F1F0E2", onActive: "#F1F0E2", onAccent: "#F1F0E2", subtleActive: "#D6E8D7",
    },
  },
  {
    id: "moss", name: "苔绿", palette: {
      paper: "#101C15", panel: "#17271C", forest: "#233C2B", button: "#2D4B36",
      ink: "#E3F0E1", muted: "#A9C3A8", line: "#55735A", accent: "#A3D995",
      active: "#91C988", marker: "#253D2C", alert: "#FFC28B", track: "#26402E",
      chromeText: "#E6F4E4", onActive: "#142519", onAccent: "#142519", subtleActive: "#263B29",
    },
  },
  {
    id: "matrix", name: "Matrix", palette: {
      paper: "#090F0A", panel: "#101A12", forest: "#10361A", button: "#164B25",
      ink: "#CAFFCA", muted: "#9AD49A", line: "#568659", accent: "#00FF00",
      active: "#87FF00", marker: "#173921", alert: "#FFC879", track: "#224729",
      chromeText: "#CAFFCA", onActive: "#10210B", onAccent: "#10210B", subtleActive: "#214414",
    },
  },
  {
    id: "amber", name: "Amber", palette: {
      paper: "#21160E", panel: "#2C1F13", forest: "#4F3017", button: "#684020",
      ink: "#FFFFD7", muted: "#D7AF87", line: "#9C6D41", accent: "#FFAF00",
      active: "#FFD700", marker: "#51351D", alert: "#FF9684", track: "#56381E",
      chromeText: "#FFFFD7", onActive: "#281A09", onAccent: "#281A09", subtleActive: "#503913",
    },
  },
  {
    id: "ocean", name: "Ocean", palette: {
      paper: "#102336", panel: "#132D42", forest: "#17405A", button: "#20516B",
      ink: "#DAF5FF", muted: "#87D7FF", line: "#5F92B6", accent: "#00FFFF",
      active: "#5FFFD7", marker: "#21465D", alert: "#FFC58D", track: "#24465D",
      chromeText: "#E4F7FF", onActive: "#102A30", onAccent: "#102A30", subtleActive: "#224545",
    },
  },
  {
    id: "raspberrypi", name: "Raspberry Pi", palette: {
      paper: "#29212A", panel: "#352833", forest: "#532443", button: "#9A164E",
      ink: "#FFE9F1", muted: "#DDB1C4", line: "#D7005F", accent: "#FF8FB1",
      active: "#5FD700", marker: "#572C43", alert: "#FFC189", track: "#522B45",
      chromeText: "#FFF0F6", onActive: "#16250B", onAccent: "#2D1522", subtleActive: "#213510",
    },
  },
  {
    id: "synthwave", name: "Synthwave", palette: {
      paper: "#261634", panel: "#322045", forest: "#48205D", button: "#632A76",
      ink: "#FFE9FF", muted: "#E5B8EE", line: "#A659BD", accent: "#AF87FF",
      active: "#FF00FF", marker: "#422956", alert: "#FFC482", track: "#4E2F63",
      chromeText: "#FFF0FF", onActive: "#290C2E", onAccent: "#24132F", subtleActive: "#3C1142",
    },
  },
  {
    id: "ice", name: "Ice", palette: {
      paper: "#172635", panel: "#203246", forest: "#223E5B", button: "#305273",
      ink: "#EDF7FF", muted: "#B4CBDD", line: "#718DBB", accent: "#5FFFFF",
      active: "#87AFFF", marker: "#2C435C", alert: "#FFC8AA", track: "#354F6A",
      chromeText: "#ECF8FF", onActive: "#142942", onAccent: "#102B37", subtleActive: "#243752",
    },
  },
];

export let colors: ThemePalette = themes[0].palette;

export function setTheme(id: ThemeId): void {
  colors = (themes.find((theme) => theme.id === id) ?? themes[0]).palette;
}
