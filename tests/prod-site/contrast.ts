/**
 * WCAG 2.2 contrast between two colours as a browser reports them: a computed
 * `rgb(r, g, b)` or `rgba(...)`, or a custom property's `#rrggbb`. Anything
 * else (a translucent colour, a colour space) throws naming the value, so the
 * test fails saying why rather than measuring the wrong thing.
 */
function channels(colour: string): [number, number, number] {
  const value = colour.trim();
  const hex = /^#([\da-f]{2})([\da-f]{2})([\da-f]{2})$/i.exec(value);
  if (hex !== null)
    return [hex[1], hex[2], hex[3]].map((part) =>
      Number.parseInt(part ?? '', 16),
    ) as [number, number, number];
  const rgb =
    /^rgba?\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)(?:\s*[,/]\s*(1|1\.0+|100%))?\s*\)$/.exec(
      value,
    );
  if (rgb !== null)
    return [rgb[1], rgb[2], rgb[3]].map(Number) as [number, number, number];
  throw new Error(`cannot measure contrast on the colour "${colour}"`);
}

const linear = (channel: number): number => {
  const c = channel / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
};

const luminance = (colour: string): number => {
  const [r, g, b] = channels(colour).map(linear) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

/** The contrast ratio of two opaque colours, 1 to 21. */
export function contrast(a: string, b: string): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [
    number,
    number,
  ];
  return (light + 0.05) / (dark + 0.05);
}
