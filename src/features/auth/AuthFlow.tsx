import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { supabase } from '@/api/supabase';
import {
  checkPhoneAvailable,
  register as registerAccount,
  sendEmailOtp,
  sendPasswordReset,
  signInWithFacebook,
  signInWithGoogle,
  verifyEmailOtp,
} from '@/features/auth/api';
import {
  businessCategories,
  countries,
  getStatesByCountry,
  passwordRequirements,
  passwordStrength,
  validateRegisterForm,
  type RegisterFormData,
} from '@/features/auth/registerData';
import { Button } from '@/components/Button';
import { useToast } from '@/components/Toast';
import { colors, radius, spacing, typography } from '@/theme';

// Web parity: views/Auth.tsx + components/auth/AuthModal.tsx — the web app
// renders one /auth page containing a card that switches between
// LoginForm → UserTypeSelection → RegisterForm → success, with inline
// reset-password and email-code (OTP) views. Mobile presents the same
// flow as a full page instead of a dialog.
//
// Dashboard resolution mirrors web lib/dashboardPath.ts, mapped to the
// mobile route names.
const DASHBOARD_PATHS: Record<string, string> = {
  admin: '/admin',
  business_developer: '/business-developer/dashboard',
  vendor: '/vendor/dashboard',
  sme: '/sme/dashboard',
};
const ROLE_PRIORITY = ['admin', 'business_developer', 'vendor', 'sme'] as const;
const resolveDashboardPath = (roles: readonly string[]): string => {
  for (const role of ROLE_PRIORITY) if (roles.includes(role)) return DASHBOARD_PATHS[role];
  return '/(tabs)';
};

type FlowView = 'login' | 'usertype' | 'register' | 'success';
type UserType = 'sme' | 'vendor';

export function AuthFlow({ initialTab }: { initialTab: 'login' | 'register' }) {
  const { redirect } = useLocalSearchParams<{ redirect?: string }>();
  const [view, setView] = useState<FlowView>(initialTab === 'register' ? 'usertype' : 'login');
  const [userType, setUserType] = useState<UserType | null>(null);
  const [registeredType, setRegisteredType] = useState<UserType | null>(null);
  const successTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => { if (successTimer.current) clearTimeout(successTimer.current); }, []);

  const toLogin = () => {
    setUserType(null);
    setView('login');
  };

  const onRegistrationSuccess = (type: UserType) => {
    setRegisteredType(type);
    setView('success');
    // Web parity: auto-switch to login after 5s.
    successTimer.current = setTimeout(() => {
      setUserType(null);
      setView('login');
    }, 5000);
  };

  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        contentContainerStyle={styles.scroll}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.card}>
          {view === 'login' && (
            <LoginView
              onSwitchToRegister={() => setView('usertype')}
              redirect={redirect}
            />
          )}
          {view === 'usertype' && (
            <UserTypeSelection
              onSelectType={(t) => {
                setUserType(t);
                setView('register');
              }}
              onSwitchToLogin={toLogin}
            />
          )}
          {view === 'register' && (
            <RegisterView
              userType={userType}
              onBack={() => setView('usertype')}
              onSwitchToLogin={toLogin}
              onRegistrationSuccess={onRegistrationSuccess}
            />
          )}
          {view === 'success' && (
            <RegistrationSuccess registeredType={registeredType} onGoToLogin={toLogin} />
          )}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

/* ------------------------------------------------------------------ */
/* Login — web parity: components/auth/LoginForm.tsx                    */
/* ------------------------------------------------------------------ */

