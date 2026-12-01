import React, { useMemo, useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { supabase } from '@/api/supabase';
import { useAuth } from '@/features/auth/AuthContext';
import { useSMEOrders, useSMEProfile, useSMEStatistics } from '@/features/sme/queries';
import type { SMEOrder } from '@/features/sme/api';
import { EmptyState, LoadingState } from '@/components/States';
import { Button } from '@/components/Button';
import { copyText } from '@/utils/clipboard';
import { useToast } from '@/components/Toast';
import { formatNaira } from '@/utils/money';
import { colors, radius, shadows, spacing, typography } from '@/theme';

// Web parity: views/sme/Dashboard.tsx + components/sme/dashboard/*.
// Ports: DashboardHeader (title + time-of-day greeting + Getting Started
// button), StatsCard grid (4 cards), TutorialCard + ReferralCard row,
// OrdersSection (Active/Past tabs + Browse Products), MobileOrderCard,
// the order-details bottom sheet, and the Getting-Started tutorial modal
// (3 tabs: How to Buy / Request Quotes / Access Credit). TrackShipmentModal
// is replaced by the order-detail route which carries the same tracking
// info; useSmeRealtimeSync is covered by the queries' refetch intervals.

/* ------------------------------------------------------------------ */
/* Small helpers                                                       */
/* ------------------------------------------------------------------ */

const fmtDate = (iso: string | null | undefined) =>
  iso ? iso.slice(0, 10) : undefined;
const fmtTime = (iso: string | null | undefined) => (iso ? iso.slice(11, 16) : '');

// Web parity: DashboardGreeting.tsx — time-of-day message + icon.
const getTimeOfDay = () => {
  const h = new Date().getHours();
  if (h >= 5 && h < 12) return 'morning';
  if (h >= 12 && h < 17) return 'afternoon';
  if (h >= 17 && h < 21) return 'evening';
  return 'night';
};
const GREETING: Record<string, { msg: string; icon: keyof typeof Ionicons.glyphMap; color: string }> = {
  morning: { msg: 'Good morning', icon: 'sunny-outline', color: '#F59E0B' },
  afternoon: { msg: 'Good afternoon', icon: 'sunny', color: '#EAB308' },
  evening: { msg: 'Good evening', icon: 'partly-sunny', color: '#F97316' },
  night: { msg: 'Good night', icon: 'moon', color: '#818CF8' },
};

function Greeting({ userName }: { userName: string }) {
  const g = GREETING[getTimeOfDay()];
  return (
    <View style={styles.greetingRow}>
      <Ionicons name={g.icon} size={15} color={g.color} />
      <Text style={styles.greetingText}>
        {g.msg}, {userName}!
      </Text>
    </View>
  );
}

/* ------------------------------------------------------------------ */
/* Badge — maps the web's bg-*-100/text-*-800 pill pairs               */
/* ------------------------------------------------------------------ */

const BADGE_STYLES: Record<string, { bg: string; fg: string }> = {
  amber: { bg: '#FEF3C7', fg: '#92400E' },
  blue: { bg: '#DBEAFE', fg: '#1E40AF' },
  emerald: { bg: '#D1FAE5', fg: '#065F46' },
  orange: { bg: '#FFEDD5', fg: '#9A3412' },
  green: { bg: '#DCFCE7', fg: '#166534' },
  red: { bg: '#FEE2E2', fg: '#991B1B' },
  purple: { bg: '#F3E8FF', fg: '#6B21A8' },
  muted: { bg: '#F1F3F5', fg: '#6B7280' },
};

const statusTone = (status: string): string => {
  switch (status.toLowerCase()) {
    case 'processing':
    case 'packed':
    case 'confirmed':
      return 'amber';
    case 'shipped':
      return 'blue';
    case 'in transit':
    case 'in_transit':
      return 'emerald';
    case 'pending':
      return 'orange';
    case 'delivered':
    case 'completed':
      return 'green';
    case 'cancelled':
    case 'canceled':
    case 'failed':
      return 'red';
    default:
      return 'muted';
  }
};
const paymentTone = (status: string): string => {
  switch (status.toLowerCase()) {
    case 'paid':
      return 'green';
    case 'pending':
      return 'orange';
    case 'failed':
      return 'red';
    case 'refunded':
      return 'purple';
    default:
      return 'muted';
  }
};

function Badge({ text, tone }: { text: string; tone: string }) {
  const t = BADGE_STYLES[tone] ?? BADGE_STYLES.muted;
  return (
    <View style={[styles.badge, { backgroundColor: t.bg }]}>
      <Text style={[styles.badgeText, { color: t.fg }]}>{text}</Text>
    </View>
  );
}

/* ------------------------------------------------------------------ */
/* StatsCard — web parity: dashboard/StatsCard.tsx                     */
/* ------------------------------------------------------------------ */

function StatsCard({
  title,
  value,
  subValue,
  icon,
  change,
  description,
}: {
  title: string;
  value: string;
  subValue?: string;
  icon: keyof typeof Ionicons.glyphMap;
  change?: string;
  description: string;
}) {
  return (
    <View style={styles.statCard}>
      <View style={styles.statRow}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={styles.statTitle} numberOfLines={1}>{title}</Text>
          <Text style={styles.statValue} numberOfLines={1}>{value}</Text>
          {!!subValue && <Text style={styles.statSub} numberOfLines={1}>{subValue}</Text>}
        </View>
        <View style={styles.statIconWrap}>
          <Ionicons name={icon} size={16} color="#2563EB" />
        </View>
      </View>
      {!!change && (
        <View style={styles.statChangeRow}>
          <Ionicons name="arrow-forward" size={12} color={colors.textMuted} />
          <Text style={styles.statChange} numberOfLines={1}>{change}</Text>
        </View>
      )}
      <Text style={styles.statDesc} numberOfLines={1}>{description}</Text>
    </View>
  );
}

/* ------------------------------------------------------------------ */
/* Tutorial modal — web parity: tutorial/TutorialModal.tsx             */
/* ------------------------------------------------------------------ */

const TUTORIAL_TABS = [
  { key: 'buy', label: 'How to Buy', icon: 'cart-outline' as const },
  { key: 'quote', label: 'Request Quotes', icon: 'document-text-outline' as const },
  { key: 'credit', label: 'Access Credit', icon: 'card-outline' as const },
] as const;

const TUTORIAL: Record<string, { heading: string; steps: { title: string; description: string }[]; tipsTitle: string; tips: string[] }> = {
  buy: {
    heading: 'Making Your First Purchase',
    steps: [
      { title: 'Browse Categories', description: 'Start by exploring our product categories through the main navigation or search bar.' },
      { title: 'Select Products', description: 'Choose the items you need and add them to your cart.' },
      { title: 'Review & Checkout', description: 'Check your cart details, quantities, and proceed to checkout.' },
      { title: 'Track Your Order', description: 'After purchase, monitor delivery progress in the Shipments section.' },
    ],
    tipsTitle: 'Pro Tips',
    tips: [
      'Save frequently ordered items to your Favorites for quicker access',
      'Set up payment methods in advance to streamline checkout',
      'For bulk orders, consider requesting a quote instead',
    ],
  },
  quote: {
    heading: 'Requesting Quotes from Suppliers',
    steps: [
      { title: 'Navigate to RFQ Section', description: 'Access the RFQ page from your sidebar menu.' },
      { title: 'Create New RFQ', description: "Click on 'New RFQ' and fill in product details, quantities, and delivery requirements." },
      { title: 'Review Quotations', description: 'Once vendors respond, review their quotes in the Quotations section.' },
      { title: 'Accept or Reject', description: 'Choose the best quote and proceed with ordering, or contact an admin for special assistance.' },
    ],
    tipsTitle: 'Important Notes',
    tips: [
      'Be specific in your RFQ to get accurate quotes',
      'You cannot directly contact vendors - all communication goes through our admins',
      'Quotes are valid for the time period specified by the vendor',
    ],
  },
  credit: {
    heading: 'Accessing Credit Facilities',
    steps: [
      { title: 'Check Eligibility', description: 'Navigate to the Credit Facility section from your sidebar to see if your business qualifies.' },
      { title: 'Apply for Credit', description: 'Complete the application form with your business details and requested credit amount.' },
      { title: 'Documentation', description: 'Upload necessary financial statements and business documentation as requested.' },
      { title: 'Use Your Credit', description: "Once approved, select 'Pay with Credit' during checkout for eligible orders." },
    ],
    tipsTitle: 'Benefits',
    tips: [
      'Flexible payment terms from 30-90 days',
      'Build your business credit history with successful repayments',
      'Access higher credit limits as your purchasing history grows',
    ],
  },
};

function TutorialSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const [tab, setTab] = useState<'buy' | 'quote' | 'credit'>('buy');
  const t = TUTORIAL[tab];
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.sheetBackdrop} onPress={onClose}>
        <Pressable style={styles.sheet} onPress={(e) => e.stopPropagation()}>
          <View style={styles.sheetHandle} />
          <Text style={styles.sheetTitle}>Getting Started with ShieldVase</Text>
          <Text style={styles.sheetSub}>
            Learn how to make the most of your procurement experience on our platform
          </Text>
          <View style={styles.tutTabs}>
            {TUTORIAL_TABS.map((tb) => (
              <Pressable
                key={tb.key}
                onPress={() => setTab(tb.key)}
                style={[styles.tutTab, tab === tb.key && styles.tutTabActive]}
              >
                <Ionicons name={tb.icon} size={14} color={tab === tb.key ? colors.textOnPrimary : colors.textMuted} />
                <Text style={[styles.tutTabText, tab === tb.key && { color: colors.textOnPrimary }]}>
                  {tb.label}
                </Text>
              </Pressable>
            ))}
          </View>
          <ScrollView style={{ maxHeight: 380 }} showsVerticalScrollIndicator={false}>
            <Text style={styles.tutHeading}>{t.heading}</Text>
            <View style={styles.tutSteps}>
              {t.steps.map((s, i) => (
                <View key={s.title} style={styles.tutStep}>
                  <View style={styles.tutStepNum}>
                    <Text style={styles.tutStepNumText}>{i + 1}</Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.tutStepTitle}>{s.title}</Text>
                    <Text style={styles.tutStepDesc}>{s.description}</Text>
                  </View>
                </View>
              ))}
            </View>
            <View style={styles.tutTips}>
              <Text style={styles.tutTipsTitle}>{t.tipsTitle}</Text>
              {t.tips.map((tip) => (
                <View key={tip} style={styles.tutTipRow}>
                  <Text style={styles.tutTipDot}>•</Text>
                  <Text style={styles.tutTipText}>{tip}</Text>
                </View>
              ))}
            </View>
          </ScrollView>
          <Button title="Done" onPress={onClose} />
        </Pressable>
      </Pressable>
    </Modal>
  );
}

