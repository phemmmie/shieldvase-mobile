import AdminOrdersScreen from '../orders';

// Web parity: views/admin/orders/CanceledOrdersPage.tsx — cancelled orders.
const CANCELED = ['cancelled', 'canceled', 'refunded'] as const;

export default function CanceledOrdersScreen() {
  return (
    <AdminOrdersScreen
      fixedStatuses={CANCELED}
      title="Canceled Orders"
      subtitle="View canceled and refunded orders"
    />
  );
}
