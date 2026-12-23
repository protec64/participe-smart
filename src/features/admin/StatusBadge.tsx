import { cn } from '@/lib/utils';
import { statusLabels } from '@/features/checkout/types';

// Orange: awaiting payment · blue: proof in review · green: payment confirmed · red: proof refused.
const TONE: Record<string, string> = {
  awaiting_payment: 'border-status-pending text-status-pending',
  proof_review: 'border-status-review text-status-review',
  paid: 'border-primary text-primary',
  proof_rejected: 'border-destructive text-destructive',
};

export function StatusBadge({ status, className }: { status: string; className?: string }) {
  return (
    <span className={cn('inline-flex items-center gap-1.5 text-xs font-semibold border rounded-full px-3 py-1 bg-card', TONE[status] ?? 'border-border text-muted-foreground', className)}>
      <span className="w-2 h-2 rounded-full bg-current" aria-hidden="true" />
      {statusLabels[status] ?? status}
    </span>
  );
}