/* ------------------------------------------------------------------ */
/* TutorialCard + ReferralCard — web parity                            */
/* ------------------------------------------------------------------ */

function TutorialCard({ onOpen, onSupport }: { onOpen: () => void; onSupport: () => void }) {
  return (
    <View style={styles.tutorialCard}>
      <View style={styles.tutorialRow}>
        <View style={styles.tutorialIconWrap}>
          <Ionicons name="help-circle" size={20} color="#1D4ED8" />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={styles.tutorialTitle}>Need help with ShieldVase?</Text>
          <Text style={styles.tutorialBody}>
            Learn how to make purchases, request quotes, and access credit facilities.
          </Text>
          <View style={styles.tutorialBtns}>
            <Pressable style={styles.tutorialBtnOutline} onPress={onOpen}>
              <Text style={styles.tutorialBtnOutlineText}>View Tutorial</Text>
            </Pressable>
            <Pressable onPress={onSupport} style={{ paddingVertical: 8, paddingHorizontal: 4 }}>
              <Text style={styles.tutorialBtnGhostText}>Contact Support</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </View>
  );
}

const KIND_LABEL: Record<string, string> = {
  transaction_credit: 'Transaction credit',
  delivery_credit: 'Delivery credit',
  discount_credit: 'Discount credit',
};

