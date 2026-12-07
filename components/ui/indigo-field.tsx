import { cn } from "@/lib/utils";

/**
 * The brand's indigo field: the hero panels of the home page, the dashboard and the sign-in page. It is the same indigo in light
 * and dark mode, with film grain and two faint arcs, and its children are drawn in the dark theme's colours (`dark`), so inputs,
 * badges and muted text keep working on it. Put the content inside; it sits above the decoration.
 */
export function IndigoField({
  children,
  className,
  as: Tag = "div",
  arcs = true,
}: {
  children: React.ReactNode;
  className?: string;
  as?: "div" | "section" | "aside";
  arcs?: boolean;
}) {
  return (
    <Tag className={cn("dark indigo-field relative isolate overflow-hidden text-white [--muted-foreground:#dfe3ff]", className)}>
      {arcs && (
        <>
          <span aria-hidden="true" className="absolute -top-[26rem] -left-[18rem] -z-10 size-[56rem] rounded-full border border-white/15" />
          <span aria-hidden="true" className="absolute -top-[17rem] -left-[10rem] -z-10 size-[39rem] rounded-full border border-white/15" />
        </>
      )}
      <span aria-hidden="true" className="grain absolute inset-0 -z-10" />
      {children}
    </Tag>
  );
}
