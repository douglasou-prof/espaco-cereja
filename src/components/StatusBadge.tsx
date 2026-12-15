import { STATUS_LABEL, STATUS_STYLE } from "@/lib/constants";
import { cn } from "@/lib/utils";

export function StatusBadge({ status, className }: { status: string; className?: string }) {
  return (
    <span className={cn("chip", STATUS_STYLE[status] ?? "bg-slate-100 text-slate-600", className)}>
      {STATUS_LABEL[status] ?? status}
    </span>
  );
}
