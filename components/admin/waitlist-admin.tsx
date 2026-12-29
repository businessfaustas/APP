"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export interface WaitlistRow {
  id: string;
  email: string;
  locale: string;
  joined: string;
}

/** The admin's side of the waitlist: the on/off switch, the download, and the addresses. */
export function WaitlistAdmin({ on, total, rows }: { on: boolean; total: number; rows: WaitlistRow[] }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function send(method: "POST" | "DELETE", body: unknown, done: string) {
    setBusy(true);
    const res = await fetch("/api/admin/waitlist", { method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) }).catch(() => null);
    setBusy(false);
    if (!res?.ok) return void toast.error("That didn't work. Please try again.");
    toast.success(done);
    router.refresh();
  }

  return (
    <div className="space-y-5">
      <Card>
        <CardContent className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="font-medium" data-testid="waitlist-state">
              {on ? "The waitlist is ON" : "The waitlist is OFF"}
            </div>
            <p className="text-muted-foreground max-w-xl text-sm">
              {on
                ? "Visitors can leave their email. New accounts and purchases are paused. People who already have an account, and admins, can use everything as before."
                : "The site is open: anyone can create an account and buy credits."}
            </p>
          </div>
          <Button
            disabled={busy}
            variant={on ? "default" : "outline"}
            data-testid="waitlist-switch"
            onClick={() => {
              const next = !on;
              if (!next && !window.confirm("Open the site? Anyone will be able to create an account and buy credits.")) return;
              void send("POST", { on: next }, next ? "The waitlist is on." : "The site is open.");
            }}
          >
            {on ? "Open the site" : "Turn the waitlist on"}
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="font-medium">
              {total} {total === 1 ? "address" : "addresses"}
              {total > rows.length && <span className="text-muted-foreground font-normal"> · newest {rows.length} shown, the download has all</span>}
            </div>
            {total > 0 && (
              <Button asChild variant="outline" size="sm">
                <a href="/api/admin/waitlist" download>
                  Download CSV
                </a>
              </Button>
            )}
          </div>
          {total === 0 ? (
            <p className="text-muted-foreground text-sm">Nobody has joined yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Email</TableHead>
                    <TableHead>Language</TableHead>
                    <TableHead>Joined</TableHead>
                    <TableHead className="sr-only">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map((r) => (
                    <TableRow key={r.id}>
                      <TableCell>{r.email}</TableCell>
                      <TableCell>{r.locale.toUpperCase()}</TableCell>
                      <TableCell>{r.joined}</TableCell>
                      <TableCell className="text-right">
                        <Button
                          variant="ghost"
                          size="sm"
                          disabled={busy}
                          aria-label={`Remove ${r.email}`}
                          onClick={() => window.confirm(`Remove ${r.email} from the list?`) && void send("DELETE", { id: r.id }, "Removed.")}
                        >
                          Remove
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
