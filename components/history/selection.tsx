"use client";

import { Trash2Icon } from "lucide-react";
import { useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useT } from "@/lib/i18n/client";

interface Selection {
  selected: ReadonlySet<string>;
  /** Reports on this page that can be removed (the ones not being made right now). */
  removable: readonly string[];
  toggle: (id: string) => void;
  toggleAll: () => void;
  clear: () => void;
  askDelete: (ids: string[]) => void;
}

const Ctx = createContext<Selection | null>(null);

function useSelection(): Selection {
  const v = useContext(Ctx);
  if (!v) throw new Error("History selection used outside <HistorySelection>");
  return v;
}

/** Holds what is ticked on the History page and the "delete?" question; the table and the bar around it are its children. */
export function HistorySelection({ removable, children }: { removable: string[]; children: ReactNode }) {
  const t = useT();
  const router = useRouter();
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const [asking, setAsking] = useState<string[] | null>(null);
  const [busy, setBusy] = useState(false);

  const toggle = useCallback((id: string) => {
    setSelected((cur) => {
      const next = new Set(cur);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  }, []);
  const toggleAll = useCallback(() => {
    setSelected((cur) => (removable.length > 0 && removable.every((id) => cur.has(id)) ? new Set() : new Set(removable)));
  }, [removable]);
  const clear = useCallback(() => setSelected(new Set()), []);

  async function confirmDelete() {
    if (!asking) return;
    setBusy(true);
    try {
      const res = await fetch("/api/analyses", { method: "DELETE", headers: { "content-type": "application/json" }, body: JSON.stringify({ ids: asking }) });
      const body = (await res.json().catch(() => ({}))) as { deleted?: number; skipped?: number; error?: string };
      if (!res.ok) throw new Error(body.error ?? t("history.deleteFailed"));
      if (body.deleted) toast.success(t("history.deleted", { n: body.deleted }));
      if (body.skipped) toast.message(t("history.skipped", { n: body.skipped }));
      setAsking(null);
      setSelected(new Set());
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t("history.deleteFailed"));
    } finally {
      setBusy(false);
    }
  }

  const value = useMemo<Selection>(
    () => ({ selected, removable, toggle, toggleAll, clear, askDelete: setAsking }),
    [selected, removable, toggle, toggleAll, clear],
  );

  return (
    <Ctx.Provider value={value}>
      {children}
      <Dialog open={asking !== null} onOpenChange={(open) => !open && !busy && setAsking(null)}>
        <DialogContent data-testid="delete-dialog">
          <DialogHeader>
            <DialogTitle>{t("history.confirmTitle", { n: asking?.length ?? 0 })}</DialogTitle>
            <DialogDescription>{t("history.confirmBody")}</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setAsking(null)} disabled={busy}>
              {t("history.cancel")}
            </Button>
            <Button type="button" variant="destructive" onClick={() => void confirmDelete()} disabled={busy} data-testid="confirm-delete">
              {t("history.delete")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Ctx.Provider>
  );
}

/** Above the table: appears once something is ticked. */
export function SelectionBar() {
  const t = useT();
  const { selected, clear, askDelete } = useSelection();
  if (selected.size === 0) return null;
  return (
    <div className="flex items-center gap-2" data-testid="selection-bar">
      <Button type="button" variant="destructive" size="sm" onClick={() => askDelete([...selected])} data-testid="delete-selected">
        <Trash2Icon /> {t("history.deleteSelected", { n: selected.size })}
      </Button>
      <Button type="button" variant="ghost" size="sm" onClick={clear}>
        {t("history.clearSelection")}
      </Button>
    </div>
  );
}

const BOX = "accent-primary size-4 cursor-pointer disabled:cursor-not-allowed disabled:opacity-40";

/** The tick in the table header: all the removable reports on this page. */
export function SelectAllBox() {
  const t = useT();
  const { selected, removable, toggleAll } = useSelection();
  const all = removable.length > 0 && removable.every((id) => selected.has(id));
  return (
    <input
      type="checkbox"
      className={BOX}
      aria-label={t("history.selectAll")}
      data-testid="select-all"
      checked={all}
      disabled={removable.length === 0}
      onChange={toggleAll}
    />
  );
}

export function RowBox({ id, label, disabled = false }: { id: string; label: string; disabled?: boolean }) {
  const t = useT();
  const { selected, toggle } = useSelection();
  return (
    <input
      type="checkbox"
      className={BOX}
      aria-label={`${t("history.select")}: ${label}`}
      data-testid="row-select"
      checked={selected.has(id)}
      disabled={disabled}
      title={disabled ? t("history.busy") : undefined}
      onChange={() => toggle(id)}
    />
  );
}

export function RowTrash({ id, label, disabled = false }: { id: string; label: string; disabled?: boolean }) {
  const t = useT();
  const { askDelete } = useSelection();
  return (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      className="text-muted-foreground hover:text-stop size-8"
      aria-label={`${t("history.deleteOne")}: ${label}`}
      data-testid="row-delete"
      disabled={disabled}
      title={disabled ? t("history.busy") : t("history.deleteOne")}
      onClick={() => askDelete([id])}
    >
      <Trash2Icon className="size-4" />
    </Button>
  );
}
