import type { ReactNode, SVGProps } from "react";

import { cn } from "@/lib/utils";

/**
 * FlagBid's own icons. One idea runs through all of them: flat solid blocks (the same shapes as the app's tiles), a second
 * block at reduced strength behind them, and one orange dot, which is the dot of the "i" in the logo. The dot is the part
 * that carries the meaning (the needle's tip, the pupil, the pin) and usually the part that moves.
 *
 *  - Colour: shapes take the text colour; the dot takes `--ic-dot` (orange; white on an orange ground, set in globals.css).
 *    A status icon takes one colour throughout, because there the colour is the message.
 *  - Motion: a part with an `ic-*` class plays once when its link, button or `.group` is hovered or focused, or becomes the
 *    current page or tab. Nothing moves for people who asked for less motion (globals.css).
 *  - Names follow the glyph they replace (`EyeIcon`), so a file switches by changing its import. Plain interface marks
 *    (arrows, chevrons, close, plus, tick) stay with lucide: they should be ordinary.
 */
export type IconProps = SVGProps<SVGSVGElement>;

function Svg({ children, className, ...props }: IconProps & { children: ReactNode }) {
  const labelled = props["aria-label"] !== undefined;
  return (
    <svg
      viewBox="0 0 24 24"
      width={24}
      height={24}
      fill="currentColor"
      focusable="false"
      aria-hidden={labelled ? undefined : true}
      className={cn("ic", className)}
      {...props}
    >
      {children}
    </svg>
  );
}

/** The second, weaker block. */
const soft = { opacity: 0.38 } as const;
/** A round-ended stroke in the text colour. */
const line = { fill: "none", stroke: "currentColor", strokeWidth: 2.2, strokeLinecap: "round", strokeLinejoin: "round" } as const;
const Dot = ({ cx, cy, r = 2.4, className = "ic-hop" }: { cx: number; cy: number; r?: number; className?: string }) => (
  <circle cx={cx} cy={cy} r={r} className={className} style={{ fill: "var(--ic-dot, var(--brand))" }} />
);