function ReferralCard({ userId }: { userId: string }) {
  const { show } = useToast();
  const siteUrl = process.env.EXPO_PUBLIC_SITE_URL ?? 'https://shieldvase.io';

  const { data: myCode } = useQuery({
    queryKey: ['my-referral-code', userId],
    enabled: !!userId,
    queryFn: async () => {
      const { data } = await (supabase.from as any)('referral_codes')
        .select('code, role')
        .eq('user_id', userId)
        .maybeSingle();
      return data as { code: string; role: string } | null;
    },
  });

  const { data: rewards = [] } = useQuery({
    queryKey: ['my-referral-rewards', userId],
    enabled: !!userId,
    queryFn: async () => {
      const { data } = await (supabase.from as any)('referral_rewards')
        .select('id, order_amount, reward_amount, reward_kind, source, status, created_at')
        .eq('referrer_user_id', userId)
        .order('created_at', { ascending: false })
        .limit(20);
      return (data ?? []) as any[];
    },
  });

  const { data: visitCount = 0 } = useQuery({
    queryKey: ['my-referral-visits', myCode?.code],
    enabled: !!myCode?.code,
    queryFn: async () => {
      const { count } = await (supabase.from as any)('referral_clicks')
        .select('id', { count: 'exact', head: true })
        .eq('code', myCode!.code);
      return count ?? 0;
    },
  });

  if (!myCode?.code) return null;

  const link = `${siteUrl}/?ref=${myCode.code}`;
  const totals = rewards.reduce((acc: Record<string, number>, r: any) => {
    if (r.status !== 'cancelled') acc[r.status] = (acc[r.status] || 0) + Number(r.reward_amount);
    return acc;
  }, {});

  const copy = async () => {
    const ok = await copyText(link);
    show(ok ? 'success' : 'error', ok ? 'Referral link copied' : 'Could not copy the link');
  };
  const share = async () => {
    try {
      await Share.share({ message: `Shop on ShieldVase: ${link}` });
    } catch {
      /* dismissed */
    }
  };

  return (
    <View style={styles.card}>
      <View style={styles.referralHead}>
        <Ionicons name="gift-outline" size={16} color={colors.text} />
        <Text style={styles.cardTitle}>Refer &amp; Earn</Text>
      </View>
      <Text style={styles.cardMuted}>
        Invite contractors, engineers and friends — you earn credits when they complete a qualifying order.
      </Text>
      <View style={styles.referralLinkRow}>
        <Text style={styles.referralLink} numberOfLines={1}>{link}</Text>
        <Pressable onPress={copy} hitSlop={8} style={styles.referralIconBtn}>
          <Ionicons name="copy-outline" size={16} color={colors.text} />
        </Pressable>
        <Pressable onPress={share} style={styles.referralShareBtn}>
          <Ionicons name="share-social-outline" size={14} color={colors.textOnPrimary} />
          <Text style={styles.referralShareText}>Share</Text>
        </Pressable>
      </View>
      <Text style={styles.cardMuted}>
        Code: <Text style={styles.bold}>{myCode.code}</Text> · Visits:{' '}
        <Text style={styles.bold}>{visitCount}</Text> · Referred orders:{' '}
        <Text style={styles.bold}>{rewards.length}</Text>
      </Text>
      <Text style={styles.cardText}>
        Earned: <Text style={styles.bold}>{formatNaira(totals.earned || 0)}</Text> · Pending:{' '}
        <Text style={styles.bold}>{formatNaira(totals.pending || 0)}</Text> · Paid:{' '}
        <Text style={styles.bold}>{formatNaira(totals.paid || 0)}</Text>
      </Text>
      {rewards.slice(0, 8).map((r: any) => (
        <View key={r.id} style={styles.referralRewardRow}>
          <Text style={styles.cardMuted} numberOfLines={1}>
            {KIND_LABEL[r.reward_kind] || r.reward_kind} · order {formatNaira(Number(r.order_amount))}
          </Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
            <Text style={styles.cardText}>{formatNaira(Number(r.reward_amount))}</Text>
            <Badge text={r.status} tone={paymentTone(r.status)} />
          </View>
        </View>
      ))}
    </View>
  );
}

