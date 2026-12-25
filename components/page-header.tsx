import { cn } from "@/lib/utils";

export function PageHeader({
  title,
  description,
  actions,
  className,
}: {
  title: React.ReactNode;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col gap-3 px-2 pt-6 pb-4 sm:flex-row sm:items-end sm:justify-between", className)}>
      <div className="min-w-0">
        <h1 className="rise display text-[2.4rem] sm:text-[3.2rem]">{title}</h1>
        {description && <p className="text-muted-foreground mt-1.5 max-w-2xl text-sm sm:text-base">{description}</p>}
      </div>
      {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function PageContainer({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cn("mx-auto w-full max-w-[1280px] space-y-2.5 px-3 py-3 sm:px-4", className)}>{children}</div>;
}

const WAVE = Array.from({ length: 13 * 5 }, (_, i) => ({ x: i % 13, y: Math.floor(i / 13) }));

/**
 * What a list shows before anything is in it: the page's icon on an ink disc, in front of a small field of dots (the dashboard's
 * chart dots) with a wave running out from behind it.
 */
export function EmptyState({ icon, title, children }: { icon?: React.ReactNode; title: string; children?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 rounded-[1.75rem] border border-dashed px-6 py-14 text-center">
      {icon && (
        <div className="group relative mb-5 grid place-items-center">
          <div aria-hidden="true" className="grid grid-cols-[repeat(13,0.5rem)] gap-2.5 [mask-image:radial-gradient(60%_90%_at_50%_50%,black_30%,transparent)]">
            {WAVE.map(({ x, y }) => (
              <span
                key={`${x}-${y}`}
                className="dot-wave bg-foreground/20 size-2 rounded-full"
                style={{ ["--i" as string]: Math.abs(x - 6) + Math.abs(y - 2) }}
              />
            ))}
          </div>
          <div className="bg-foreground text-background absolute grid size-[5.5rem] place-items-center rounded-full [--ic-ground:var(--foreground)] [&_svg]:size-11">
            {icon}
          </div>
        </div>
      )}
      <div className="text-lg font-semibold tracking-tight">{title}</div>
      {children && <div className="text-muted-foreground max-w-md text-sm">{children}</div>}
    </div>
  );
}
