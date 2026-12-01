import { Redirect } from 'expo-router';

// Web parity: the canonical dashboard URL is /sme/dashboard.
export default function SmeIndex() {
  return <Redirect href="/sme/dashboard" />;
}