function LoginView({
  onSwitchToRegister,
  redirect,
}: {
  onSwitchToRegister: () => void;
  redirect?: string;
}) {
  const router = useRouter();
  const { show } = useToast();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);

  const [mode, setMode] = useState<'form' | 'reset' | 'otp'>('form');
  const [resetEmail, setResetEmail] = useState('');
  const [resetSent, setResetSent] = useState(false);
  const [otpStep, setOtpStep] = useState<'request' | 'verify'>('request');
  const [otpEmail, setOtpEmail] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [redirecting, setRedirecting] = useState<{ path: string; countdown: number } | null>(null);

  const goDashboard = (path: string) => {
    if (redirect) router.replace(redirect as any);
    else router.replace(path as any);
  };

  const beginPostLoginRedirect = async () => {
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        goDashboard('/(tabs)');
        return;
      }
      const { data: roleRows } = await supabase
        .from('user_roles')
        .select('role')
        .eq('user_id', user.id);
      setRedirecting({ path: resolveDashboardPath((roleRows ?? []).map((r) => r.role)), countdown: 3 });
    } catch {
      goDashboard('/(tabs)');
    }
  };

  useEffect(() => {
    if (!redirecting) return;
    if (redirecting.countdown <= 0) {
      goDashboard(redirecting.path);
      return;
    }
    const t = setTimeout(
      () => setRedirecting((s) => (s ? { ...s, countdown: s.countdown - 1 } : s)),
      1000,
    );
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [redirecting]);

  const submit = async () => {
    setBusy(true);
    const { error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });
    setBusy(false);
    if (error) {
      let description = error.message;
      if (/invalid login credentials/i.test(error.message)) {
        const { data: exists } = await (supabase as any).rpc('email_is_registered', {
          p_email: email.trim(),
        });
        if (exists === false)
          description = 'No account exists for this email. Check the address, or create an account.';
        else if (exists === true) description = 'Incorrect password for this email.';
      }
      show('error', description);
    } else {
      show('success', 'Welcome back to ShieldVase!');
      await beginPostLoginRedirect();
    }
  };

  const submitReset = async () => {
    if (!resetEmail.trim()) {
      show('error', 'Please enter your email address');
      return;
    }
    setBusy(true);
    const { error } = await sendPasswordReset(resetEmail);
    setBusy(false);
    if (error) show('error', error.message);
    else {
      setResetSent(true);
      show('success', 'Check your email for the password reset link');
    }
  };

  const requestOtp = async () => {
    if (!otpEmail.trim()) {
      show('error', 'Please enter your email address');
      return;
    }
    setBusy(true);
    const { error } = await sendEmailOtp(otpEmail);
    setBusy(false);
    if (error) show('error', error.message);
    else {
      setOtpStep('verify');
      show('success', `Check ${otpEmail.trim()} for your 6-digit sign-in code.`);
    }
  };

  const verifyOtp = async () => {
    if (!otpCode.trim()) return;
    setBusy(true);
    const { error } = await verifyEmailOtp(otpEmail, otpCode);
    setBusy(false);
    if (error) show('error', error.message);
    else {
      show('success', 'Welcome back to ShieldVase!');
      await beginPostLoginRedirect();
    }
  };

  // Post-login countdown — web parity.
  if (redirecting) {
    return (
      <View style={styles.center}>
        <View style={styles.successCircle}>
          <Ionicons name="checkmark-circle" size={40} color={colors.success} />
        </View>
        <Text style={styles.h2}>Welcome back!</Text>
        <Text style={styles.muted}>
          Taking you to your dashboard in{' '}
          <Text style={styles.mutedStrong}>{redirecting.countdown}</Text>…
        </Text>
        <Pressable onPress={() => goDashboard(redirecting.path)}>
          <Text style={styles.linkText}>Go now</Text>
        </Pressable>
      </View>
    );
  }

  // Reset Password view — web parity.
  if (mode === 'reset') {
    return (
      <View>
        <BackRow label="Back to Login" onPress={() => { setMode('form'); setResetSent(false); }} />
        <View style={styles.center}>
          <Text style={styles.h2}>Reset Password</Text>
          <Text style={styles.muted}>
            {resetSent
              ? "We've sent you a password reset link. Check your email."
              : "Enter your email address and we'll send you a link to reset your password."}
          </Text>
        </View>
        {!resetSent ? (
          <>
            <FieldLabel text="Email Address" />
            <TextInput
              style={styles.input}
              value={resetEmail}
              onChangeText={setResetEmail}
              placeholder="Enter your email"
              placeholderTextColor={colors.textFaint}
              autoCapitalize="none"
              keyboardType="email-address"
              autoFocus
            />
            <Button
              title={busy ? 'Sending Reset Link…' : 'Send Reset Link'}
              onPress={submitReset}
              disabled={busy}
            />
          </>
        ) : (
          <>
            <View style={styles.sentBox}>
              <Text style={styles.sentText}>
                A password reset link has been sent to {resetEmail}
              </Text>
            </View>
            <Button
              title="Send Another Link"
              variant="outline"
              onPress={() => {
                setResetSent(false);
                setResetEmail('');
              }}
            />
          </>
        )}
        <View style={styles.footerRow}>
          <Text style={styles.muted}>Remember your password? </Text>
          <Pressable onPress={() => { setMode('form'); setResetSent(false); }}>
            <Text style={styles.linkText}>Sign in</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  // Email-code (passwordless) view — web parity.
  if (mode === 'otp') {
    return (
      <View>
        <BackRow
          label="Back to Login"
          onPress={() => {
            setMode('form');
            setOtpStep('request');
            setOtpCode('');
          }}
        />
        <View style={styles.center}>
          <Text style={styles.h2}>Sign in with a code</Text>
          <Text style={styles.muted}>
            {otpStep === 'request'
              ? "Enter your email and we'll send you a 6-digit sign-in code."
              : `Enter the 6-digit code sent to ${otpEmail}.`}
          </Text>
        </View>
        {otpStep === 'request' ? (
          <>
            <FieldLabel text="Email Address" />
            <TextInput
              style={styles.input}
              value={otpEmail}
              onChangeText={setOtpEmail}
              placeholder="Enter your email"
              placeholderTextColor={colors.textFaint}
              autoCapitalize="none"
              keyboardType="email-address"
              autoFocus
            />
            <Button title={busy ? 'Sending Code…' : 'Send Code'} onPress={requestOtp} disabled={busy} />
          </>
        ) : (
          <>
            <FieldLabel text="6-Digit Code" />
            <TextInput
              style={styles.input}
              value={otpCode}
              onChangeText={(t) => setOtpCode(t.replace(/\D/g, ''))}
              placeholder="123456"
              placeholderTextColor={colors.textFaint}
              keyboardType="number-pad"
              maxLength={6}
              autoFocus
            />
            <Button
              title={busy ? 'Verifying…' : 'Verify & Sign In'}
              onPress={verifyOtp}
              disabled={busy}
            />
            <Pressable style={styles.linkCenter} onPress={() => setOtpStep('request')}>
              <Text style={styles.linkText}>Send a new code</Text>
            </Pressable>
          </>
        )}
      </View>
    );
  }

  // Main login form — web parity.
  return (
    <View>
      <View style={styles.center}>
        <Text style={styles.h2}>Login to ShieldVase</Text>
        <Text style={styles.muted}>Welcome back! Please sign in to your account.</Text>
      </View>

      <FieldLabel text="Email" />
      <TextInput
        style={styles.input}
        value={email}
        onChangeText={setEmail}
        placeholder="Enter your email"
        placeholderTextColor={colors.textFaint}
        autoCapitalize="none"
        keyboardType="email-address"
        autoComplete="email"
      />

      <View style={styles.labelRow}>
        <FieldLabel text="Password" />
        <Pressable
          onPress={() => {
            setMode('reset');
            setResetEmail(email);
          }}
        >
          <Text style={styles.linkText}>Forgot Password?</Text>
        </Pressable>
      </View>
      <PasswordInput
        value={password}
        onChangeText={setPassword}
        placeholder="Enter your password"
        visible={showPassword}
        onToggle={() => setShowPassword((v) => !v)}
      />

      <Button title={busy ? 'Signing in…' : 'Login'} onPress={submit} disabled={busy} />

      <Pressable
        style={styles.otpLink}
        onPress={() => {
          setMode('otp');
          setOtpEmail(email);
        }}
      >
        <Ionicons name="mail-outline" size={15} color={colors.primary} />
        <Text style={styles.linkText}>Sign in with a code instead</Text>
      </Pressable>

      <SocialButtons mode="login" />

      <View style={styles.footerRow}>
        <Text style={styles.muted}>Don&apos;t have an account? </Text>
        <Pressable onPress={onSwitchToRegister}>
          <Text style={styles.linkText}>Register here</Text>
        </Pressable>
      </View>
    </View>
  );
}

/* ------------------------------------------------------------------ */
/* User-type selection — web parity: UserTypeSelection.tsx              */
/* ------------------------------------------------------------------ */

function UserTypeSelection({
  onSelectType,
  onSwitchToLogin,
}: {
  onSelectType: (t: UserType) => void;
  onSwitchToLogin: () => void;
}) {
  return (
    <View>
      <View style={styles.center}>
        <Text style={styles.h2}>Let&apos;s Get You Started</Text>
        <Text style={styles.muted}>Who are you?</Text>
      </View>
      <Pressable style={styles.typeCard} onPress={() => onSelectType('sme')}>
        <Ionicons name="briefcase-outline" size={20} color={colors.primary} />
        <View style={{ flex: 1 }}>
          <Text style={styles.typeTitle}>SME Buyer</Text>
          <Text style={styles.muted}>I want to buy products</Text>
        </View>
      </Pressable>
      <Pressable style={styles.typeCard} onPress={() => onSelectType('vendor')}>
        <Ionicons name="storefront-outline" size={20} color={colors.primary} />
        <View style={{ flex: 1 }}>
          <Text style={styles.typeTitle}>Vendor</Text>
          <Text style={styles.muted}>I want to sell products</Text>
        </View>
      </Pressable>
      <View style={styles.footerRow}>
        <Text style={styles.muted}>Already have an account? </Text>
        <Pressable onPress={onSwitchToLogin}>
          <Text style={[styles.linkText, { fontWeight: '700' }]}>Login here</Text>
        </Pressable>
      </View>
    </View>
  );
}

/* ------------------------------------------------------------------ */
/* Registration — web parity: RegisterForm + SimplifiedRegistrationForm */
/* ------------------------------------------------------------------ */

function RegisterView({
  userType,
  onBack,
  onSwitchToLogin,
  onRegistrationSuccess,
}: {
  userType: UserType | null;
  onBack: () => void;
  onSwitchToLogin: () => void;
  onRegistrationSuccess: (t: UserType) => void;
}) {
  const { show } = useToast();
  const [form, setForm] = useState<RegisterFormData>({
    name: '',
    email: '',
    password: '',
    confirmPassword: '',
    businessName: '',
    country: '',
    state: '',
    industry: '',
    contactPhone: '',
    latitude: '',
    longitude: '',
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [locating, setLocating] = useState(false);

  // Web parity: GeoLocationPicker — capture the device GPS fix, with the
  // same manual lat/lng inputs as the web fallback. The module is required
  // lazily because APKs built before expo-location was added lack the
  // native module (a static import would crash them at module scope).
  const captureLocation = async () => {
    let Location: typeof import('expo-location') | null = null;
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      Location = require('expo-location');
    } catch {
      Location = null;
    }
    if (!Location) {
      show('error', 'Location is not available on this build. Enter coordinates manually.');
      return;
    }
    setLocating(true);
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        show('error', 'Location permission denied. Enter coordinates manually.');
        return;
      }
      const pos = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });
      set('latitude', pos.coords.latitude.toFixed(6));
      set('longitude', pos.coords.longitude.toFixed(6));
      show('success', 'Location captured');
    } catch {
      show('error', 'Could not get your location. Enter coordinates manually.');
    } finally {
      setLocating(false);
    }
  };

  const set = (key: keyof RegisterFormData, value: string) => {
    setForm((f) => ({ ...f, [key]: value }));
    if (errors[key]) setErrors((e) => ({ ...e, [key]: '' }));
  };

  const dynamicStates = useMemo(() => {
    if (!form.country) return [];
    const name = countries.find((c) => c.toLowerCase() === form.country.toLowerCase()) || form.country;
    return getStatesByCountry(name);
  }, [form.country]);

  const submit = async () => {
    const errs = validateRegisterForm(form, userType);
    setErrors(errs);
    if (Object.keys(errs).length > 0) {
      show('error', 'Please fill in all required fields correctly.');
      return;
    }
    setSubmitting(true);
    try {
      if (form.contactPhone.trim()) {
        const available = await checkPhoneAvailable(form.contactPhone);
        if (!available) {
          const msg = 'This phone number is already linked to another account.';
          setErrors((e) => ({ ...e, contactPhone: msg }));
          show('error', msg);
          return;
        }
      }
      const { data, error } = await registerAccount({
        email: form.email,
        password: form.password,
        fullName: form.name,
        phone: form.contactPhone,
        userType: userType ?? 'sme',
        businessName: form.businessName,
        businessCategory: userType === 'vendor' ? form.industry : '',
        country: form.country,
        state: form.state,
        latitude: form.latitude ? parseFloat(form.latitude) : null,
        longitude: form.longitude ? parseFloat(form.longitude) : null,
      });
      if (error) {
        show('error', error.message);
        return;
      }
      // Duplicate-signup check (Supabase returns success but empty identities).
      const u: any = data?.user;
      if (u && Array.isArray(u.identities) && u.identities.length === 0) {
        const msg = 'An account with this email already exists. Please sign in instead.';
        setErrors((e) => ({ ...e, email: msg }));
        show('error', msg);
        return;
      }
      show('success', 'Welcome! Please check your email to verify your account.');
      onRegistrationSuccess(userType ?? 'sme');
    } catch (e: any) {
      show('error', e?.message || 'Registration failed');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <View>
      <View style={styles.registerHead}>
        <BackRow label="Back" onPress={onBack} compact />
        <Text style={styles.h2}>
          {userType === 'vendor' ? 'Vendor Registration' : 'SME Registration'}
        </Text>
        <View style={{ width: 44 }} />
      </View>

      <SocialButtons mode="register" />

      <FieldLabel text="Full Name *" />
      <FieldInput
        value={form.name}
        onChange={(v) => set('name', v)}
        placeholder="Enter your full name"
        error={errors.name}
      />

      <FieldLabel text="Email Address *" />
      <FieldInput
        value={form.email}
        onChange={(v) => set('email', v)}
        placeholder="Enter your email address"
        keyboardType="email-address"
        autoCapitalize="none"
        error={errors.email}
      />

      <FieldLabel text="Phone Number *" />
      <FieldInput
        value={form.contactPhone}
        onChange={(v) => set('contactPhone', v)}
        placeholder="Enter phone number"
        keyboardType="phone-pad"
        error={errors.contactPhone}
      />

      {userType === 'vendor' && (
        <>
          <FieldLabel text="Business Name *" />
          <FieldInput
            value={form.businessName}
            onChange={(v) => set('businessName', v)}
            placeholder="Enter your business name"
            error={errors.businessName}
          />
          <FieldLabel text="Industry *" />
          <SelectField
            value={form.industry}
            placeholder="Select your industry"
            options={businessCategories}
            error={errors.industry}
            onChange={(v) => set('industry', v.toLowerCase())}
          />
        </>
      )}

      <FieldLabel text="Country *" />
      <SelectField
        value={form.country}
        placeholder="Select your country"
        options={countries}
        error={errors.country}
        onChange={(v) => {
          set('country', v.toLowerCase());
          set('state', '');
        }}
      />

      <FieldLabel text="State/Region *" />
      <SelectField
        value={form.state}
        placeholder={form.country ? 'Select your state/region' : 'Select a country first'}
        options={dynamicStates}
        disabled={!form.country || dynamicStates.length === 0}
        error={errors.state}
        onChange={(v) => set('state', v)}
      />

      {/* Geolocation — web parity: GeoLocationPicker (GPS capture + manual
          lat/lng fallback), feeding the same signup metadata. */}
      <Text style={styles.geoNote}>
        This location will be stored for future reference of your business
        location/delivery location.
      </Text>
      <Pressable style={styles.geoButton} onPress={captureLocation} disabled={locating}>
        <Ionicons name="locate-outline" size={16} color={colors.primary} />
        <Text style={styles.linkText}>
          {locating ? 'Getting your location…' : 'Use my current location'}
        </Text>
      </Pressable>
      <View style={styles.geoRow}>
        <View style={{ flex: 1 }}>
          <FieldLabel text="Latitude" />
          <FieldInput
            value={form.latitude}
            onChange={(v) => set('latitude', v)}
            placeholder="e.g. 6.524379"
            keyboardType="numbers-and-punctuation"
          />
        </View>
        <View style={{ width: spacing.md }} />
        <View style={{ flex: 1 }}>
          <FieldLabel text="Longitude" />
          <FieldInput
            value={form.longitude}
            onChange={(v) => set('longitude', v)}
            placeholder="e.g. 3.379206"
            keyboardType="numbers-and-punctuation"
          />
        </View>
      </View>
      {!!form.latitude && !!form.longitude && (
        <Text style={styles.geoCaptured}>📍 Coordinates: {form.latitude}, {form.longitude}</Text>
      )}

      <FieldLabel text="Password *" />
      <PasswordInput
        value={form.password}
        onChangeText={(v) => set('password', v)}
        placeholder="Create a strong password"
        visible={showPassword}
        onToggle={() => setShowPassword((v) => !v)}
        error={errors.password}
      />
      {!!form.password && <PasswordStrengthMeter password={form.password} />}
      {!!errors.password && <Text style={styles.fieldError}>{errors.password}</Text>}

      <FieldLabel text="Confirm Password *" />
      <PasswordInput
        value={form.confirmPassword}
        onChangeText={(v) => set('confirmPassword', v)}
        placeholder="Re-enter your password"
        visible={showConfirm}
        onToggle={() => setShowConfirm((v) => !v)}
        error={errors.confirmPassword}
      />
      {!!errors.confirmPassword && <Text style={styles.fieldError}>{errors.confirmPassword}</Text>}

      <Button
        title={submitting ? 'Creating Account…' : 'Create Account'}
        onPress={submit}
        disabled={submitting}
      />
      <Button
        title="Already have an account? Sign In"
        variant="ghost"
        onPress={onSwitchToLogin}
      />
      <Text style={styles.footnote}>
        You can complete additional profile details after registration
      </Text>
    </View>
  );
}

