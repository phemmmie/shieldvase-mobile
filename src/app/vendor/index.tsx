import { Redirect } from 'expo-router';

// Web parity: /vendor/dashboard is the canonical vendor dashboard route;
// /vendor redirects there (same pattern as /sme).
export default function VendorIndex() {
  return <Redirect href="/vendor/dashboard" />;
}
