import React, { useMemo, useState } from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Stack } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/features/auth/AuthContext';
import { supabase } from '@/api/supabase';
import { StatusBadge, formatDate } from '@/features/sme/components';
import { EmptyState, LoadingState } from '@/components/States';
import { Button } from '@/components/Button';
import { useToast } from '@/components/Toast';
import { colors, radius, spacing, typography } from '@/theme';

// Web parity: views/bizdev/Help.tsx — Guides / FAQ / Submit Ticket / My
// Tickets tabs. Guides and FAQs ported verbatim; tickets via support_tickets.
// Web parity: WHATSAPP_ADMIN_LINK on the guides tab.
const WHATSAPP_ADMIN_LINK =
  'https://wa.me/2348000000000?text=Hello%2C%20I%20need%20support%20from%20the%20BizDev%20portal';
const GUIDES = [
  {
    title: 'Vendor Onboarding',
    icon: 'person-add-outline' as const,
    steps: [
      'Navigate to Vendor Management > Onboard New Vendor',
      'Fill in business details: name, category, contact info, location',
      'Collect and upload utility bill for address verification',
      "Capture geolocation at vendor's physical location",
      'Enter banking details (Bank Name, Account Number, BVN)',
      'Review all information and submit the application',
    ],
  },
  {
    title: 'Product Management',
    icon: 'cube-outline' as const,
    steps: [
      'Go to Product Management > Add Product',
      "Select the vendor you're adding products for",
      'Choose the unified product from the catalog',
      'Enter vendor-specific pricing, stock, SKU',
      'Upload product images (use camera snap if on-site)',
      'Fill in shipping, warranty, and delivery details',
      'Submit the product listing for marketplace display',
    ],
  },
  {
    title: 'Verification & Review',
    icon: 'checkmark-done-outline' as const,
    steps: [
      'Check Verifications section for pending vendor documents',
      'Review uploaded business documents and utility bills',
      'Verify bank account details match business records',
      'Confirm vendor location coordinates are accurate',
      'Approve or request re-submission with notes',
    ],
  },
];

const FAQS = [
  { q: 'How do I onboard a new vendor?', a: 'Navigate to Vendor Management > Onboard New Vendor and fill in the required business details including location, banking, and utility bill.' },
  { q: 'Can I add products on behalf of a vendor?', a: 'Yes, go to Product Management > Add Product, select the vendor, then choose the product from the unified catalog.' },
  { q: 'What if a vendor email already exists?', a: 'The system will show an error. Check if the vendor was previously registered and contact admin for assistance.' },
  { q: 'How do I verify vendor documents?', a: 'Visit the Verifications section where pending documents are listed for review.' },
  { q: 'What happens after I approve a vendor application?', a: 'The vendor receives notification, gets assigned to you, and can start adding products.' },
  { q: 'How do I track my performance?', a: 'The Analytics/Performance section shows vendors onboarded, products added, and monthly trends.' },
];

const CATEGORIES = ['general', 'vendor_onboarding', 'product_management', 'verification', 'technical', 'account'];
const PRIORITIES = ['low', 'medium', 'high', 'urgent'];
const TABS = ['guides', 'faq', 'ticket', 'history'] as const;