/* ------------------------------------------------------------------ */
/* Registration success — web parity: AuthModal success view            */
/* ------------------------------------------------------------------ */

function RegistrationSuccess({
  registeredType,
  onGoToLogin,
}: {
  registeredType: UserType | null;
  onGoToLogin: () => void;
}) {
  return (
    <View style={styles.center}>
      <View style={styles.successCircle}>
        <Ionicons name="checkmark-circle" size={40} color={colors.success} />
      </View>
      <Text style={styles.h2}>Registration Successful!</Text>
      <Text style={styles.muted}>
        Your {registeredType === 'vendor' ? 'Vendor' : 'SME'} account has been created.
      </Text>
      <View style={styles.mailBox}>
        <Ionicons name="mail-outline" size={22} color={colors.info} />
        <View style={{ flex: 1 }}>
          <Text style={styles.mailTitle}>Check your email for verification</Text>
          <Text style={styles.mailText}>Please verify your email address before logging in.</Text>
        </View>
      </View>
      <Text style={styles.muted}>Redirecting to login in a few seconds…</Text>
      <Pressable onPress={onGoToLogin}>
        <Text style={styles.linkText}>Go to Login now</Text>
      </Pressable>
    </View>
  );
}

/* ------------------------------------------------------------------ */
/* Social buttons — web parity: SocialAuthButtons.tsx                   */
/* ------------------------------------------------------------------ */

