"use client";

import { useLayoutEffect, useRef, useState, type ReactNode } from "react";

import { cn } from "@/lib/utils";

/**
 * A single line that shrinks, never past `min`, until it fits the width it is given: a big word such as a verdict is longer in
 * some languages ("ATSARGIAI" is wider than "BE CAUTIOUS" is tall) and must not be cut off at the edge of its tile.
 * Size it with the usual font-size classes; this only scales that down.
 */
export function FitText({ children, className, min = 0.45, ...rest }: { children: ReactNode; className?: string; min?: number } & React.ComponentProps<"div">) {
  const box = useRef<HTMLDivElement>(null);
  const text = useRef<HTMLSpanElement>(null);
  const [scale, setScale] = useState(1);
  const scaleRef = useRef(1);

  useLayoutEffect(() => {
    const b = box.current;
    const s = text.current;
    if (!b || !s) return;
    const fit = () => {
      // the span is measured at its current scale, so the natural width is what it measures divided by that scale
      const natural = s.offsetWidth / scaleRef.current;
      if (!natural || !b.clientWidth) return;
      const next = Math.max(min, Math.min(1, Math.floor((b.clientWidth / natural) * 1000) / 1000));
      if (Math.abs(next - scaleRef.current) > 0.002) {
        scaleRef.current = next;
        setScale(next);
      }
    };
    fit();
    const ro = new ResizeObserver(fit); // the tile's width changes, and so does the text's when the display font arrives
    ro.observe(b);
    ro.observe(s);
    return () => ro.disconnect();
  }, [children, min]);

  return (
    <div ref={box} className={cn("max-w-full overflow-hidden", className)} {...rest}>
      <span ref={text} className="inline-block whitespace-nowrap" style={{ fontSize: `${scale}em` }}>
        {children}
      </span>
    </div>
  );
}