// Paths for shapes with holes (fill-rule evenodd), so what is behind the icon shows through on any ground.
const circle = (x: number, y: number, r: number) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${r * 2} 0a${r} ${r} 0 1 0 ${-r * 2} 0Z`;
const box = (x: number, y: number, w: number, h: number, r: number) =>
  `M${x + r} ${y}h${w - 2 * r}a${r} ${r} 0 0 1 ${r} ${r}v${h - 2 * r}a${r} ${r} 0 0 1 ${-r} ${r}h${-(w - 2 * r)}a${r} ${r} 0 0 1 ${-r} ${-r}v${-(h - 2 * r)}a${r} ${r} 0 0 1 ${r} ${-r}Z`;
const Cut = ({ d, ...rest }: SVGProps<SVGPathElement>) => <path fillRule="evenodd" clipRule="evenodd" d={d} {...rest} />;

/* ── Places in the app ─────────────────────────────────────────────── */

/** Dashboard: a gauge whose needle swings up to the dot. */
export const GaugeIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M2 15a10 10 0 0 1 20 0v2.2a2.8 2.8 0 0 1-2.8 2.8H4.800a2.8 2.8 0 0 1-2.8-2.8Z" {...soft} />
    <path d="M12 16 7.200 9.600" {...line} strokeWidth={2.6} className="ic-needle" style={{ transformOrigin: "12px 16px" }} />
    <circle cx={12} cy={16} r={2.6} />
    <Dot cx={17.4} cy={10.4} r={2.1} />
  </Svg>
);

/** Compare: two lots side by side, one a step ahead. */
export const LayoutGridIcon = (p: IconProps) => (
  <Svg {...p}>
    <rect x={2.5} y={9.5} width={8.5} height={12} rx={2.2} {...soft} className="ic-sink" />
    <rect x={13} y={7.5} width={8.5} height={14} rx={2.2} className="ic-lift" />
    <Dot cx={17.25} cy={3.9} />
  </Svg>
);

export const CalculatorIcon = (p: IconProps) => (
  <Svg {...p}>
    <Cut d={box(4, 2, 16, 20, 3.5) + box(7, 5, 10, 4.2, 1.2)} />
    <g fill="none" stroke="var(--ic-ground, var(--card))" strokeWidth={2.4} strokeLinecap="round">
      <path d="M8.300 13.200h.01M12 13.200h.01M8.300 17.600h.01M12 17.600h.01" />
    </g>
    <Dot cx={15.9} cy={15.4} r={2.1} className="ic-press" />
  </Svg>
);

/** Watchlist: the dot is the pupil and looks around. */
export const EyeIcon = (p: IconProps) => (
  <Svg {...p}>
    <Cut
      d={
        "M12 4.500c5 0 8.700 3.300 10.500 6.500a2 2 0 0 1 0 2C20.700 16.200 17 19.500 12 19.500S3.300 16.200 1.500 13a2 2 0 0 1 0-2C3.300 7.800 7 4.500 12 4.500Z" +
        circle(12, 12, 4.7)
      }
    />
    <Dot cx={12} cy={12} r={2.5} className="ic-look" />
  </Svg>
);

export const EyeOffIcon = (p: IconProps) => (
  <Svg {...p}>
    <path
      d="M1.500 11C3.300 7.800 7 4.500 12 4.500S20.700 7.800 22.500 11a2 2 0 0 1 0 2C20.700 16.200 17 19.500 12 19.500S3.300 16.200 1.500 13a2 2 0 0 1 0-2Z"
      {...soft}
    />
    <path d="M4 4l16 16" {...line} strokeWidth={2.6} />
  </Svg>
);

/** History: a dial with its hands; the dot is the time it goes back to. */
export const HistoryIcon = (p: IconProps) => (
  <Svg {...p}>
    <circle cx={12.5} cy={12.5} r={9.5} {...soft} />
    <path d="M12.500 7v5.500l3.800 2.300" {...line} strokeWidth={2.6} className="ic-rewind" style={{ transformOrigin: "12.5px 12.5px" }} />
    <Dot cx={4.2} cy={5} r={2.5} />
  </Svg>
);

/** Journal: an open book with a page that turns. */
export const BookOpenIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M11.100 6.500C9.300 4.800 6.700 4 3.700 4A1.700 1.700 0 0 0 2 5.700v11.100c0 .9.700 1.600 1.600 1.700 2.800.1 5.300.8 7.500 2.500Z" />
    <path d="M12.900 6.500C14.700 4.800 17.300 4 20.300 4A1.700 1.700 0 0 1 22 5.700v11.100c0 .9-.7 1.600-1.600 1.700-2.800.1-5.300.8-7.500 2.500Z" {...soft} />
    <Dot cx={17.4} cy={10} r={2.1} />
  </Svg>
);
export const BookPlusIcon = BookOpenIcon;

/** Settings: a cog around the dot. */
export const SettingsIcon = (p: IconProps) => (
  <Svg {...p}>
    <g className="ic-turn" style={{ transformOrigin: "12px 12px" }}>
      <g {...soft}>
        {[0, 60, 120].map((a) => (
          <rect key={a} x={9.4} y={1.5} width={5.2} height={21} rx={1.7} transform={`rotate(${a} 12 12)`} />
        ))}
      </g>
      <Cut d={circle(12, 12, 7.4) + circle(12, 12, 4)} />
    </g>
    <Dot cx={12} cy={12} r={2.2} className="" />
  </Svg>
);

export const CreditCardIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M2 8.200V7.400A3.400 3.400 0 0 1 5.400 4h13.200A3.400 3.400 0 0 1 22 7.400v.8Z" />
    <path d="M2 10.800h20v5.800a3.400 3.400 0 0 1-3.400 3.400H5.400A3.400 3.400 0 0 1 2 16.600Z" {...soft} />
    <Dot cx={17.7} cy={15.6} className="ic-slide" />
  </Svg>
);

const SHIELD =
  "M12 1.800 20 4.600a1.500 1.500 0 0 1 1 1.400v5.500c0 5-3.500 8.600-8.400 10.600a1.600 1.600 0 0 1-1.200 0C6.500 20.100 3 16.500 3 11.500V6a1.500 1.500 0 0 1 1-1.400Z";
const SHIELD_HALF = "M12 1.800v20.400a1.600 1.600 0 0 1-.6-.1C6.500 20.100 3 16.500 3 11.500V6a1.500 1.500 0 0 1 1-1.400Z";
export const ShieldIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d={SHIELD} {...soft} />
    <path d={SHIELD_HALF} />
    <Dot cx={16.3} cy={10} r={2.2} />
  </Svg>
);
export const ShieldCheckIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d={SHIELD} {...soft} />
    <path d="m7.800 11.800 3 3 5.400-5.800" {...line} strokeWidth={2.6} />
  </Svg>
);
export const ShieldAlertIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d={SHIELD} {...soft} />
    <path d="M12 7v5" {...line} strokeWidth={2.6} />
    <circle cx={12} cy={16} r={1.6} />
  </Svg>
);

/* ── The report's sections ─────────────────────────────────────────── */

/** Overview: the app's own tile board. */
export const LayoutDashboardIcon = (p: IconProps) => (
  <Svg {...p}>
    <rect x={2.5} y={2.5} width={11} height={11} rx={2.6} />
    <rect x={15.5} y={8.5} width={6} height={13} rx={2} {...soft} />
    <rect x={2.5} y={15.5} width={11} height={6} rx={2} {...soft} />
    <Dot cx={18.5} cy={4.7} />
  </Svg>
);

/** Damage: a lens that found something. */
export const ScanSearchIcon = (p: IconProps) => (
  <Svg {...p}>
    <g className="ic-sweep">
      <path d="m16.800 16.800 4 4" {...line} strokeWidth={3.6} />
      <Cut d={circle(10.5, 10.5, 8.5) + circle(10.5, 10.5, 5.7)} />
      <Dot cx={10.5} cy={10.5} r={2.6} className="" />
    </g>
  </Svg>
);
export const SearchIcon = ScanSearchIcon;

export const WrenchIcon = (p: IconProps) => (
  <Svg {...p}>
    <g className="ic-tighten" style={{ transformOrigin: "15.5px 8.5px" }}>
      <path d="m13.500 10.500-8 8" {...line} strokeWidth={5.2} />
      <path d="M20.900 7.300a1 1 0 0 1 1.700.7 6.600 6.600 0 1 1-6.600-6.600 1 1 0 0 1 .7 1.700l-2.200 2.200a1.800 1.800 0 0 0 0 2.500l1.700 1.700a1.800 1.800 0 0 0 2.500 0Z" />
    </g>
    <Dot cx={18.9} cy={18.9} />
  </Svg>
);

/** Market: columns climbing to the dot. */
export const TrendingUpIcon = (p: IconProps) => (
  <Svg {...p}>
    <rect x={2.5} y={14.5} width={5} height={7} rx={1.6} {...soft} className="ic-grow" style={{ animationDelay: "0ms" }} />
    <rect x={9.5} y={11} width={5} height={10.5} rx={1.6} {...soft} className="ic-grow" style={{ animationDelay: "70ms" }} />
    <rect x={16.5} y={7.5} width={5} height={14} rx={1.6} className="ic-grow" style={{ animationDelay: "140ms" }} />
    <Dot cx={19} cy={3.8} />
  </Svg>
);

export const CarFrontIcon = (p: IconProps) => (
  <Svg {...p}>
    <path
      d="M4 17h4.500v2.700A1.800 1.800 0 0 1 6.700 21.500h-.9A1.800 1.800 0 0 1 4 19.700ZM15.500 17H20v2.700a1.800 1.800 0 0 1-1.800 1.800h-.9a1.800 1.800 0 0 1-1.800-1.800Z"
      {...soft}
    />
    <Cut d="M7.700 3h8.600a2.700 2.700 0 0 1 2.600 1.900l1.500 4.700a3.600 3.600 0 0 1 1.600 3V16.200a1.800 1.800 0 0 1-1.800 1.800H3.800A1.800 1.800 0 0 1 2 16.200v-3.600a3.600 3.600 0 0 1 1.600-3L5.100 4.900A2.700 2.700 0 0 1 7.700 3Zm.1 2.700L6.700 9.300h10.600l-1.100-3.600Z" />
    <circle cx={6.5} cy={13.6} r={1.7} fill="var(--ic-ground, var(--card))" />
    <Dot cx={17.5} cy={13.6} r={1.9} className="ic-flash" />
  </Svg>
);

/** Logistics: from the yard to the port. */
export const RouteIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M6 18.500h9.500a3.500 3.500 0 0 0 0-7h-7a3.500 3.500 0 0 1 0-7H16" {...line} {...soft} strokeWidth={2.6} />
    <circle cx={5} cy={18.5} r={3.2} />
    <Dot cx={18.8} cy={4.8} r={3} />
  </Svg>
);

export const ClipboardListIcon = (p: IconProps) => (
  <Svg {...p}>
    <rect x={4} y={3.8} width={16} height={18.2} rx={3} {...soft} />
    <rect x={8} y={1.8} width={8} height={5} rx={1.8} />
    <path d="M11.500 12H16M11.500 17H16" {...line} />
    <circle cx={8} cy={12} r={1.5} />
    <Dot cx={8} cy={17} r={1.7} />
  </Svg>
);
export const ClipboardCheckIcon = (p: IconProps) => (
  <Svg {...p}>
    <rect x={4} y={3.8} width={16} height={18.2} rx={3} {...soft} />
    <rect x={8} y={1.8} width={8} height={5} rx={1.8} />
    <path d="m8 14.200 2.800 2.800 5.200-5.600" {...line} strokeWidth={2.5} />
  </Svg>
);

/** What-if: three sliders, one being moved. */
export const SlidersHorizontalIcon = (p: IconProps) => (
  <Svg {...p}>
    <g {...line} {...soft}>
      <path d="M3 5.500h18M3 12h18M3 18.500h18" />
    </g>
    <rect x={5} y={2.7} width={4.2} height={5.6} rx={1.6} />
    <Dot cx={15.5} cy={12} r={2.9} className="ic-slide" />
    <rect x={7} y={15.7} width={4.2} height={5.6} rx={1.6} />
  </Svg>
);

/* ── Things ────────────────────────────────────────────────────────── */

export const CalendarClockIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M2.500 10.500h19v8a3.500 3.500 0 0 1-3.500 3.500H6a3.500 3.500 0 0 1-3.500-3.500Z" {...soft} />
    <path d="M7 1.500a1.300 1.300 0 0 1 1.300 1.300v.7h7.400v-.7a1.300 1.300 0 0 1 2.600 0v.7a3.500 3.500 0 0 1 3.200 3.500v1.500h-19V7a3.500 3.500 0 0 1 3.200-3.500v-.7A1.300 1.300 0 0 1 7 1.500Z" />
    <Dot cx={16} cy={16} r={2.6} />
  </Svg>
);

export const MapPinIcon = (p: IconProps) => (
  <Svg {...p}>
    <ellipse cx={12} cy={20.5} rx={6} ry={2} {...soft} />
    <g className="ic-hop">
      <Cut
        d={
          "M12 1.500a7.700 7.700 0 0 1 7.700 7.700c0 4.200-3.200 7.800-6.700 11.300a1.400 1.400 0 0 1-2 0C7.500 17 4.300 13.400 4.300 9.200A7.700 7.700 0 0 1 12 1.500Z" +
          circle(12, 9.2, 4)
        }
      />
      <Dot cx={12} cy={9.2} r={2.3} className="" />
    </g>
  </Svg>
);

const SHEET = "M7 2h6.500v5A2.500 2.500 0 0 0 16 9.500h4.500V19a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3V5a3 3 0 0 1 3-3Z";
export const FileDownIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d={SHEET} {...soft} />
    <path d="M15.500 2.300 20.200 7H16.500a1 1 0 0 1-1-1Z" />
    <path d="M12.200 11v6.500m-3-2.800 3 3 3-3" {...line} className="ic-drop" />
  </Svg>
);
export const FileSearchIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d={SHEET} {...soft} />
    <path d="M15.500 2.300 20.200 7H16.500a1 1 0 0 1-1-1Z" />
    <path d="M8 12.500h5M8 17h3" {...line} />
    <Dot cx={16.5} cy={17} r={2.5} />
  </Svg>
);

/** A shared link: two halves and the dot that joins them. */
export const Link2Icon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M9.500 6.500H7a5.500 5.500 0 0 0 0 11h2.500" {...line} strokeWidth={2.8} className="ic-join-l" />
    <path d="M14.500 6.500H17a5.500 5.500 0 0 1 0 11h-2.500" {...line} {...soft} strokeWidth={2.8} className="ic-join-r" />
    <Dot cx={12} cy={12} r={2.4} />
  </Svg>
);

export const BellIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M9 19.500h6a3 3 0 0 1-6 0Z" {...soft} />
    <path
      d="M12 2a7 7 0 0 1 7 7v3.500l1.700 2.800A1.500 1.500 0 0 1 19.400 17.600H4.600a1.500 1.500 0 0 1-1.300-2.300L5 12.500V9a7 7 0 0 1 7-7Z"
      className="ic-ring"
      style={{ transformOrigin: "12px 2px" }}
    />
    <Dot cx={18.5} cy={4.8} r={2.8} />
  </Svg>
);

export const ReceiptIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M4 4.500A2.500 2.500 0 0 1 6.500 2h11A2.500 2.500 0 0 1 20 4.500V22l-2.700-2-2.600 2-2.700-2-2.700 2-2.600-2L4 22Z" {...soft} />
    <path d="M8 7.500h8M8 12h3" {...line} />
    <Dot cx={15.3} cy={13.5} r={2.4} />
  </Svg>
);

export const GlobeIcon = (p: IconProps) => (
  <Svg {...p}>
    <circle cx={12} cy={12} r={10} {...soft} />
    <ellipse cx={12} cy={12} rx={4.3} ry={8.9} {...line} />
    <path d="M3.200 12h17.600" {...line} />
    <Dot cx={17.8} cy={5.8} r={2.7} />
  </Svg>
);

export const KeyRoundIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="m11.500 12.500-8 8M6.300 17.700l2.700 2.700" {...line} strokeWidth={3} />
    <circle cx={15.5} cy={8.5} r={6.5} />
    <Dot cx={16.8} cy={7.2} r={2.2} />
  </Svg>
);

export const PlugIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M8.500 2.500V7M15.500 2.500V7" {...line} {...soft} strokeWidth={2.8} />
    <path d="M4.500 8.200A1.200 1.200 0 0 1 5.700 7h12.600a1.200 1.200 0 0 1 1.200 1.200V11a7.500 7.500 0 0 1-15 0Z" />
    <path d="M12 18v.5" {...line} strokeWidth={2.8} />
    <Dot cx={12} cy={21} r={2} />
  </Svg>
);
export const PlugZapIcon = PlugIcon;

export const RadioIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M7.700 16.300a6 6 0 0 1 0-8.600M16.300 7.700a6 6 0 0 1 0 8.600" {...line} />
    <path d="M4.600 19.400a10.500 10.500 0 0 1 0-14.800M19.400 4.600a10.500 10.500 0 0 1 0 14.800" {...line} {...soft} />
    <Dot cx={12} cy={12} r={2.6} className="ic-flash" />
  </Svg>
);

export const GiftIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M4 12.500h16V19a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3Z" {...soft} />
    <rect x={2.5} y={6.5} width={19} height={4.8} rx={1.6} className="ic-lift" />
    <path d="M12 12.500V22" {...line} strokeWidth={2.6} />
    <Dot cx={12} cy={3.4} r={2.3} />
  </Svg>
);
export const TicketIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M2 7.500A2.500 2.500 0 0 1 4.500 5H14v14H4.500A2.500 2.500 0 0 1 2 16.500v-1.900a2.700 2.700 0 0 0 0-5.200Z" />
    <path d="M15.500 5h4A2.500 2.500 0 0 1 22 7.500v1.900a2.700 2.700 0 0 0 0 5.200v1.900a2.500 2.500 0 0 1-2.500 2.500h-4Z" {...soft} />
    <Dot cx={8.2} cy={12} r={2.4} />
  </Svg>
);

/** "Worked out for you": a four-point flash and the dot. */
export const SparklesIcon = (p: IconProps) => (
  <Svg {...p}>
    <path
      d="M10 3.500c.5 0 .9.300 1 .8.900 4 2.700 5.800 6.700 6.700a1 1 0 0 1 0 2c-4 .9-5.800 2.700-6.700 6.700a1 1 0 0 1-2 0c-.9-4-2.700-5.800-6.700-6.700a1 1 0 0 1 0-2c4-.9 5.800-2.700 6.700-6.700.1-.5.500-.8 1-.8Z"
      className="ic-press"
    />
    <Dot cx={19} cy={5} />
    <circle cx={19.5} cy={19} r={1.6} {...soft} />
  </Svg>
);
export const WandSparklesIcon = SparklesIcon;

export const ScanLineIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M3 8V6a3 3 0 0 1 3-3h2M16 3h2a3 3 0 0 1 3 3v2M21 16v2a3 3 0 0 1-3 3h-2M8 21H6a3 3 0 0 1-3-3v-2" {...line} strokeWidth={2.6} />
    <path d="M6.500 12h11" {...line} {...soft} />
    <Dot cx={12} cy={12} r={2.6} className="ic-slide" />
  </Svg>
);

export const ImagePlusIcon = (p: IconProps) => (
  <Svg {...p}>
    <rect x={2} y={4} width={20} height={17} rx={3.6} {...soft} />
    <path d="M2 17.200 7.200 11.500a1.600 1.600 0 0 1 2.300 0l3.700 4 1.800-1.700a1.600 1.600 0 0 1 2.200 0l4.700 4.400A3.600 3.600 0 0 1 18.400 21H5.600A3.600 3.600 0 0 1 2 17.400Z" />
    <Dot cx={16.5} cy={8.8} r={2.2} />
  </Svg>
);

export const MailCheckIcon = (p: IconProps) => (
  <Svg {...p}>
    <rect x={2} y={4.5} width={20} height={15.5} rx={3.4} {...soft} />
    <path d="m4 7.800 6.600 5a2.300 2.300 0 0 0 2.800 0l6.600-5" {...line} strokeWidth={2.5} />
    <Dot cx={20} cy={5} r={2.9} />
  </Svg>
);

export const BatteryWarningIcon = (p: IconProps) => (
  <Svg {...p}>
    <rect x={1.5} y={6} width={18} height={12} rx={3.2} {...soft} />
    <rect x={20.5} y={9.5} width={2} height={5} rx={1} />
    <rect x={4} y={8.5} width={4.5} height={7} rx={1.3} />
    <path d="M13.500 8.800v2.700" {...line} />
    <circle cx={13.5} cy={15} r={1.3} />
  </Svg>
);

export const WifiOffIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M3 9.500a13 13 0 0 1 18 0M6.500 13.500a8 8 0 0 1 11 0" {...line} {...soft} strokeWidth={2.6} />
    <circle cx={12} cy={18.3} r={2.2} />
    <path d="M4 3.500 20 20.500" {...line} strokeWidth={2.6} />
  </Svg>
);

export const SunIcon = (p: IconProps) => (
  <Svg {...p}>
    <g className="ic-turn" style={{ transformOrigin: "12px 12px" }} {...line}>
      <path d="M12 2v1.800M12 20.200V22M2 12h1.800M20.200 12H22M4.900 4.900l1.300 1.300M17.800 17.800l1.300 1.300M4.900 19.100l1.300-1.300M17.800 6.200l1.300-1.300" />
    </g>
    <Dot cx={12} cy={12} r={4.9} className="" />
  </Svg>
);
export const MoonIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M10.200 2.700a1 1 0 0 1 1.100 1.500 7 7 0 0 0 8.500 8.500 1 1 0 0 1 1.500 1.100A9.800 9.800 0 1 1 10.200 2.700Z" />
    <Dot cx={18} cy={5.5} r={2.2} />
  </Svg>
);

/** Money: a stack of coins with one more landing on it. */
export const CoinsIcon = (p: IconProps) => (
  <Svg {...p}>
    <rect x={3} y={17} width={18} height={4.5} rx={2.25} />
    <rect x={3} y={11.5} width={18} height={4.5} rx={2.25} {...soft} />
    <Dot cx={12} cy={6} r={3.2} />
  </Svg>
);

export const TruckIcon = (p: IconProps) => (
  <Svg {...p}>
    <rect x={1.5} y={5} width={12.5} height={12} rx={2.2} />
    <path d="M15.5 8.5h3a2 2 0 0 1 1.700.9l1.900 2.900a2 2 0 0 1 .4 1.200V15a2 2 0 0 1-2 2h-5Z" {...soft} />
    <circle cx={6.5} cy={18.5} r={2.6} stroke="var(--ic-ground, var(--card))" strokeWidth={1.4} />
    <Dot cx={17.8} cy={18.5} r={2.3} />
  </Svg>
);

/** No photo: the picture icon, struck through. */
export const ImageOffIcon = (p: IconProps) => (
  <Svg {...p}>
    <rect x={2} y={4} width={20} height={17} rx={3.6} {...soft} />
    <path d="M4 3l16 19" {...line} strokeWidth={2.6} />
  </Svg>
);

/* ── Status: one colour, because the colour is the message ─────────── */

const STEM = box(10.7, 10.3, 2.6, 7.2, 1.3);
export const InfoIcon = (p: IconProps) => (
  <Svg {...p}>
    <Cut d={circle(12, 12, 10) + STEM + circle(12, 7.3, 1.6)} />
  </Svg>
);
const BANG = box(10.7, 6.3, 2.6, 7.2, 1.3);
export const CircleAlertIcon = (p: IconProps) => (
  <Svg {...p}>
    <Cut d={circle(12, 12, 10) + BANG + circle(12, 16.7, 1.6)} />
  </Svg>
);
export const TriangleAlertIcon = (p: IconProps) => (
  <Svg {...p}>
    <Cut
      d={
        "M9.700 3.300a2.700 2.700 0 0 1 4.600 0l8 13.700A2.700 2.700 0 0 1 20 21H4a2.700 2.700 0 0 1-2.300-4Z" +
        box(10.7, 7.7, 2.6, 6.3, 1.3) +
        circle(12, 16.9, 1.5)
      }
    />
  </Svg>
);
export const AlertTriangleIcon = TriangleAlertIcon;
export const CircleCheckIcon = (p: IconProps) => (
  <Svg {...p}>
    <circle cx={12} cy={12} r={10} {...soft} />
    <path d="m7.500 12.300 3.200 3.200 6-6.400" {...line} strokeWidth={2.7} />
  </Svg>
);
export const CheckCircle2Icon = CircleCheckIcon;
export const XCircleIcon = (p: IconProps) => (
  <Svg {...p}>
    <circle cx={12} cy={12} r={10} {...soft} />
    <path d="m8.500 8.500 7 7M15.500 8.500l-7 7" {...line} strokeWidth={2.7} />
  </Svg>
);
export const OctagonXIcon = (p: IconProps) => (
  <Svg {...p}>
    <path
      d="M8.300 2h7.400a2 2 0 0 1 1.400.6l4.300 4.300A2 2 0 0 1 22 8.300v7.400a2 2 0 0 1-.6 1.400l-4.300 4.300a2 2 0 0 1-1.400.6H8.300a2 2 0 0 1-1.400-.6l-4.300-4.300a2 2 0 0 1-.6-1.400V8.300a2 2 0 0 1 .6-1.400l4.300-4.300A2 2 0 0 1 8.300 2Z"
      {...soft}
    />
    <path d="m8.500 8.500 7 7M15.500 8.500l-7 7" {...line} strokeWidth={2.7} />
  </Svg>
);

/* ── The verdict: a flag, because that is the name on the door ─────── */

const CLOTH = "M0 0h11.600a1 1 0 0 1 .8 1.600L10.300 4.500l2.100 2.900a1 1 0 0 1-.8 1.600H0Z";
/**
 * The verdict as a flag on its pole: raised for GO, half way for BE CAUTIOUS, at the foot for WALK AWAY. The height says it
 * without the colour. `raise` makes it climb there once, when it first appears.
 */
export function VerdictFlag({ verdict, raise = false, ...p }: IconProps & { verdict: "GO" | "BE_CAUTIOUS" | "WALK_AWAY"; raise?: boolean }) {
  const y = { GO: 3, BE_CAUTIOUS: 7.5, WALK_AWAY: 12 }[verdict];
  return (
    <Svg {...p}>
      <path d="M6 2.300v19.400" {...line} strokeWidth={2.4} />
      <g transform={`translate(8.4 ${y})`}>
        <path d={CLOTH} className={raise ? "ic-raise" : undefined} style={{ ["--from" as string]: `${12 - y}px` }} />
      </g>
    </Svg>
  );
}

/* ── Waiting ───────────────────────────────────────────────────────── */

/**
 * The app's waiting sign, instead of a spinner: three bid steps rising in turn and the logo's dot hopping up them.
 * For people who asked for less motion it only fades gently, so it still reads as busy.
 */
export const BidLoader = ({ className, ...p }: IconProps) => (
  <Svg className={cn("bid-loader", className)} {...p}>
    <rect x={2.5} y={15.5} width={5} height={6} rx={1.5} />
    <rect x={9.5} y={12} width={5} height={9.5} rx={1.5} />
    <rect x={16.5} y={8.5} width={5} height={13} rx={1.5} />
    <circle cx={5} cy={11.3} r={2.5} style={{ fill: "var(--ic-dot, var(--brand))" }} />
  </Svg>
);
