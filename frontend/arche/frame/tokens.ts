import { theme } from "@provider/themeProvider";

/**
 * 화면에 그려진 값을 knot 테마 이름으로 거꾸로 찾아요.
 * 시안에 쓰인 색이 토큰에서 왔는지, 손으로 넣은 값인지 바로 보이게 해요.
 */
const toHex = (rgb: string) => {
  const match = rgb.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)/);
  if (!match) return null;

  const [, r, g, b, alpha] = match;
  if (alpha !== undefined && Number(alpha) === 0) return null;

  return `#${[r, g, b].map((channel) => Number(channel).toString(16).padStart(2, "0")).join("")}`.toUpperCase();
};

/** 테마의 색을 `neutral.200`처럼 경로 이름으로 펼쳐요 */
const collectColors = (
  value: unknown,
  path: string[],
  colors: Map<string, string>,
) => {
  if (typeof value === "string" && value.startsWith("#")) {
    if (!colors.has(value.toUpperCase()))
      colors.set(value.toUpperCase(), path.join("."));

    return;
  }
  if (typeof value !== "object" || value === null) return;

  Object.entries(value).forEach(([key, child]) =>
    collectColors(child, [...path, key], colors),
  );
};

const THEME_COLORS = new Map<string, string>();
collectColors(
  { neutral: theme.neutral, sub: theme.sub, brand: theme.brand },
  [],
  THEME_COLORS,
);

let shadows: { name: string; value: string }[] | null = null;

/** 그림자는 브라우저가 계산한 모양끼리 비교해야 맞아서, 한 번 그려 본 값을 모아 둬요 */
const readShadows = () => {
  if (shadows) return shadows;

  const probe = document.createElement("div");
  document.documentElement.append(probe);
  shadows = (["shadow01", "shadow02", "shadow03"] as const).map((name) => {
    probe.style.boxShadow = theme[name];

    return { name, value: getComputedStyle(probe).boxShadow };
  });
  probe.remove();

  return shadows;
};

const readColor = (property: string, raw: string) => {
  const hex = toHex(raw);
  if (!hex) return null;

  return { property, value: hex, token: THEME_COLORS.get(hex) };
};

const toRem = (px: string) => `${px} (${Number.parseFloat(px) / 16}rem)`;

export const readTokens = (element: HTMLElement) => {
  const style = getComputedStyle(element);
  const tokens: { property: string; value: string; token?: string }[] = [];

  const push = (
    token: { property: string; value: string; token?: string } | null,
  ) => {
    if (token) tokens.push(token);
  };

  push(readColor("color", style.color));
  push(readColor("background", style.backgroundColor));
  if (Number.parseFloat(style.borderTopWidth) > 0)
    push(readColor("border", style.borderTopColor));

  if (style.borderTopLeftRadius !== "0px") {
    tokens.push({
      property: "radius",
      value: style.borderTopLeftRadius,
      token: toRem(style.borderTopLeftRadius),
    });
  }
  tokens.push({
    property: "font",
    value: `${style.fontSize} ${style.fontWeight}`,
    token: `${toRem(style.fontSize)} ${style.fontWeight}`,
  });

  if (style.boxShadow !== "none") {
    const shadow = readShadows().find(
      (candidate) => candidate.value === style.boxShadow,
    );
    tokens.push({
      property: "shadow",
      value: style.boxShadow,
      token: shadow?.name,
    });
  }

  return tokens;
};
