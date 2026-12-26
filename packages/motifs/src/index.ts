/**
 * The motif generator (#126; spec §7): batik, songket, tartan, knotwork and
 * patchwork drawn as repeating SVG patterns, for the game and the site.
 *
 * Every motif is our own drawing of a publicly shared tradition; its record
 * and review are in the course (`motifs`, packages/content). A motif is
 * painted in colour tokens (`var(--gold)`), never in a colour of its own, so
 * it follows the page's theme, its course and print.
 */

/** The paints a motif draws with, each ready for `fill` or `stroke`. */
interface Paints {
  readonly ground: string;
  readonly line: string;
  readonly accent: string;
}

/** One tile, 100 by 100, and how far the whole pattern is turned. */
interface Tile {
  readonly turn?: number;
  readonly shapes: readonly string[];
}

type Point = readonly [x: number, y: number];

/** A coordinate as text, to a hundredth of a unit. */
const n = (value: number): string =>
  String(Number((Math.round(value * 100) / 100).toFixed(2)));

const filled = (d: string, paint: string): string =>
  `<path d="${d}" fill="${paint}"/>`;

const stroked = (d: string, paint: string, width: number, cap = 'round') =>
  `<path d="${d}" fill="none" stroke="${paint}" stroke-width="${n(width)}" stroke-linecap="${cap}"/>`;

const box = (x: number, y: number, w: number, h: number): string =>
  `M${n(x)} ${n(y)}h${n(w)}v${n(h)}h${n(-w)}z`;

/** An ellipse turned by `degrees`, as a path. */
const oval = ([x, y]: Point, rx: number, ry: number, degrees = 0): string => {
  const angle = (degrees * Math.PI) / 180;
  const dx = rx * Math.cos(angle);
  const dy = rx * Math.sin(angle);
  const arc = `A${n(rx)} ${n(ry)} ${n(degrees)} 1 1`;
  return `M${n(x - dx)} ${n(y - dy)}${arc} ${n(x + dx)} ${n(y + dy)}${arc} ${n(x - dx)} ${n(y - dy)}z`;
};

const diamond = ([x, y]: Point, rx: number, ry: number): string =>
  `M${n(x - rx)} ${n(y)}L${n(x)} ${n(y - ry)}L${n(x + rx)} ${n(y)}L${n(x)} ${n(y + ry)}z`;

const polygon = (points: readonly Point[]): string => {
  const corners = points.map(([x, y]) => `${n(x)} ${n(y)}`).join('L');
  return `M${corners}z`;
};

/** A tile's corners: a shape centred on one is drawn at all four. */
const CORNERS: readonly Point[] = [
  [0, 0],
  [100, 0],
  [0, 100],
  [100, 100],
];

/** Four ovals meeting at a point, like the cut fruit of the sugar palm. */
function kawung({ ground, line, accent }: Paints): Tile {
  const ovals = [
    [25, 25, 45],
    [75, 25, 135],
    [25, 75, 135],
    [75, 75, 45],
  ] as const;
  const all = (rx: number, ry: number): string =>
    ovals.map(([x, y, turn]) => oval([x, y], rx, ry, turn)).join('');
  const seeds = ovals
    .flatMap(([x, y, turn]) =>
      [-9, 9].map((along) => {
        const angle = (turn * Math.PI) / 180;
        return oval(
          [x + along * Math.cos(angle), y + along * Math.sin(angle)],
          4,
          2,
          turn,
        );
      }),
    )
    .join('');
  const gaps = (
    [
      [50, 0],
      [0, 50],
      [100, 50],
      [50, 100],
    ] as const
  )
    .map((at) => diamond(at, 8, 8))
    .join('');
  return {
    shapes: [
      filled(all(30, 14), line),
      filled(all(25, 9.5), ground),
      filled(seeds, line),
      filled(gaps, accent),
    ],
  };
}

/** Slanting bands of linked S shapes, a row of diamonds between them. */
function parang({ ground, line, accent }: Paints): Tile {
  const blades = [-50, 0, 50, 100]
    .map(
      (x) =>
        `M${n(x + 46)} 8C${n(x + 14)} 8 ${n(x + 8)} 30 ${n(x + 26)} 40C${n(x + 42)} 49 ${n(x + 36)} 72 ${n(x + 4)} 72`,
    )
    .join('');
  const eyes = [-50, 0, 50, 100]
    .flatMap((x) => [
      oval([x + 38, 22], 4.5, 4.5),
      oval([x + 12, 58], 4.5, 4.5),
    ])
    .join('');
  const row = [0, 25, 50, 75, 100].map((x) => diamond([x, 90], 8, 5)).join('');
  return {
    turn: -45,
    shapes: [
      stroked(blades, line, 12),
      stroked(blades, ground, 3),
      filled(eyes, accent),
      filled(box(0, 80, 100, 1.5) + box(0, 98.5, 100, 1.5), line),
      filled(row, accent),
    ],
  };
}

