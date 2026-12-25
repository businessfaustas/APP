import { BidLoader } from "@/components/icons";

/** Shown instantly while a page streams in, so a slow connection sees progress instead of a blank screen. */
export default function Loading() {
  return (
    <div role="status" aria-live="polite" aria-busy="true" className="grid min-h-[50dvh] place-items-center">
      <BidLoader className="size-14" />
      <span className="sr-only">Loading…</span>
    </div>
  );
}