function SocialButtons({ mode }: { mode: 'login' | 'register' }) {
  const { show } = useToast();
  const [loading, setLoading] = useState<string | null>(null);

  const go = async (provider: 'google' | 'facebook') => {
    setLoading(provider);
    const fn = provider === 'google' ? signInWithGoogle : signInWithFacebook;
    const { error } = await fn();
    if (error) {
      show('error', error.message);
      setLoading(null);
    }
    // Success returns via the auth deep-link → session updates automatically.
  };

  return (
    <View style={{ marginVertical: spacing.md }}>
      <View style={styles.dividerRow}>
        <View style={styles.dividerLine} />
        <Text style={styles.dividerText}>Or {mode === 'login' ? 'sign in' : 'sign up'} with</Text>
        <View style={styles.dividerLine} />
      </View>
      <View style={styles.socialRow}>
        <View style={{ flex: 1 }}>
          <Button
            title={loading === 'google' ? 'Opening…' : 'Google'}
            variant="outline"
            icon={<Ionicons name="logo-google" size={16} color={colors.text} />}
            onPress={() => go('google')}
            disabled={loading !== null}
          />
        </View>
        <View style={{ width: spacing.sm }} />
        <View style={{ flex: 1 }}>
          <Button
            title={loading === 'facebook' ? 'Opening…' : 'Facebook'}
            variant="outline"
            icon={<Ionicons name="logo-facebook" size={16} color="#1877F2" />}
            onPress={() => go('facebook')}
            disabled={loading !== null}
          />
        </View>
      </View>
    </View>
  );
}