/** Rain clouds in layers, each outline inside the last. */
function megaMendung({ ground, line, accent }: Paints): Tile {
  const layers = [line, ground, accent, ground, line];
  const puffs = [
    [-40, 10, 6.5],
    [-25, 5, 13],
    [0, -3, 20],
    [25, 5, 13],
    [40, 10, 6.5],
  ] as const;
  const cloud = ([x, y]: Point, inset: number): string =>
    puffs
      .filter(([, , r]) => r > inset)
      .map(([dx, dy, r]) =>
        oval([x + dx, y + dy], (r - inset) * 1.25, r - inset),
      )
      .join('');
  const places: readonly Point[] = [
    [50, 25],
    [0, 75],
    [100, 75],
  ];
  return {
    shapes: layers.map((paint, index) =>
      filled(places.map((at) => cloud(at, index * 2.6)).join(''), paint),
    ),
  };
}

/** Small stars scattered like flowers, with dots between. */
function truntum({ ground, line, accent }: Paints): Tile {
  const star = ([x, y]: Point): string =>
    [0, 45, 90, 135, 180, 225, 270, 315]
      .map((turn) => {
        const angle = (turn * Math.PI) / 180;
        return oval(
          [x + 11 * Math.cos(angle), y + 11 * Math.sin(angle)],
          7,
          2.4,
          turn,
        );
      })
      .join('');
  const stars: readonly Point[] = [
    [25, 25],
    [75, 75],
  ];
  const between: readonly Point[] = [
    [75, 25],
    [25, 75],
  ];
  const dots = between
    .flatMap(([x, y]) => [
      oval([x, y], 3, 3),
      oval([x - 8, y], 1.6, 1.6),
      oval([x + 8, y], 1.6, 1.6),
      oval([x, y - 8], 1.6, 1.6),
      oval([x, y + 8], 1.6, 1.6),
    ])
    .join('');
  return {
    shapes: [
      filled(stars.map(star).join(''), line),
      filled(stars.map((at) => oval(at, 5, 5)).join(''), accent),
      filled(stars.map((at) => oval(at, 2, 2)).join(''), ground),
      filled(dots, accent),
    ],
  };
}

/** Stepped diamonds, as gold thread lies across a loom's straight threads. */
function songket({ line, accent }: Paints): Tile {
  const CELLS = 20;
  const CELL = 100 / CELLS;
  const middle = (CELLS - 1) / 2;
  /** Rings of the diamond, by distance from the middle in cells. */
  const paintAt = (x: number, y: number): string | undefined => {
    const far = Math.abs(x - middle) + Math.abs(y - middle);
    if (far <= 1 || (far > 5 && far <= 7) || far > 17) return line;
    if ((far > 2 && far <= 4) || (far > 9 && far <= 10)) return accent;
    return undefined;
  };
  const runs = new Map([
    [line, ''],
    [accent, ''],
  ]);
  for (let y = 0; y < CELLS; y += 1)
    for (let x = 0; x < CELLS; x += 1) {
      const paint = paintAt(x, y);
      if (paint === undefined) continue;
      runs.set(
        paint,
        `${runs.get(paint) ?? ''}${box(x * CELL, y * CELL + 0.5, CELL, CELL - 1)}`,
      );
    }
  return { shapes: [...runs].map(([paint, d]) => filled(d, paint)) };
}

/** Bands crossed at right angles, deeper where they meet. */
function tartan({ line, accent }: Paints): Tile {
  const broad = [
    [8, 30],
    [62, 30],
  ] as const;
  const fine = [
    [0, 2],
    [49, 2],
    [22, 1.5],
    [76, 1.5],
    [98, 2],
  ] as const;
  const both = (bands: readonly (readonly [number, number])[], paint: string) =>
    [
      bands.map(([at, width]) => box(at, 0, width, 100)).join(''),
      bands.map(([at, width]) => box(0, at, 100, width)).join(''),
    ].map((d) => `<g opacity="0.55">${filled(d, paint)}</g>`);
  return { shapes: [...both(broad, accent), ...both(fine, line)] };
}

/**
 * Bands woven over and under. They cross at every quarter of the tile, except
 * at its corners and its middle, where they turn back and so close into loops.
 */
