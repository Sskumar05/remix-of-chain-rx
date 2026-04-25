import { formatDate } from "@/lib/format";
import { CheckCircle2, Truck, PackageCheck, FileCheck2, AlertCircle, Pill, Clock } from "lucide-react";

const iconFor = (event = "") => {
  const e = event.toLowerCase();
  if (e.includes("created")) return Clock;
  if (e.includes("approved")) return CheckCircle2;
  if (e.includes("shipped")) return Truck;
  if (e.includes("received")) return PackageCheck;
  if (e.includes("sold")) return Pill;
  if (e.includes("rejected")) return AlertCircle;
  return FileCheck2;
};

export default function Timeline({ events = [] }) {
  if (!events.length) return <div className="text-sm text-muted-foreground py-6 text-center">No timeline events yet.</div>;
  return (
    <ol className="relative border-l-2 border-border ml-3 space-y-5 py-2">
      {events.map((ev, i) => {
        const Icon = iconFor(ev.event);
        return (
          <li key={i} className="ml-6 relative">
            <span className="absolute -left-[34px] flex items-center justify-center w-8 h-8 rounded-full bg-card border-2 border-primary/40">
              <Icon className="w-4 h-4 text-primary" />
            </span>
            <div className="glass-card p-3">
              <div className="flex items-start justify-between gap-2 flex-wrap">
                <div className="font-medium text-sm">{ev.event}</div>
                <div className="text-[11px] text-muted-foreground">{formatDate(ev.timestamp)}</div>
              </div>
              {ev.by && <div className="text-xs text-muted-foreground mt-0.5">by {ev.by}</div>}
              {ev.batchAllocation?.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1">
                  {ev.batchAllocation.map((b, j) => (
                    <span key={j} className="text-[10px] font-mono bg-primary/10 text-primary px-1.5 py-0.5 rounded">
                      {b.batchId} · {b.qty}u
                    </span>
                  ))}
                </div>
              )}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