/* ------------------------------------------------------------------ */
/* Small primitives                                                    */
/* ------------------------------------------------------------------ */

function FieldLabel({ text }: { text: string }) {
  return <Text style={styles.fieldLabel}>{text}</Text>;
}

function FieldInput({
  value,
  onChange,
  placeholder,
  error,
  ...props
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  error?: string;
} & Omit<React.ComponentProps<typeof TextInput>, 'onChange' | 'onChangeText' | 'value'>) {
  return (
    <>
      <TextInput
        style={[styles.input, !!error && styles.inputError]}
        value={value}
        onChangeText={onChange}
        placeholder={placeholder}
        placeholderTextColor={colors.textFaint}
        {...props}
      />
      {!!error && <Text style={styles.fieldError}>{error}</Text>}
    </>
  );
}

function PasswordInput({
  value,
  onChangeText,
  placeholder,
  visible,
  onToggle,
  error,
}: {
  value: string;
  onChangeText: (v: string) => void;
  placeholder: string;
  visible: boolean;
  onToggle: () => void;
  error?: string;
}) {
  return (
    <View style={[styles.input, styles.passwordWrap, !!error && styles.inputError]}>
      <TextInput
        style={styles.passwordField}
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={colors.textFaint}
        secureTextEntry={!visible}
        autoCapitalize="none"
      />
      <Pressable onPress={onToggle} hitSlop={8}>
        <Ionicons
          name={visible ? 'eye-off-outline' : 'eye-outline'}
          size={18}
          color={colors.textFaint}
        />
      </Pressable>
    </View>
  );
}

