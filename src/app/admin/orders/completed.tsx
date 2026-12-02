import AdminOrdersScreen from '../orders';

// Web parity: views/admin/orders/CompletedOrdersPage.tsx — delivered orders.
const COMPLETED = ['delivered', 'completed'] as const;

export default function CompletedOrdersScreen() {
  return (
    <AdminOrdersScreen
      fixedStatuses={COMPLETED}
      title="Completed Orders"
      subtitle="Review successfully delivered orders"
    />
  );
}
