import { createContext, useContext, useEffect, useState } from 'react';
import { browser } from 'wxt/browser';
import { ALL_SUPPORTED_ORIGINS, SUPPORTED_SITES } from '../lib/extraction/sites';
import type { ViewId } from '../lib/messages';
import { Button } from './components';

/**
 * chrome.permissions.request must run inside the click's user gesture, so it
 * is the first awaited call in the handler.
 */
export function PermissionButton({
  origins = [],
  permissions = [],
  label,
  onGranted,
  variant = 'primary',
}: {
  origins?: string[];
  permissions?: string[];
  label: string;
  onGranted?: () => void;
  variant?: 'primary' | 'secondary';
}) {
  const [denied, setDenied] = useState(false);
  return (
    <span className="inline-flex items-center gap-2">
      <Button
        size="sm"
        variant={variant}
        onClick={async () => {
          const ok = await browser.permissions.request({ origins, permissions: permissions as never[] });
          setDenied(!ok);
          if (ok) onGranted?.();
        }}
      >
        {label}
      </Button>
      {denied && <span className="text-[12px] text-bad">Permission was not granted.</span>}
    </span>
  );
}

export function useHasPermission(req: { origins?: string[]; permissions?: string[] }): boolean | undefined {
  const [has, setHas] = useState<boolean>();
  const key = JSON.stringify(req);
  useEffect(() => {
    let alive = true;
    const check = () =>
      browser.permissions
        .contains({ origins: req.origins ?? [], permissions: (req.permissions ?? []) as never[] })
        .then((v) => alive && setHas(v))
        .catch(() => alive && setHas(false));
    void check();
    browser.permissions.onAdded.addListener(check);
    browser.permissions.onRemoved.addListener(check);
    return () => {
      alive = false;
      browser.permissions.onAdded.removeListener(check);
      browser.permissions.onRemoved.removeListener(check);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return has;
}

/**
 * One click grants every supported application site, so the on-page Autofill
 * button appears there without opening the toolbar popup first. Chrome shows a
 * single prompt listing the sites. Renders nothing once all are granted.
 */
export function EnableAllSites({ compact = false }: { compact?: boolean }) {
  const has = useHasPermission({ origins: ALL_SUPPORTED_ORIGINS });
  if (has !== false) return null;
  const names = SUPPORTED_SITES.map((s) => s.label).join(', ');
  return (
    <div className="flex flex-col items-start gap-2 rounded-lg border border-accent/40 bg-accent-soft p-3.5">
      <p className="text-[14px] font-semibold">Autofill on job sites with one click</p>
      <p className="text-[12.5px]">
        {compact
          ? 'Lets Formfolio read job pages and application forms on supported job sites and show an Autofill button there. Nothing is filled until you press it (or turn on auto-start).'
          : `Lets Formfolio see job pages and application forms on ${names}. An Autofill button appears on their forms; nothing is filled until you press it (or turn on auto-start).`}
      </p>
      <PermissionButton origins={ALL_SUPPORTED_ORIGINS} label="Enable all supported sites" />
    </div>
  );
}

/* ----------------------------------------------------------------------------
 * In-app navigation
 * ------------------------------------------------------------------------- */

export interface Nav {
  view: ViewId;
  jobId: string | null;
  go(view: ViewId, jobId?: string | null): void;
  layout: 'panel' | 'full';
}

export const NavCtx = createContext<Nav>({ view: 'current', jobId: null, go: () => undefined, layout: 'panel' });
export const useNav = () => useContext(NavCtx);