function PasswordStrengthMeter({ password }: { password: string }) {
  const s = passwordStrength(password);
  const reqs = passwordRequirements(password);
  const color = s.label === 'Weak' ? colors.destructive : s.label === 'Medium' ? '#eab308' : colors.success;
  return (
    <View style={{ marginBottom: spacing.sm }}>
      <View style={styles.meterRow}>
        <View style={styles.meterTrack}>
          <View style={[styles.meterFill, { width: `${s.score * 100}%`, backgroundColor: color }]} />
        </View>
        <Text style={[styles.meterLabel, { color }]}>{s.label}</Text>
      </View>
      {reqs.map((r) => (
        <View key={r.text} style={styles.reqRow}>
          <Text style={[styles.reqMark, { color: r.met ? colors.success : colors.textFaint }]}>
            {r.met ? '✓' : '○'}
          </Text>
          <Text style={[styles.reqText, { color: r.met ? colors.success : colors.textMuted }]}>
            {r.text}
          </Text>
        </View>
      ))}
    </View>
  );
}

function SelectField({
  value,
  placeholder,
  options,
  disabled,
  error,
  onChange,
}: {
  value: string;
  placeholder: string;
  options: string[];
  disabled?: boolean;
  error?: string;
  onChange: (v: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const label = value
    ? options.find((o) => o.toLowerCase() === value.toLowerCase() || o === value) || value
    : placeholder;
  return (
    <>
      <Pressable
        style={[styles.input, styles.selectField, !!error && styles.inputError, disabled && { opacity: 0.5 }]}
        onPress={() => !disabled && setOpen(true)}
      >
        <Text style={[styles.selectText, !value && { color: colors.textFaint }]} numberOfLines={1}>
          {label}
        </Text>
        <Ionicons name="chevron-down" size={16} color={colors.textFaint} />
      </Pressable>
      {!!error && <Text style={styles.fieldError}>{error}</Text>}
      <Modal visible={open} transparent animationType="slide" onRequestClose={() => setOpen(false)}>
        <Pressable style={styles.selectBackdrop} onPress={() => setOpen(false)}>
          <View style={styles.selectSheet}>
            <ScrollView style={{ maxHeight: 420 }}>
              {options.map((o) => (
                <Pressable
                  key={o}
                  style={styles.selectOption}
                  onPress={() => {
                    onChange(o);
                    setOpen(false);
                  }}
                >
                  <Text style={[styles.selectOptionText, o.toLowerCase() === value.toLowerCase() && { color: colors.primary, fontWeight: '700' }]}>
                    {o}
                  </Text>
                  {o.toLowerCase() === value.toLowerCase() && (
                    <Ionicons name="checkmark" size={16} color={colors.primary} />
                  )}
                </Pressable>
              ))}
            </ScrollView>
          </View>
        </Pressable>
      </Modal>
    </>
  );
}

function BackRow({ label, onPress, compact }: { label: string; onPress: () => void; compact?: boolean }) {
  return (
    <Pressable onPress={onPress} style={[styles.backRow, compact && { marginBottom: 0 }]}>
      <Ionicons name="arrow-back" size={16} color={colors.textMuted} />
      <Text style={styles.backText}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  scroll: { flexGrow: 1, justifyContent: 'center', padding: spacing.lg },
  card: {
    backgroundColor: colors.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    maxWidth: 560,
    width: '100%',
    alignSelf: 'center',
  },
  center: { alignItems: 'center', marginBottom: spacing.lg, gap: spacing.xs },
  h2: { ...typography.h2, color: colors.text, textAlign: 'center' },
  muted: { ...typography.body, color: colors.textMuted, textAlign: 'center' },
  mutedStrong: { fontWeight: '700', color: colors.text },
  fieldLabel: { ...typography.caption, color: colors.textMuted, marginBottom: 6, marginTop: spacing.sm },
  labelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: spacing.sm,
    marginBottom: 6,
  },
  input: {
    ...typography.body,
    color: colors.text,
    backgroundColor: colors.background,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.md,
    paddingVertical: 12,
    marginBottom: spacing.sm,
  },
  inputError: { borderColor: colors.destructive },
  fieldError: { ...typography.caption, color: colors.destructive, marginTop: -6, marginBottom: spacing.sm },
  passwordWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingRight: spacing.md,
  },
  passwordField: { flex: 1, ...typography.body, color: colors.text, paddingVertical: 0 },
  linkText: { ...typography.bodyStrong, color: colors.primary, fontSize: 14 },
  linkCenter: { alignItems: 'center', paddingVertical: spacing.sm },
  otpLink: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: spacing.sm,
  },
  footerRow: { flexDirection: 'row', justifyContent: 'center', marginTop: spacing.md },
  backRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: spacing.md,
    alignSelf: 'flex-start',
  },
  backText: { ...typography.body, color: colors.textMuted },
  typeCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    padding: spacing.md,
    marginBottom: spacing.sm,
    minHeight: 64,
  },
  typeTitle: { ...typography.bodyStrong, color: colors.text },
  registerHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.md,
  },
  successCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: '#dcfce7',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.sm,
  },
  mailBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: '#eff6ff',
    borderWidth: 1,
    borderColor: '#bfdbfe',
    borderRadius: radius.md,
    padding: spacing.md,
    marginVertical: spacing.md,
    alignSelf: 'stretch',
  },
  mailTitle: { ...typography.bodyStrong, color: '#1e3a8a' },
  mailText: { ...typography.caption, color: '#1d4ed8', marginTop: 2 },
  sentBox: {
    backgroundColor: '#f0fdf4',
    borderWidth: 1,
    borderColor: '#bbf7d0',
    borderRadius: radius.md,
    padding: spacing.md,
    marginBottom: spacing.md,
  },
  sentText: { ...typography.body, color: '#15803d', textAlign: 'center' },
  dividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    marginBottom: spacing.md,
  },
  dividerLine: { flex: 1, height: 1, backgroundColor: colors.border },
  dividerText: { ...typography.micro, color: colors.textMuted, textTransform: 'uppercase' },
  socialRow: { flexDirection: 'row' },
  geoNote: { ...typography.caption, color: colors.textMuted, marginTop: spacing.sm, marginBottom: spacing.xs },
  geoButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: spacing.xs,
    marginBottom: spacing.xs,
    alignSelf: 'flex-start',
  },
  geoRow: { flexDirection: 'row' },
  geoCaptured: { ...typography.caption, color: colors.textMuted, marginBottom: spacing.sm },
  footnote: { ...typography.caption, color: colors.textMuted, textAlign: 'center', marginTop: spacing.sm },
  meterRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginBottom: spacing.xs },
  meterTrack: {
    flex: 1,
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.border,
    overflow: 'hidden',
  },
  meterFill: { height: '100%', borderRadius: 4 },
  meterLabel: { ...typography.caption, fontWeight: '600' },
  reqRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  reqMark: { width: 12, textAlign: 'center', fontSize: 10 },
  reqText: { ...typography.caption },
  selectField: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  selectText: { ...typography.body, color: colors.text, flex: 1 },
  selectBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  selectSheet: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    padding: spacing.md,
    maxHeight: '70%',
  },
  selectOption: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  selectOptionText: { ...typography.body, color: colors.text },
});
