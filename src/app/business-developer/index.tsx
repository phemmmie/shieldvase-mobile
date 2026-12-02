import { Redirect } from 'expo-router';

// Web parity: /business-developer/dashboard is the canonical route.
export default function BizDevIndex() {
  return <Redirect href="/business-developer/dashboard" />;
}