/* ------------------------------------------------------------------ */
/* Orders — web parity: OrdersSection + MobileOrderCard + details sheet*/
/* ------------------------------------------------------------------ */

const ACTIVE_STATUSES = new Set(['pending', 'confirmed', 'processing', 'shipped', 'in_transit', 'packed']);
const PAST_STATUSES = new Set(['delivered', 'cancelled', 'refunded']);
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

function OrderCard({
  order,
  type,
  onViewDetails,
  onTrack,
}: {
  order: SMEOrder;
  type: 'active' | 'past';
  onViewDetails: () => void;
  onTrack?: () => void;
}) {
  const status = cap(order.status.replace(/_/g, ' '));
  const payment = cap(order.payment_status || 'pending');
  return (
    <View style={styles.orderCard}>
      <View style={styles.orderTopRow}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={styles.fieldLabel}>Order Number</Text>
          <Text style={styles.orderNumber} numberOfLines={1}>{order.order_number}</Text>
        </View>
        {type === 'active' && <Badge text={status} tone={statusTone(order.status)} />}
      </View>

      <View style={styles.orderGrid}>
        <View style={styles.orderCell}>
          <Text style={styles.fieldLabel}>Product</Text>
          <Text style={styles.orderValue} numberOfLines={1}>{order.product_name}</Text>
        </View>
        <View style={styles.orderCell}>
          <Text style={styles.fieldLabel}>Vendor</Text>
          <Text style={styles.orderValue} numberOfLines={1}>{order.vendor_name || 'N/A'}</Text>
        </View>
        <View style={styles.orderCell}>
          <Text style={styles.fieldLabel}>Order Date</Text>
          <Text style={styles.orderValue}>{fmtDate(order.created_at)} {fmtTime(order.created_at)}</Text>
        </View>
        <View style={styles.orderCell}>
          <Text style={styles.fieldLabel}>{type === 'active' ? 'Expected Delivery' : 'Delivery Date'}</Text>
          <Text style={styles.orderValue}>
            {type === 'active'
              ? fmtDate(order.estimated_delivery_date) || 'TBD'
              : fmtDate(order.completed_at) || 'N/A'}
          </Text>
        </View>
      </View>

      {type === 'past' && (
        <View>
          <Text style={styles.fieldLabel}>Total Cost</Text>
          <Text style={styles.orderTotal}>{formatNaira(order.total_amount)}</Text>
        </View>
      )}

      <View>
        <Text style={styles.fieldLabel}>Payment Status</Text>
        <Badge text={payment} tone={paymentTone(order.payment_status)} />
      </View>

      <View style={styles.orderActions}>
        <Pressable style={styles.orderBtnOutline} onPress={onViewDetails}>
          <Text style={styles.orderBtnOutlineText}>View Details</Text>
        </Pressable>
        {type === 'active' && onTrack && (
          <Pressable style={styles.orderBtnPrimary} onPress={onTrack}>
            <Text style={styles.orderBtnPrimaryText}>Track</Text>
          </Pressable>
        )}
      </View>
    </View>
  );
}

