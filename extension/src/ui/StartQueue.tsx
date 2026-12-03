import { useEffect, useState } from 'react';
import { browser } from 'wxt/browser';
import { readyJobs, startQueue } from '../lib/autofill/queue';
import type { ApplicationRecord, JobRecord } from '../lib/types';
import { Button, useToast } from './components';
import { useAction } from './hooks';
import { Icon } from './icons';

/**
 * "Start queue (N)": opens each job marked Ready to apply, one after another,
 * and fills it. Nothing is submitted by the queue; the applicant reviews and
 * submits (or skips) each one in the side panel. In the side panel it uses
 * the current tab; on the dashboard it opens a new tab and the side panel.
 */
export function StartQueueButton({ apps, jobs, tabId }: { apps: ApplicationRecord[]; jobs: JobRecord[]; tabId?: number | null }) {
  const ready = readyJobs(apps, jobs);
  const toast = useToast();
  const [windowId, setWindowId] = useState<number | null>(null);
  useEffect(() => {
    if (tabId === undefined) void browser.windows.getCurrent().then((w) => setWindowId(w.id ?? null));
  }, [tabId]);
  const start = useAction(async (panelOpening?: Promise<unknown>) => {
    let id = tabId ?? null;
    if (tabId === undefined) {
      await panelOpening;
      id = (await browser.tabs.create({ active: true })).id ?? null;
    }
    if (id == null) throw new Error('No tab to open the jobs in.');
    await startQueue(id, ready);
    toast(`Queue started: ${ready.length} job${ready.length === 1 ? '' : 's'}`, 'good');
  });
  if (!ready.length) return null;
  return (
    <Button
      size="sm"
      variant="primary"
      icon={<Icon.Form size={14} />}
      busy={start.busy}
      title="Opens each job marked Ready to apply and fills it. You review and submit each one."
      onClick={() => {
        // sidePanel.open must be called synchronously inside the click.
        const opening = tabId === undefined && windowId != null ? browser.sidePanel.open({ windowId }).catch(() => undefined) : undefined;
        void start.run(opening);
      }}
    >
      Start queue ({ready.length})
    </Button>
  );
}
