import React, { useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/api/supabase';
import { Button } from '@/components/Button';
import { useToast } from '@/components/Toast';
import { colors, radius, spacing, typography } from '@/theme';

const DEPARTMENTS = [
  'Business Development',
  'Sales',
  'Marketing',
  'Operations',
  'Partnerships',
  'Strategy',
  'Customer Success',
  'Other',
];

// Web parity: views/bizdev/Register.tsx — invitation-gated account creation.
// Validates ?token= against bizdev_invitations, then calls the
// register-bizdev edge function to create the user with a confirmed email.
export default function BizDevRegisterScreen() {
  const { token } = useLocalSearchParams<{ token?: string }>();
  const { show } = useToast();
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [department, setDepartment] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [departmentOpen, setDepartmentOpen] = useState(false);

  const invitationQuery = useQuery({
    queryKey: ['bizdev-invitation', token],
    enabled: !!token,
    retry: false,
    queryFn: async () => {
      if (!token) throw new Error('No invitation token provided');
      const { data, error } = await supabase
        .from('bizdev_invitations')
        .select('*')
        .eq('invitation_token', token)
        .single();
      if (error) throw new Error('Invalid invitation token');
      if (data.status === 'accepted')
        throw new Error('This invitation has already been used. Please log in with your credentials.');
      if (data.status === 'cancelled')
        throw new Error('This invitation has been cancelled. Please contact the administrator.');
      if (data.status !== 'pending')
        throw new Error(`This invitation has been ${data.status}`);
      if (new Date(data.expires_at) < new Date())
        throw new Error('This invitation has expired. Please request a new invitation from the administrator.');
      return data;
    },
  });

  const invitation = invitationQuery.data;
  const validationError = invitationQuery.error;

  const handleSubmit = async () => {
    if (!invitation) {
      show('error', 'Invalid invitation');
      return;
    }
    if (password !== confirmPassword) {
      show('error', 'Passwords do not match');
      return;
    }
    if (password.length < 8) {
      show('error', 'Password must be at least 8 characters');
      return;
    }
    const hasUpper = /[A-Z]/.test(password);
    const hasLower = /[a-z]/.test(password);
    const hasNumber = /[0-9]/.test(password);
    const hasSpecial = /[^A-Za-z0-9]/.test(password);
    if (!hasUpper || !hasLower || !hasNumber || !hasSpecial) {
      show('error', 'Password must include uppercase, lowercase, number, and special character');
      return;
    }

    setSubmitting(true);
    try {
      const { data, error } = await supabase.functions.invoke('register-bizdev', {
        body: {
          token,
          password,
          fullName,
          phone,
          department,
        },
      });
      if (error) throw new Error(error.message || 'Failed to create account');
      if (data?.error) throw new Error(data.error);

      try {
        await supabase.functions.invoke('send-welcome-email', {
          body: {
            email: invitation.email,
            fullName,
            userType: 'business_developer',
          },
        });
      } catch {
        // Welcome email is non-blocking (matches web).
      }

      show('success', 'Account created successfully! You can now log in.');
      router.replace('/(auth)/sign-in' as any);
    } catch (e: any) {
      show('error', e?.message || 'Failed to create account');
    } finally {
      setSubmitting(false);
    }
  };

  const renderErrorCard = (
    icon: React.ReactNode,
    title: string,
    message: string,
    showLogin?: boolean,
  ) => (
    <View style={styles.center}>
      <View style={styles.iconCircleDanger}>{icon}</View>
      <Text style={styles.errorTitle}>{title}</Text>
      <Text style={styles.errorMessage}>{message}</Text>
      <View style={styles.errorButtons}>
        <Button title="Go to Homepage" variant="outline" onPress={() => router.replace('/')} />
        {showLogin && (
          <Button title="Go to Login" onPress={() => router.replace('/(auth)/sign-in' as any)} />
        )}
      </View>
    </View>
  );

  if (!token) {
    return (
      <View style={styles.screen}>
        <Stack.Screen options={{ title: 'BizDev Registration' }} />
        {renderErrorCard(
          <Ionicons name="close-circle" size={28} color={colors.destructive} />,
          'Invalid Link',
          'No invitation token was provided. Please use the link from your invitation email.',
        )}
      </View>
    );
  }

  if (invitationQuery.isLoading) {
    return (
      <View style={styles.screen}>
        <Stack.Screen options={{ title: 'BizDev Registration' }} />
        <View style={styles.center}>
          <View style={styles.iconCircleInfo}>
            <ActivityIndicator size="large" color={colors.info} />
          </View>
          <Text style={styles.title}>Validating Invitation</Text>
          <Text style={styles.errorMessage}>Please wait while we verify your invitation...</Text>
        </View>
      </View>
    );
  }

  if (validationError || !invitation) {
    const msg = (validationError as Error)?.message || 'This invitation is no longer valid.';
    return (
      <View style={styles.screen}>
        <Stack.Screen options={{ title: 'BizDev Registration' }} />
        {renderErrorCard(
          <Ionicons name="alert-circle" size={28} color={colors.destructive} />,
          'Invalid Invitation',
          msg,
          msg.includes('already been used'),
        )}
      </View>
    );
  }

  const passwordChecks = [
    { ok: password.length >= 8, label: 'At least 8 characters' },
    { ok: /[A-Z]/.test(password) && /[a-z]/.test(password), label: 'Upper & lowercase letters' },
    { ok: /[0-9]/.test(password), label: 'A number' },
    { ok: /[^A-Za-z0-9]/.test(password), label: 'A special character' },
  ];

  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <Stack.Screen options={{ title: 'BizDev Registration' }} />
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.iconCircleSuccess}>
          <Ionicons name="checkmark-circle" size={28} color={colors.success} />
        </View>
        <Text style={styles.title}>Complete Your Registration</Text>
        <Text style={styles.subtitle}>
          You&apos;ve been invited as a Business Developer. Complete your profile to get started.
        </Text>

        <View style={styles.card}>
          <Text style={styles.label}>Email</Text>
          <View style={[styles.input, styles.disabledInput]}>
            <Text style={styles.disabledText}>{invitation.email}</Text>
          </View>

          <Text style={styles.label}>Full Name *</Text>
          <TextInput
            style={styles.input}
            placeholder="John Doe"
            placeholderTextColor={colors.textFaint}
            value={fullName}
            onChangeText={setFullName}
            autoCapitalize="words"
          />

          <Text style={styles.label}>Phone Number</Text>
          <TextInput
            style={styles.input}
            placeholder="+234 800 000 0000"
            placeholderTextColor={colors.textFaint}
            value={phone}
            onChangeText={setPhone}
            keyboardType="phone-pad"
          />

          <Text style={styles.label}>Department</Text>
          <Pressable style={styles.input} onPress={() => setDepartmentOpen((v) => !v)}>
            <Text style={department ? styles.selectValue : styles.selectPlaceholder}>
              {department || 'Select department'}
            </Text>
            <Ionicons
              name={departmentOpen ? 'chevron-up' : 'chevron-down'}
              size={16}
              color={colors.textFaint}
            />
          </Pressable>
          {departmentOpen && (
            <View style={styles.dropdown}>
              {DEPARTMENTS.map((dept) => (
                <Pressable
                  key={dept}
                  style={styles.dropdownItem}
                  onPress={() => {
                    setDepartment(dept);
                    setDepartmentOpen(false);
                  }}
                >
                  <Text style={styles.dropdownText}>{dept}</Text>
                </Pressable>
              ))}
            </View>
          )}

          <Text style={styles.label}>Password *</Text>
          <View style={styles.passwordRow}>
            <TextInput
              style={[styles.input, styles.passwordInput]}
              placeholder="Minimum 8 characters"
              placeholderTextColor={colors.textFaint}
              value={password}
              onChangeText={setPassword}
              secureTextEntry={!showPassword}
            />
            <Pressable onPress={() => setShowPassword((v) => !v)} hitSlop={8} style={styles.eye}>
              <Ionicons name={showPassword ? 'eye-off-outline' : 'eye-outline'} size={18} color={colors.textMuted} />
            </Pressable>
          </View>
          {password.length > 0 && (
            <View style={styles.strengthList}>
              {passwordChecks.map((c) => (
                <View key={c.label} style={styles.strengthRow}>
                  <Ionicons
                    name={c.ok ? 'checkmark-circle' : 'ellipse-outline'}
                    size={14}
                    color={c.ok ? colors.success : colors.textFaint}
                  />
                  <Text style={[styles.strengthText, c.ok && styles.strengthOk]}>{c.label}</Text>
                </View>
              ))}
            </View>
          )}

          <Text style={styles.label}>Confirm Password *</Text>
          <View style={styles.passwordRow}>
            <TextInput
              style={[styles.input, styles.passwordInput]}
              placeholder="Confirm your password"
              placeholderTextColor={colors.textFaint}
              value={confirmPassword}
              onChangeText={setConfirmPassword}
              secureTextEntry={!showConfirmPassword}
            />
            <Pressable onPress={() => setShowConfirmPassword((v) => !v)} hitSlop={8} style={styles.eye}>
              <Ionicons
                name={showConfirmPassword ? 'eye-off-outline' : 'eye-outline'}
                size={18}
                color={colors.textMuted}
              />
            </Pressable>
          </View>

          <View style={{ marginTop: spacing.lg }}>
            <Button
              title={submitting ? 'Creating Account...' : 'Create Account'}
              onPress={handleSubmit}
              disabled={submitting || !fullName.trim() || !password}
            />
          </View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.md, paddingBottom: spacing.xl },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.lg },
  iconCircleDanger: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: colors.destructive + '15',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.md,
  },
  iconCircleInfo: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: colors.info + '15',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.md,
  },
  iconCircleSuccess: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: colors.success + '15',
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
    marginBottom: spacing.md,
    marginTop: spacing.lg,
  },
  title: { ...typography.h2, color: colors.text, textAlign: 'center' },
  subtitle: {
    ...typography.body,
    color: colors.textMuted,
    textAlign: 'center',
    marginTop: spacing.xs,
    marginBottom: spacing.lg,
  },
  errorTitle: { ...typography.h3, color: colors.destructive, textAlign: 'center' },
  errorMessage: {
    ...typography.body,
    color: colors.textMuted,
    textAlign: 'center',
    marginTop: spacing.xs,
  },
  errorButtons: { marginTop: spacing.lg, gap: spacing.sm, alignSelf: 'stretch' },
  card: {
    backgroundColor: colors.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
  },
  label: { ...typography.caption, color: colors.textMuted, marginTop: spacing.md, marginBottom: 4 },
  input: {
    ...typography.body,
    color: colors.text,
    backgroundColor: colors.background,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  disabledInput: { backgroundColor: colors.surfaceAlt },
  disabledText: { ...typography.body, color: colors.textMuted },
  selectValue: { ...typography.body, color: colors.text },
  selectPlaceholder: { ...typography.body, color: colors.textFaint },
  dropdown: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    marginTop: 4,
    overflow: 'hidden',
  },
  dropdownItem: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  dropdownText: { ...typography.body, color: colors.text },
  passwordRow: { position: 'relative' },
  passwordInput: { paddingRight: 40 },
  eye: { position: 'absolute', right: spacing.md, top: 0, bottom: 0, justifyContent: 'center' },
  strengthList: { marginTop: spacing.sm, gap: 4 },
  strengthRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  strengthText: { ...typography.caption, color: colors.textFaint },
  strengthOk: { color: colors.success },
});