// Order details bottom sheet — web parity: OrdersTable's mobile modal.
function OrderDetailsSheet({
  order,
  type,
  onClose,
  onTrack,
}: {
  order: SMEOrder | null;
  type: 'active' | 'past';
  onClose: () => void;
  onTrack?: (order: SMEOrder) => void;
}) {
  if (!order) return null;
  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.sheetBackdrop} onPress={onClose}>
        <Pressable style={styles.sheet} onPress={(e) => e.stopPropagation()}>
          <View style={styles.sheetHandle} />
          <View style={styles.sheetHeadRow}>
            <View>
              <Text style={styles.sheetTitle}>Order Details</Text>
              <Text style={styles.sheetSub}>Order Number: {order.order_number}</Text>
            </View>
            <Pressable onPress={onClose} hitSlop={10}>
              <Text style={styles.sheetClose}>×</Text>
            </Pressable>
          </View>
          <ScrollView style={{ maxHeight: 400 }} showsVerticalScrollIndicator={false}>
            <View style={styles.orderGrid}>
              <View style={styles.orderCell}>
                <Text style={styles.fieldLabel}>Vendor ID</Text>
                <Text style={styles.orderValue}>{order.items[0]?.vendor_text_id || 'N/A'}</Text>
              </View>
              <View style={styles.orderCell}>
                <Text style={styles.fieldLabel}>Order Date</Text>
                <Text style={styles.orderValue}>{fmtDate(order.created_at)}</Text>
              </View>
              <View style={styles.orderCell}>
                <Text style={styles.fieldLabel}>Product</Text>
                <Text style={styles.orderValue}>{order.product_name}</Text>
              </View>
              <View style={styles.orderCell}>
                <Text style={styles.fieldLabel}>Status</Text>
                <Badge text={cap(order.status.replace(/_/g, ' '))} tone={statusTone(order.status)} />
              </View>
              <View style={styles.orderCell}>
                <Text style={styles.fieldLabel}>Payment</Text>
                <Badge text={cap(order.payment_status || 'pending')} tone={paymentTone(order.payment_status)} />
              </View>
            </View>

            {order.items.length > 0 && (
              <View style={{ marginTop: spacing.md }}>
                <Text style={styles.itemsTitle}>Order Items</Text>
                <View style={styles.itemsBox}>
                  {order.items.map((item, i) => (
                    <View key={item.id} style={[styles.itemRow, i > 0 && styles.itemRowBorder]}>
                      <Text style={styles.orderValue} numberOfLines={1}>{item.product_name}</Text>
                      <View style={styles.itemMeta}>
                        <Text style={styles.cardMuted}>Qty: {item.quantity}</Text>
                        <Text style={styles.cardMuted}>{formatNaira(item.total_price ?? item.unit_price * item.quantity)}</Text>
                      </View>
                    </View>
                  ))}
                </View>
              </View>
            )}

            <View style={styles.sheetActions}>
              <View style={{ flex: 1 }}>
                <Button title="Close" variant="outline" onPress={onClose} />
              </View>
              {type === 'active' && onTrack && (
                <View style={{ flex: 1 }}>
                  <Button title="Track Shipment" onPress={() => { onTrack(order); onClose(); }} />
                </View>
              )}
            </View>
          </ScrollView>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

/* ------------------------------------------------------------------ */
/* Screen — web parity: views/sme/Dashboard.tsx                        */
/* ------------------------------------------------------------------ */

