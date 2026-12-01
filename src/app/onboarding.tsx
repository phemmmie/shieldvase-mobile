import { useEffect, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, { FadeInDown, FadeInUp } from 'react-native-reanimated';
import * as Haptics from 'expo-haptics';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useAuth } from '@/features/auth/AuthContext';
import { ScreenColumn } from '@/components/Responsive';
import { colors, radius, shadows, spacing, typography } from '@/theme';

export const ONBOARDING_KEY = 'shieldvase:onboarded';

// Web parity: the web app has no separate onboarding route — the homepage
// (src/views/Index.tsx) is itself the first-touch experience. This screen
// ports its pitch verbatim: HeroSection's rotating banners/headline/
// taglines/search/CTAs, WhyChooseShieldVase's five differentiators, and
// CTASection's gradient strip. first-launch gating (ONBOARDING_KEY) is a
// mobile-only concern.

const S3_BASE = 'https://shieldvase-bronze-images.s3.eu-north-1.amazonaws.com/';
const HERO_BANNERS = [
  `${S3_BASE}static/assets/hero-banner-1_optimized.jpg`,
  `${S3_BASE}static/assets/hero-banner-2_optimized.jpg`,
  `${S3_BASE}static/assets/hero-banner-3_optimized.jpg`,
];

// Verbatim from web HeroSection heroTaglines.
const HERO_TAGLINES = [
  'Live construction material prices across Nigeria, updated daily.',
  'Verified suppliers for cement, steel, and building materials — no middlemen.',
  'Building in Nigeria from abroad? Source, pay, and track delivery from one place.',
  "Lock today's price or buy in bulk with other buyers — save on every order.",
];

// Verbatim from web WhyChooseShieldVase differentiators (icons mapped to
// Ionicons; tint colors = web african-* palette).
const DIFFERENTIATORS = [
  {
    icon: 'cash-outline' as const,
    tint: '#D4A017', // african-gold
    title: 'Competitive Pricing',
    description: 'Get the best market rates for your industrial raw materials',
  },
  {
    icon: 'card-outline' as const,
    tint: '#007749', // african-green
    title: 'Flexible Payment',
    description: 'Multiple payment options and credit facilities available',
  },
  {
    icon: 'globe-outline' as const,
    tint: '#E42D40', // african-red
    title: 'Global Network',
    description: 'Access to international suppliers and quality products',
  },
  {
    icon: 'cube-outline' as const,
    tint: '#2563EB', // african-blue
    title: 'Quality Assured',
    description: 'All products meet international quality standards',
  },
  {
    icon: 'people-outline' as const,
    tint: '#7C3AED', // african-purple
    title: 'Expert Support',
    description: 'Dedicated team to assist with your requirements',
  },
];

