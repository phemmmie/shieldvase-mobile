import { Redirect } from 'expo-router';

// Web parity: /admin/logistics and /admin/logistics/companies render the
// same LogisticsCompaniesPage — canonical route is /admin/logistics.
export default function LogisticsCompaniesRedirect() {
  return <Redirect href="/admin/logistics" />;
}
