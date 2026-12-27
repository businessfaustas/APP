import Image from "next/image";

import { cn } from "@/lib/utils";

const OBJECTS = { flag: "/art/flag-metal.webp", tokens: "/art/tokens-metal.webp" } as const;

/**
 * One of our own rendered objects in black metal and copper: the FlagBid flag, or a stack of credit tokens. A light passes over it now
 * and then (the picture is its own mask). It is decoration, so it has no text for a screen reader.
 */
export function MetalObject({
  object,
  className,
  sizes = "360px",
  priority = false,
}: {
  object: keyof typeof OBJECTS;
  className?: string;
  sizes?: string;
  priority?: boolean;
}) {
  const src = OBJECTS[object];
  return (
    <div aria-hidden="true" className={cn("pointer-events-none aspect-square select-none", className)}>
      <div className="relative size-full">
        <Image src={src} alt="" fill sizes={sizes} priority={priority} className="object-contain" />
        <div className="glint absolute inset-0" style={{ maskImage: `url(${src})`, maskSize: "contain", maskRepeat: "no-repeat", maskPosition: "center" }} />
      </div>
    </div>
  );
}