function knotwork({ ground, line, accent }: Paints): Tile {
  const band = (d: string, cap: string): string[] => [
    stroked(d, line, 13, cap),
    stroked(d, accent, 6, cap),
  ];
  /**
   * The two turns at a point where the bands do not cross: each runs straight
   * off its crossing, then curves back. `across` turns them on their side.
   */
  const turn = ([x, y]: Point, across = false): string =>
    [-1, 1]
      .map((side) => {
        const at = (far: number, along: number): string =>
          across
            ? `${n(x + along)} ${n(y + far * side)}`
            : `${n(x + far * side)} ${n(y + along)}`;
        return `M${at(25, -25)}L${at(15, -15)}C${at(9, -9)} ${at(9, 9)} ${at(15, 15)}L${at(25, 25)}`;
      })
      .join('');
  const turns = [
    ...CORNERS.map((corner) => turn(corner)),
    turn([50, 50], true),
  ].join('');
  const straights = (
    [
      [50, 0],
      [0, 50],
      [100, 50],
      [50, 100],
    ] as const
  )
    .map(
      ([x, y]) =>
        `M${n(x - 25)} ${n(y - 25)}L${n(x + 25)} ${n(y + 25)}M${n(x - 25)} ${n(y + 25)}L${n(x + 25)} ${n(y - 25)}`,
    )
    .join('');
  /** The band on top at a crossing, `lean` 1 for falling and -1 for rising. */
  const over = (points: readonly Point[], lean: 1 | -1, reach: number) =>
    points
      .map(
        ([x, y]) =>
          `M${n(x - reach)} ${n(y - reach * lean)}L${n(x + reach)} ${n(y + reach * lean)}`,
      )
      .join('');
  const falling: readonly Point[] = [
    [50, 0],
    [0, 50],
    [100, 50],
    [50, 100],
  ];
  const rising: readonly Point[] = [
    [25, 25],
    [75, 25],
    [25, 75],
    [75, 75],
  ];
  const crossing = (points: readonly Point[], lean: 1 | -1): string[] => [
    stroked(over(points, lean, 7.5), ground, 19, 'butt'),
    ...band(over(points, lean, 9.5), 'butt'),
  ];
  return {
    shapes: [
      ...band(turns + straights, 'butt'),
      ...crossing(falling, 1),
      ...crossing(rising, -1),
    ],
  };
}

/** A pieced star: a pinwheel square with two points on each side. */
function quiltBlock({ ground, line, accent }: Paints): Tile {
  const quarter = ([x, y]: Point): Point => [100 - y, x];
  const turned = (points: readonly Point[]): string => {
    let now = points;
    return [0, 1, 2, 3]
      .map(() => {
        const d = polygon(now);
        now = now.map(quarter);
        return d;
      })
      .join('');
  };
  return {
    shapes: [
      filled(box(27, 27, 46, 46), accent),
      filled(
        turned([
          [27, 25],
          [50, 25],
          [27, 2],
        ]) +
          turned([
            [73, 25],
            [50, 25],
            [73, 2],
          ]),
        line,
      ),
      filled(
        turned([
          [50, 50],
          [50, 29],
          [71, 29],
        ]),
        ground,
      ),
      filled(
        turned([
          [4, 4],
          [21, 4],
          [4, 21],
        ]),
        accent,
      ),
    ],
  };
}

const MOTIFS: ReadonlyMap<string, (paints: Paints) => Tile> = new Map([
  ['kawung', kawung],
  ['parang', parang],
  ['mega-mendung', megaMendung],
  ['truntum', truntum],
  ['songket', songket],
  ['tartan', tartan],
  ['knotwork', knotwork],
  ['quilt-block', quiltBlock],
]);

/** Every motif this package draws, as a course's `generator` names it. */
export const MOTIF_IDS: readonly string[] = [...MOTIFS.keys()];

/**
 * The motif `id` as an SVG that fills its box with the repeating pattern.
 *
 * `palette` names three colour tokens: ground, line and accent. `size` is one
 * repeat's side in CSS pixels. The SVG is decoration, hidden from assistive
 * technology, and the same inputs always give the same text.
 */
export function motifSvg(
  id: string,
  palette: readonly string[],
  size: number,
): string {
  const draw = MOTIFS.get(id);
  if (draw === undefined) throw new Error(`no motif named ${id}`);
  const [ground, line, accent, ...rest] = palette;
  if (
    ground === undefined ||
    line === undefined ||
    accent === undefined ||
    rest.length > 0 ||
    !palette.every((token) => /^[a-z][a-z0-9-]*$/.test(token))
  )
    throw new Error(
      'a motif’s palette is three colour tokens: ground, line and accent',
    );
  if (!Number.isFinite(size) || size <= 0)
    throw new Error('a motif’s size is a length above 0');

  const paints: Paints = {
    ground: `var(--${ground})`,
    line: `var(--${line})`,
    accent: `var(--${accent})`,
  };
  const { turn, shapes } = draw(paints);
  const side = String(size);
  const name = ['motif', id, ...palette, side.replace('.', '_')].join('-');
  const turned =
    turn === undefined ? '' : ` patternTransform="rotate(${n(turn)})"`;
  return [
    '<svg xmlns="http://www.w3.org/2000/svg" aria-hidden="true" width="100%" height="100%">',
    `<defs><pattern id="${name}" width="${side}" height="${side}" viewBox="0 0 100 100" patternUnits="userSpaceOnUse"${turned}>`,
    `<rect width="100" height="100" fill="${paints.ground}"/>`,
    ...shapes,
    '</pattern></defs>',
    `<rect width="100%" height="100%" fill="url(#${name})"/>`,
    '</svg>',
  ].join('');
}