export function SmeDashboardScreen() {
  const router = useRouter();
  const { width } = useWindowDimensions();
  const { user, userType, loading } = useAuth();
  const ordersQuery = useSMEOrders(user?.id);
  const statsQuery = useSMEStatistics(user?.id);
  const profileQuery = useSMEProfile(user?.id);

  const [selectedOrder, setSelectedOrder] = useState<{ order: SMEOrder; type: 'active' | 'past' } | null>(null);
  const [tutorialOpen, setTutorialOpen] = useState(false);
  const [ordersTab, setOrdersTab] = useState<'active' | 'past'>('active');

  const wide = width >= 900;

  const { activeOrders, pastOrders } = useMemo(() => {
    const orders = ordersQuery.data ?? [];
    return {
      activeOrders: orders.filter((o) => ACTIVE_STATUSES.has(o.status.toLowerCase())).slice(0, 5),
      pastOrders: orders.filter((o) => PAST_STATUSES.has(o.status.toLowerCase())).slice(0, 5),
    };
  }, [ordersQuery.data]);

  if (loading || ordersQuery.isLoading || statsQuery.isLoading) {
    return <LoadingState label="Loading dashboard…" />;
  }
  if (!user) {
    return <EmptyState title="Sign in required" hint="Sign in to view your SME dashboard." />;
  }
  if (userType !== 'sme') {
    return <EmptyState title="SME accounts only" hint="This dashboard is available to SME buyers." />;
  }

  const stats = statsQuery.data;
  const profile = profileQuery.data;
  // Web parity: contact_person → business_name → "Your Business".
  const userName = profile?.contact_person || profile?.business_name || 'Your Business';

  const goTrack = (order: SMEOrder) => router.push(`/order/${order.id}` as any);
  const shownOrders = ordersTab === 'active' ? activeOrders : pastOrders;

  const dashboardStats = [
    {
      title: 'Confirmed Spend',
      value: formatNaira(stats?.total_confirmed_spend ?? 0),
      icon: 'bar-chart-outline' as const,
      change: stats?.total_pending_value ? `${formatNaira(stats.total_pending_value)} pending` : undefined,
      description: 'paid orders + deals',
    },
    {
      title: 'Paid Orders',
      value: String(stats?.total_orders ?? 0),
      icon: 'cart-outline' as const,
      change: `${stats?.all_orders ?? 0} total`,
      description: `${stats?.pending_payment_orders ?? 0} awaiting payment`,
    },
    {
      title: 'Credit Utilization',
      value: `${Math.round(stats?.credit_utilization ?? 0)}%`,
      subValue: `${formatNaira(stats?.credit_available ?? 0)} available`,
      icon: 'card-outline' as const,
      description: 'credit limit remaining',
    },
    {
      title: 'Pending Shipments',
      value: String(stats?.pending_shipments ?? 0),
      icon: 'cube-outline' as const,
      change: `${stats?.active_orders ?? 0} active`,
      description: 'in transit',
    },
  ];

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      {/* DashboardHeader — title + greeting + Getting Started */}
      <View style={[styles.headerRow, !wide && { flexDirection: 'column', alignItems: 'flex-start' }]}>
        <View style={{ minWidth: 0 }}>
          <Text style={styles.pageTitle}>SME Dashboard</Text>
          <Greeting userName={userName} />
        </View>
        {wide && (
          <Pressable style={styles.gettingStarted} onPress={() => setTutorialOpen(true)}>
            <Ionicons name="book-outline" size={15} color={colors.text} />
            <Text style={styles.gettingStartedText}>Getting Started</Text>
          </Pressable>
        )}
      </View>

      {/* Stats grid — 2 cols on phones, 4 on wide */}
      <View style={styles.statGrid}>
        {dashboardStats.map((s) => (
          <StatsCard key={s.title} {...s} />
        ))}
      </View>

      {/* TutorialCard + ReferralCard */}
      <View style={[styles.cardsRow, wide && { flexDirection: 'row' }]}>
        <View style={{ flex: wide ? 1 : undefined }}>
          <TutorialCard
            onOpen={() => setTutorialOpen(true)}
            onSupport={() => router.push('/sme/support' as any)}
          />
        </View>
        <View style={{ flex: wide ? 2 : undefined }}>
          <ReferralCard userId={user.id} />
        </View>
      </View>

      {/* OrdersSection — Active/Past tabs + Browse Products */}
      <View style={styles.ordersSection}>
        <View style={[styles.ordersHeadRow, !wide && { flexDirection: 'column', alignItems: 'stretch' }]}>
          <View style={styles.tabRow}>
            {(['active', 'past'] as const).map((t) => (
              <Pressable
                key={t}
                onPress={() => setOrdersTab(t)}
                style={[styles.tab, ordersTab === t && styles.tabActive]}
              >
                <Text style={[styles.tabText, ordersTab === t && styles.tabTextActive]}>
                  {t === 'active' ? 'Active Orders' : 'Past Orders'}
                </Text>
              </Pressable>
            ))}
          </View>
          <Pressable style={styles.browseBtn} onPress={() => router.push('/(tabs)' as any)}>
            <Ionicons name="cube-outline" size={15} color={colors.text} />
            <Text style={styles.browseBtnText}>Browse Products</Text>
          </Pressable>
        </View>

        {shownOrders.length === 0 ? (
          <Text style={styles.emptyOrders}>No {ordersTab} orders found</Text>
        ) : (
          shownOrders.map((o) => (
            <OrderCard
              key={o.id}
              order={o}
              type={ordersTab}
              onViewDetails={() => setSelectedOrder({ order: o, type: ordersTab })}
              onTrack={ordersTab === 'active' ? () => goTrack(o) : undefined}
            />
          ))
        )}
      </View>

      <OrderDetailsSheet
        order={selectedOrder?.order ?? null}
        type={selectedOrder?.type ?? 'active'}
        onClose={() => setSelectedOrder(null)}
        onTrack={goTrack}
      />
      <TutorialSheet visible={tutorialOpen} onClose={() => setTutorialOpen(false)} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.lg, paddingBottom: spacing['2xl'] },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.lg,
    gap: spacing.md,
  },
  pageTitle: { ...typography.h1, fontSize: 22, color: colors.text },
  greetingRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4 },
  greetingText: { ...typography.body, color: colors.textMuted },
  gettingStarted: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: colors.borderStrong,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: 8,
  },
  gettingStartedText: { ...typography.bodyStrong, color: colors.text },
  statGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md, marginBottom: spacing.lg },
  statCard: {
    width: '47%',
    flexGrow: 1,
    minWidth: 150,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    ...shadows.card,
  },
  statRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 6 },
  statTitle: { ...typography.caption, color: colors.textMuted },
  statValue: { ...typography.h2, color: colors.text, marginTop: 2 },
  statSub: { ...typography.caption, color: colors.textMuted },
  statIconWrap: {
    padding: 8,
    borderRadius: 999,
    backgroundColor: '#DBEAFE',
    alignItems: 'center',
    justifyContent: 'center',
  },
  statChangeRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 6 },
  statChange: { ...typography.caption, color: colors.textMuted },
  statDesc: { ...typography.caption, color: colors.textMuted, marginTop: 2 },
  cardsRow: { gap: spacing.md, marginBottom: spacing.lg },
  tutorialCard: {
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#DBEAFE',
    borderRadius: radius.lg,
    padding: spacing.md,
    height: '100%',
  },
  tutorialRow: { flexDirection: 'row', gap: spacing.sm },
  tutorialIconWrap: {
    backgroundColor: '#DBEAFE',
    borderRadius: radius.md,
    padding: 8,
    alignSelf: 'flex-start',
  },
  tutorialTitle: { ...typography.bodyStrong, color: '#1E3A8A' },
  tutorialBody: { ...typography.caption, color: '#1D4ED8', marginTop: 2 },
  tutorialBtns: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, marginTop: spacing.sm },
  tutorialBtnOutline: {
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#BFDBFE',
    borderRadius: radius.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
  },
  tutorialBtnOutlineText: { ...typography.captionStrong, color: '#1D4ED8' },
  tutorialBtnGhostText: { ...typography.captionStrong, color: '#1D4ED8' },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    gap: spacing.sm,
    ...shadows.card,
  },
  cardTitle: { ...typography.bodyStrong, color: colors.text },
  cardMuted: { ...typography.caption, color: colors.textMuted },
  cardText: { ...typography.caption, color: colors.text },
  bold: { fontWeight: '700' },
  referralHead: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  referralLinkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.background,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: 8,
  },
  referralLink: { ...typography.caption, fontFamily: 'monospace' as any, color: colors.text, flex: 1 },
  referralIconBtn: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.sm,
    padding: 6,
  },
  referralShareBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.primary,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: 6,
  },
  referralShareText: { ...typography.captionStrong, color: colors.textOnPrimary },
  referralRewardRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
    paddingVertical: 4,
    gap: spacing.sm,
  },
  ordersSection: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    ...shadows.card,
  },
  ordersHeadRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: spacing.sm,
    marginBottom: spacing.md,
  },
  tabRow: {
    flexDirection: 'row',
    backgroundColor: colors.background,
    borderRadius: radius.md,
    padding: 3,
    gap: 2,
  },
  tab: {
    flex: 1,
    paddingVertical: 7,
    paddingHorizontal: spacing.md,
    borderRadius: radius.sm,
    alignItems: 'center',
  },
  tabActive: { backgroundColor: colors.surface, ...shadows.card },
  tabText: { ...typography.caption, color: colors.textMuted },
  tabTextActive: { ...typography.captionStrong, color: colors.text },
  browseBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: 9,
  },
  browseBtnText: { ...typography.bodyStrong, fontSize: 14, color: colors.text },
  emptyOrders: { ...typography.body, color: colors.textMuted, textAlign: 'center', paddingVertical: spacing['2xl'] },
  orderCard: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
    padding: spacing.md,
    marginBottom: spacing.sm,
    gap: spacing.sm,
  },
  orderTopRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: spacing.sm },
  orderGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
  orderCell: { width: '45%', flexGrow: 1, minWidth: 120 },
  orderNumber: { ...typography.bodyStrong, color: colors.text },
  orderValue: { ...typography.body, fontSize: 14, color: colors.text },
  orderTotal: { ...typography.bodyStrong, color: colors.primary },
  fieldLabel: { ...typography.micro, color: colors.textMuted, marginBottom: 2 },
  orderActions: {
    flexDirection: 'row',
    gap: spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
    paddingTop: spacing.sm,
  },
  orderBtnOutline: {
    flex: 1,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.sm,
    alignItems: 'center',
    paddingVertical: 8,
  },
  orderBtnOutlineText: { ...typography.captionStrong, color: colors.text },
  orderBtnPrimary: {
    flex: 1,
    backgroundColor: colors.primary,
    borderRadius: radius.sm,
    alignItems: 'center',
    paddingVertical: 8,
  },
  orderBtnPrimaryText: { ...typography.captionStrong, color: colors.textOnPrimary },
  badge: { borderRadius: radius.sm, paddingHorizontal: 8, paddingVertical: 3, alignSelf: 'flex-start' },
  badgeText: { ...typography.micro, fontWeight: '600' },
  sheetBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  sheet: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: radius.sheet,
    borderTopRightRadius: radius.sheet,
    padding: spacing.lg,
    maxHeight: '85%',
  },
  sheetHandle: {
    width: 48,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.borderStrong,
    alignSelf: 'center',
    marginBottom: spacing.md,
  },
  sheetHeadRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  sheetTitle: { ...typography.h3, color: colors.text },
  sheetSub: { ...typography.caption, color: colors.textMuted, marginTop: 2 },
  sheetClose: { fontSize: 26, color: colors.textMuted, paddingHorizontal: 4 },
  sheetActions: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.lg, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border, paddingTop: spacing.md },
  itemsTitle: { ...typography.bodyStrong, color: colors.text, marginBottom: spacing.xs },
  itemsBox: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, overflow: 'hidden' },
  itemRow: { padding: spacing.sm, backgroundColor: colors.surface },
  itemRowBorder: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  itemMeta: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 2 },
  tutTabs: {
    flexDirection: 'row',
    backgroundColor: colors.background,
    borderRadius: radius.md,
    padding: 3,
    gap: 2,
    marginVertical: spacing.md,
  },
  tutTab: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingVertical: 8,
    borderRadius: radius.sm,
  },
  tutTabActive: { backgroundColor: colors.primary },
  tutTabText: { ...typography.micro, color: colors.textMuted },
  tutHeading: { ...typography.bodyStrong, color: colors.text, marginBottom: spacing.sm },
  tutSteps: {
    backgroundColor: colors.background,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    gap: spacing.md,
  },
  tutStep: { flexDirection: 'row', gap: spacing.sm },
  tutStepNum: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tutStepNumText: { ...typography.captionStrong, color: colors.textOnPrimary },
  tutStepTitle: { ...typography.bodyStrong, fontSize: 14, color: colors.text },
  tutStepDesc: { ...typography.caption, color: colors.textMuted, marginTop: 1 },
  tutTips: {
    backgroundColor: '#FFFBEB',
    borderWidth: 1,
    borderColor: '#FDE68A',
    borderRadius: radius.md,
    padding: spacing.md,
    marginTop: spacing.md,
    marginBottom: spacing.sm,
  },
  tutTipsTitle: { ...typography.bodyStrong, fontSize: 14, color: '#92400E', marginBottom: 4 },
  tutTipRow: { flexDirection: 'row', gap: 6 },
  tutTipDot: { color: '#92400E' },
  tutTipText: { ...typography.caption, color: '#92400E', flex: 1 },
});
