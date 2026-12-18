import type { ResearchStatus } from '@shared/model';

/** Calm, non-alarming chip copy. `null` means show no chip. */
export function statusChip(status: ResearchStatus): { label: string; tone: 'quiet' | 'active' | 'ready' } | null {
  switch (status) {
    case 'queued':
      return { label: 'Queued', tone: 'quiet' };
    case 'running':
      return { label: 'Researching', tone: 'active' };
    case 'done':
      return { label: 'Ready', tone: 'ready' };
    case 'read':
      return { label: 'Read', tone: 'quiet' };
    case 'failed':
      // Credit, not shame: no red, no "error". The server can retry.
      return { label: 'Will retry', tone: 'quiet' };
    case 'none':
    default:
      return null;
  }
}