export default function OnboardingScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { session } = useAuth();
  const [bannerIndex, setBannerIndex] = useState(0);
  const [taglineIndex, setTaglineIndex] = useState(0);
  const [search, setSearch] = useState('');

  // Hero banner rotation — web cycles every 5s.
  useEffect(() => {
    const t = setInterval(() => {
      setBannerIndex((i) => (i + 1) % HERO_BANNERS.length);
    }, 5000);
    return () => clearInterval(t);
  }, []);

  // Rotating tagline — web cycles every 4.5s.
  useEffect(() => {
    const t = setInterval(() => {
      setTaglineIndex((i) => (i + 1) % HERO_TAGLINES.length);
    }, 4500);
    return () => clearInterval(t);
  }, []);

  const finish = async (target: string) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    await AsyncStorage.setItem(ONBOARDING_KEY, '1').catch(() => {});
    router.replace(target as any);
  };

  const submitSearch = () => {
    const q = search.trim();
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    AsyncStorage.setItem(ONBOARDING_KEY, '1').catch(() => {});
    if (q) router.replace({ pathname: '/search', params: { q } } as any);
    else router.replace('/(tabs)' as any);
  };

  return (
    <View style={styles.screen}>
      <ScrollView
        contentContainerStyle={{ paddingBottom: insets.bottom + spacing.xl }}
        showsVerticalScrollIndicator={false}
        bounces={false}
      >
        {/* ── Hero — web parity: sections/HeroSection.tsx ── */}
        <View style={styles.hero}>
          {HERO_BANNERS.map((uri, i) => (
            <Image
              key={uri}
              source={{ uri }}
              style={[StyleSheet.absoluteFill, { opacity: i === bannerIndex ? 1 : 0 }]}
              contentFit="cover"
              transition={800}
              cachePolicy="memory-disk"
            />
          ))}
          {/* Gradient overlay — web: black/70 → black/50 → black/70 */}
          <LinearGradient
            colors={['rgba(0,0,0,0.7)', 'rgba(0,0,0,0.5)', 'rgba(0,0,0,0.7)']}
            style={StyleSheet.absoluteFill}
          />

          <ScreenColumn>
            <Animated.View
              entering={FadeInDown.duration(700)}
              style={[styles.heroContent, { paddingTop: insets.top + spacing['3xl'] }]}
            >
              <View style={styles.logoCard}>
                <Image
                  source={require('../../assets/brand/shieldvase-logo.png')}
                  style={styles.logo}
                  contentFit="cover"
                />
              </View>

              {/* H1 — verbatim */}
              <Text style={styles.h1}>
                Nigeria&apos;s B2B Marketplace for Construction &amp; Industrial Materials
              </Text>

              {/* Subheadline — verbatim */}
              <Text style={styles.subhead}>
                Compare live prices, source from verified suppliers, and procure
                materials from anywhere in Nigeria — with seamless RFQs and
                reliable delivery.
              </Text>

              {/* Rotating tagline */}
              <View style={styles.taglineWrap}>
                <Animated.Text
                  key={taglineIndex}
                  entering={FadeInUp.duration(400)}
                  style={styles.tagline}
                >
                  {HERO_TAGLINES[taglineIndex]}
                </Animated.Text>
              </View>

              {/* Search bar — web parity: pill input + Search button */}
              <View style={styles.searchBar}>
                <Ionicons name="search" size={18} color="#9CA3AF" style={{ marginLeft: 14 }} />
                <TextInput
                  value={search}
                  onChangeText={setSearch}
                  placeholder="Search products…"
                  placeholderTextColor="#6B7280"
                  style={styles.searchInput}
                  returnKeyType="search"
                  onSubmitEditing={submitSearch}
                />
                <Pressable style={styles.searchButton} onPress={submitSearch}>
                  <Text style={styles.searchButtonText}>Search</Text>
                </Pressable>
              </View>

              {/* CTA row — "Explore Products" (primary) + "Get Started" (outline) */}
              <View style={styles.ctaRow}>
                <Pressable
                  onPress={() => finish('/(tabs)')}
                  style={({ pressed }) => [styles.ctaPrimary, pressed && { opacity: 0.9 }]}
                >
                  <Text style={styles.ctaPrimaryText}>Explore Products</Text>
                  <Ionicons name="arrow-forward" size={16} color="#fff" />
                </Pressable>
                <Pressable
                  onPress={() => finish(session ? '/(tabs)' : '/(auth)/sign-up')}
                  style={({ pressed }) => [styles.ctaOutline, pressed && { opacity: 0.85 }]}
                >
                  <Text style={styles.ctaOutlineText}>Get Started</Text>
                </Pressable>
              </View>
            </Animated.View>
          </ScreenColumn>
        </View>

        {/* ── Why Choose ShieldVase — web parity: sections/WhyChooseShieldVase.tsx ── */}
        <View style={styles.whySection}>
          <ScreenColumn>
            <Text style={styles.whyTitle}>Why Choose ShieldVase?</Text>
            <Text style={styles.whySub}>
              We provide comprehensive solutions for all your industrial raw
              material needs
            </Text>
            <View style={styles.whyGrid}>
              {DIFFERENTIATORS.map((d, i) => (
                <Animated.View
                  key={d.title}
                  entering={FadeInUp.delay(100 + i * 70).duration(400)}
                  style={styles.whyCard}
                >
                  <Ionicons name={d.icon} size={28} color={d.tint} style={{ marginBottom: spacing.sm }} />
                  <Text style={styles.whyCardTitle}>{d.title}</Text>
                  <Text style={styles.whyCardBody}>{d.description}</Text>
                </Animated.View>
              ))}
            </View>
          </ScreenColumn>
        </View>

        {/* ── CTA strip — web parity: sections/CTASection.tsx ── */}
        <LinearGradient
          colors={['#E42D40', '#1a1a1a', '#007749']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 0 }}
          style={styles.ctaStrip}
        >
          <ScreenColumn>
            <Text style={styles.ctaStripTitle}>Ready to Transform Your Supply Chain?</Text>
            <Text style={styles.ctaStripBody}>
              Join ShieldVase today and experience seamless procurement,
              competitive pricing, and reliable supply chains.
            </Text>
            <Pressable
              onPress={() => finish('/contact')}
              style={({ pressed }) => [styles.ctaStripButton, pressed && { opacity: 0.9 }]}
            >
              <Text style={styles.ctaStripButtonText}>Contact Us</Text>
              <Ionicons name="arrow-forward" size={16} color="#1a1a1a" />
            </Pressable>
            {!session && (
              <Pressable onPress={() => finish('/(auth)/sign-in')} style={{ marginTop: spacing.md }}>
                <Text style={styles.signInLink}>Already have an account? Sign in</Text>
              </Pressable>
            )}
          </ScreenColumn>
        </LinearGradient>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#FDF5E6' }, // web homepage bg
  hero: { minHeight: 560, justifyContent: 'flex-end', paddingBottom: spacing['3xl'] },
  heroContent: { alignItems: 'center' },
  logoCard: {
    width: 76,
    height: 76,
    borderRadius: radius.xl,
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.lg,
    ...shadows.raised,
  },
  logo: { width: 64, height: 64, borderRadius: radius.lg },
  h1: {
    fontSize: 28,
    lineHeight: 36,
    fontWeight: '700',
    color: '#fff',
    textAlign: 'center',
  },
  subhead: {
    ...typography.body,
    color: '#E5E7EB', // gray-200
    textAlign: 'center',
    marginTop: spacing.md,
  },
  taglineWrap: { minHeight: 24, marginTop: spacing.sm, paddingHorizontal: spacing.md },
  tagline: { ...typography.bodyStrong, fontSize: 14, color: 'rgba(255,255,255,0.9)', textAlign: 'center' },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'stretch',
    backgroundColor: 'rgba(255,255,255,0.95)',
    borderRadius: 999,
    height: 50,
    marginTop: spacing.lg,
    ...shadows.raised,
  },
  searchInput: { flex: 1, ...typography.body, color: '#111827', paddingHorizontal: spacing.sm },
  searchButton: {
    backgroundColor: colors.primary,
    borderRadius: 999,
    paddingHorizontal: spacing.lg,
    height: 38,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 6,
  },
  searchButtonText: { ...typography.bodyStrong, color: '#fff' },
  ctaRow: { flexDirection: 'row', gap: spacing.md, marginTop: spacing.lg },
  ctaPrimary: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.primary,
    borderRadius: 999,
    paddingHorizontal: spacing.xl,
    paddingVertical: 12,
  },
  ctaPrimaryText: { ...typography.bodyStrong, color: '#fff' },
  ctaOutline: {
    borderRadius: 999,
    borderWidth: 2,
    borderColor: '#fff',
    paddingHorizontal: spacing.xl,
    paddingVertical: 12,
    justifyContent: 'center',
  },
  ctaOutlineText: { ...typography.bodyStrong, color: '#fff' },
  whySection: { backgroundColor: '#fff', paddingVertical: spacing['3xl'] },
  whyTitle: { ...typography.h1, color: '#111827', textAlign: 'center' },
  whySub: { ...typography.body, color: '#4B5563', textAlign: 'center', marginTop: spacing.sm, marginBottom: spacing.xl },
  whyGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md, justifyContent: 'center' },
  whyCard: {
    width: '47%',
    minWidth: 150,
    backgroundColor: '#fff',
    borderRadius: radius.lg,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    ...shadows.card,
  },
  whyCardTitle: { ...typography.bodyStrong, color: '#111827' },
  whyCardBody: { ...typography.caption, color: '#4B5563', marginTop: 4 },
  ctaStrip: { paddingVertical: spacing['3xl'] },
  ctaStripTitle: { ...typography.h2, color: '#fff', textAlign: 'center' },
  ctaStripBody: { ...typography.body, color: 'rgba(255,255,255,0.9)', textAlign: 'center', marginTop: spacing.sm },
  ctaStripButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    alignSelf: 'center',
    backgroundColor: '#fff',
    borderRadius: 999,
    paddingHorizontal: spacing['2xl'],
    paddingVertical: 14,
    marginTop: spacing.xl,
  },
  ctaStripButtonText: { ...typography.bodyStrong, color: '#1a1a1a' },
  signInLink: { ...typography.bodyStrong, color: '#fff', textAlign: 'center', textDecorationLine: 'underline' },
});
