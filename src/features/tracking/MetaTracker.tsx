import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { onConsentChange } from '@/lib/consent';
import { syncPermission, trackPageEntry } from './tracker';
import { loadUtmify } from './utmify';

/** Mounted once inside the router: reports each real page entry, including in-app route changes. */
export function MetaTracker() {
  const { key, pathname } = useLocation();
  useEffect(() => {
    trackPageEntry(`${key}:${pathname}`, pathname);
    void loadUtmify(pathname);
  }, [key, pathname]);
  useEffect(() => onConsentChange(() => void syncPermission()), []);
  return null;
}