export default function BizDevHelpScreen() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const { show } = useToast();
  const [tab, setTab] = useState<(typeof TABS)[number]>('guides');
  const [category, setCategory] = useState('general');
  const [priority, setPriority] = useState('medium');
  const [subject, setSubject] = useState('');
  const [description, setDescription] = useState('');
  const [openFaq, setOpenFaq] = useState<number | null>(null);

  const ticketsQuery = useQuery({
    queryKey: ['support-tickets', user?.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('support_tickets')
        .select('*')
        .eq('user_id', user!.id)
        .order('created_at', { ascending: false });
      if (error) throw error;
      return data || [];
    },
    enabled: !!user,
  });

  const submit = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from('support_tickets').insert({
        user_id: user!.id,
        category,
        priority,
        subject: subject.trim(),
        description: description.trim(),
      });
      if (error) throw error;
    },
    onSuccess: () => {
      show('success', 'Support ticket submitted successfully');
      setSubject('');
      setDescription('');
      setCategory('general');
      setPriority('medium');
      queryClient.invalidateQueries({ queryKey: ['support-tickets'] });
      setTab('history');
    },
    onError: () => show('error', 'Failed to submit ticket'),
  });

  const tickets = useMemo(() => ticketsQuery.data ?? [], [ticketsQuery.data]);

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Stack.Screen options={{ title: 'Help & Support' }} />
      <Text style={styles.title}>Help & Support</Text>
      <Text style={styles.subtitle}>Guides, FAQs, and support tickets</Text>

      <View style={styles.tabs}>
        {TABS.map((t) => (
          <Pressable key={t} style={[styles.tab, tab === t && styles.tabActive]} onPress={() => setTab(t)}>
            <Text style={[styles.tabText, tab === t && styles.tabTextActive]}>
              {t === 'faq' ? 'FAQ' : t === 'ticket' ? 'Submit Ticket' : t === 'history' ? 'My Tickets' : 'Guides'}
            </Text>
          </Pressable>
        ))}
      </View>

      {tab === 'guides' && (
        <>
          {GUIDES.map((g) => (
            <View key={g.title} style={styles.card}>
              <View style={styles.cardHead}>
                <Ionicons name={g.icon} size={18} color={colors.primary} />
                <Text style={styles.cardTitle}>{g.title}</Text>
              </View>
              {g.steps.map((s, i) => (
                <View key={i} style={styles.stepRow}>
                  <View style={styles.stepNum}>
                    <Text style={styles.stepNumText}>{i + 1}</Text>
                  </View>
                  <Text style={styles.stepText}>{s}</Text>
                </View>
              ))}
            </View>
          ))}
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Need immediate help?</Text>
            <Text style={styles.cardHint}>Reach admin support via WhatsApp or submit a ticket</Text>
            <Pressable style={styles.waBtn} onPress={() => Linking.openURL(WHATSAPP_ADMIN_LINK)}>
              <Ionicons name="logo-whatsapp" size={16} color={colors.primary} />
              <Text style={styles.waBtnText}>WhatsApp Support</Text>
            </Pressable>
          </View>
        </>
      )}

      {tab === 'faq' && (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Frequently Asked Questions</Text>
          <Text style={styles.cardHint}>Common questions about the BizDev portal</Text>
          {FAQS.map((f, i) => (
            <Pressable key={i} style={styles.faqRow} onPress={() => setOpenFaq(openFaq === i ? null : i)}>
              <View style={styles.faqHead}>
                <Text style={styles.faqQ}>{f.q}</Text>
                <Ionicons name={openFaq === i ? 'chevron-up' : 'chevron-down'} size={16} color={colors.textFaint} />
              </View>
              {openFaq === i ? <Text style={styles.faqA}>{f.a}</Text> : null}
            </Pressable>
          ))}
        </View>
      )}

      {tab === 'ticket' && (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Submit a Support Ticket</Text>
          <Text style={styles.fieldLabel}>Category</Text>
          <View style={styles.chipRow}>
            {CATEGORIES.map((c) => (
              <Pressable key={c} style={[styles.chip, category === c && styles.chipActive]} onPress={() => setCategory(c)}>
                <Text style={[styles.chipText, category === c && styles.chipTextActive]}>{c.replace('_', ' ')}</Text>
              </Pressable>
            ))}
          </View>
          <Text style={styles.fieldLabel}>Priority</Text>
          <View style={styles.chipRow}>
            {PRIORITIES.map((p) => (
              <Pressable key={p} style={[styles.chip, priority === p && styles.chipActive]} onPress={() => setPriority(p)}>
                <Text style={[styles.chipText, priority === p && styles.chipTextActive]}>{p}</Text>
              </Pressable>
            ))}
          </View>
          <Text style={styles.fieldLabel}>Subject</Text>
          <TextInput style={styles.input} value={subject} onChangeText={setSubject} placeholder="Brief summary" placeholderTextColor={colors.textFaint} />
          <Text style={styles.fieldLabel}>Description</Text>
          <TextInput
            style={[styles.input, styles.textarea]}
            value={description}
            onChangeText={setDescription}
            placeholder="Describe the issue in detail"
            placeholderTextColor={colors.textFaint}
            multiline
          />
          <Button
            title="Submit ticket"
            onPress={() => submit.mutate()}
            disabled={!subject.trim() || !description.trim() || submit.isPending}
          />
        </View>
      )}

      {tab === 'history' &&
        (ticketsQuery.isLoading ? (
          <LoadingState label="Loading tickets…" />
        ) : tickets.length === 0 ? (
          <EmptyState title="No tickets" hint="Support tickets you submit will appear here." />
        ) : (
          tickets.map((t: any) => (
            <View key={t.id} style={styles.card}>
              <View style={styles.ticketTop}>
                <Text style={styles.cardTitle} numberOfLines={1}>{t.subject}</Text>
                {t.status ? <StatusBadge status={t.status} /> : null}
              </View>
              <Text style={styles.cardHint}>{t.description}</Text>
              <Text style={styles.meta}>
                {t.category?.replace('_', ' ')} · {t.priority} · {formatDate(t.created_at)}
              </Text>
            </View>
          ))
        ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.md, paddingBottom: spacing.xl },
  title: { ...typography.h2, color: colors.text },
  subtitle: { ...typography.body, color: colors.textMuted, marginTop: 2 },
  tabs: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.md },
  tab: {
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    backgroundColor: colors.surface,
  },
  tabActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  tabText: { ...typography.caption, color: colors.textMuted, textTransform: 'capitalize' },
  tabTextActive: { color: colors.textOnPrimary },
  card: {
    backgroundColor: colors.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    marginTop: spacing.sm,
  },
  cardHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginBottom: spacing.sm },
  cardTitle: { ...typography.h3, color: colors.text, flex: 1 },
  cardHint: { ...typography.caption, color: colors.textMuted, marginBottom: spacing.sm },
  stepRow: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm, paddingVertical: 4 },
  stepNum: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: colors.primary + '1A',
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepNumText: { ...typography.micro, color: colors.primary, fontWeight: '700' },
  stepText: { ...typography.body, color: colors.textMuted, flex: 1 },
  faqRow: { paddingVertical: spacing.sm, borderBottomWidth: 1, borderBottomColor: colors.border },
  faqHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  faqQ: { ...typography.bodyStrong, color: colors.text, flex: 1, marginRight: spacing.sm },
  faqA: { ...typography.body, color: colors.textMuted, marginTop: spacing.sm },
  fieldLabel: { ...typography.caption, color: colors.textMuted, marginTop: spacing.sm, marginBottom: 4 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  chip: {
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.md,
    paddingVertical: 5,
    backgroundColor: colors.background,
  },
  chipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  chipText: { ...typography.caption, color: colors.textMuted, textTransform: 'capitalize' },
  chipTextActive: { color: colors.textOnPrimary },
  input: {
    ...typography.body,
    color: colors.text,
    backgroundColor: colors.background,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    marginBottom: spacing.sm,
  },
  textarea: { minHeight: 90, textAlignVertical: 'top' },
  ticketTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing.sm },
  meta: { ...typography.micro, color: colors.textFaint, marginTop: spacing.sm },
  waBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    alignSelf: 'flex-start',
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    marginTop: spacing.sm,
  },
  waBtnText: { ...typography.caption, color: colors.primary, fontWeight: '600' },
});
