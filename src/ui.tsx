import React from 'react';
import { View, Text, TextInput, TouchableOpacity, StyleSheet } from 'react-native';
import { ThemeColors } from './types';

export type { ThemeColors };

export function getTheme(mode: 'light' | 'dark'): ThemeColors {
  if (mode === 'light') {
    return {
      bg: '#F8FAFC',
      card: '#FFFFFF',
      card2: '#F1F5F9',
      border: '#E2E8F0',
      text: '#0F172A',
      muted: '#64748B',
      accent: '#0369A1',
      accent2: '#2563EB',
      input: '#FFFFFF',
      green: '#059669',
      amber: '#D97706',
      red: '#DC2626',
      chip: '#E2E8F0',
      onAccent: '#FFFFFF',
    };
  }
  return {
    bg: '#0F172A',
    card: '#1E293B',
    card2: '#334155',
    border: '#475569',
    text: '#F1F5F9',
    muted: '#94A3B8',
    accent: '#06B6D4',
    accent2: '#3B82F6',
    input: '#1E293B',
    green: '#34D399',
    amber: '#FBBF24',
    red: '#F87171',
    chip: '#334155',
    onAccent: '#0F172A',
  };
}

export interface BtnProps {
  title: string;
  onPress: () => void;
  T: ThemeColors;
  variant?: 'primary' | 'blue' | 'outline' | 'ghost' | 'danger';
  style?: import('react-native').ViewStyle;
  disabled?: boolean;
}

export function Btn({ title, onPress, T, variant = 'primary', style, disabled }: BtnProps) {
  const v = variant;
  const bg = v === 'primary' ? T.accent : v === 'blue' ? T.accent2 : v === 'danger' ? T.red : 'transparent';
  const fg = v === 'outline' || v === 'ghost' ? T.text : v === 'primary' ? T.onAccent : '#FFFFFF';
  return (
    <TouchableOpacity
      onPress={onPress}
      disabled={disabled}
      activeOpacity={0.8}
      style={[
        styles.btn,
        { backgroundColor: bg, borderColor: v === 'outline' ? T.border : bg, opacity: disabled ? 0.5 : 1 },
        style,
      ]}
    >
      <Text style={[styles.btnText, { color: fg }]}>{title}</Text>
    </TouchableOpacity>
  );
}

export interface FieldProps {
  label?: string;
  value: string | number;
  onChangeText: (text: string) => void;
  T: ThemeColors;
  placeholder?: string;
  keyboardType?: 'default' | 'email-address' | 'numeric' | 'phone-pad' | 'numbers-and-punctuation' | 'visible-password' | 'url' | 'decimal-pad';
  multiline?: boolean;
  hint?: string;
}

export function Field({ label, value, onChangeText, T, placeholder, keyboardType, multiline, hint }: FieldProps) {
  return (
    <View style={{ marginBottom: 12 }}>
      {label && (
        <Text style={{ color: T.muted, fontSize: 12, fontWeight: '600', marginBottom: 5, textTransform: 'uppercase', letterSpacing: 0.5 }}>
          {label}
        </Text>
      )}
      <TextInput
        value={value != null ? String(value) : ''}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={T.muted}
        keyboardType={keyboardType}
        multiline={multiline}
        style={[
          styles.input,
          { backgroundColor: T.input, borderColor: T.border, color: T.text },
          multiline && { minHeight: 70, textAlignVertical: 'top' },
        ]}
      />
      {hint && <Text style={{ color: T.muted, fontSize: 11, marginTop: 4 }}>{hint}</Text>}
    </View>
  );
}

export interface ChipOption {
  label: string;
  value: string | number;
}

export interface ChipsProps {
  options: (string | ChipOption)[];
  selected: string | number;
  onSelect: (value: string | number) => void;
  T: ThemeColors;
}

export function Chips({ options, selected, onSelect, T }: ChipsProps) {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 }}>
      {options.map((opt) => {
        const label = typeof opt === 'string' ? opt : opt.label;
        const value = typeof opt === 'string' ? opt : opt.value;
        const active = String(selected) === String(value);
        return (
          <TouchableOpacity
            key={String(value)}
            onPress={() => onSelect(value)}
            style={[
              styles.chip,
              { backgroundColor: active ? T.accent : T.chip, borderColor: active ? T.accent : T.border },
            ]}
          >
            <Text style={{ color: active ? T.onAccent : T.text, fontWeight: active ? '700' : '500', fontSize: 13 }}>
              {label}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

export interface StatusBadgeProps {
  status: 'Paid' | 'Partially Paid' | 'Unpaid';
  T: ThemeColors;
}

export function StatusBadge({ status, T }: StatusBadgeProps) {
  const color = status === 'Paid' ? T.green : status === 'Partially Paid' ? T.amber : T.red;
  return (
    <View style={[styles.badge, { borderColor: color, backgroundColor: color + '22' }]}>
      <Text style={{ color, fontSize: 11, fontWeight: '700' }}>{status}</Text>
    </View>
  );
}

export interface StatCardProps {
  label: string;
  value: string;
  sub?: string;
  T: ThemeColors;
  color?: string;
}

export function StatCard({ label, value, sub, T, color }: StatCardProps) {
  return (
    <View style={[styles.card, { backgroundColor: T.card, borderColor: T.border, flex: 1 }]}>
      <View style={[styles.dot, { backgroundColor: color || T.accent }]} />
      <Text style={{ color: T.muted, fontSize: 11, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.6 }}>
        {label}
      </Text>
      <Text style={{ color: T.text, fontSize: 19, fontWeight: '800', marginTop: 4 }}>{value}</Text>
      {sub && <Text style={{ color: T.muted, fontSize: 11, marginTop: 2 }}>{sub}</Text>}
    </View>
  );
}

export interface BarChartProps {
  data: Array<{ label: string; total: number }>;
  T: ThemeColors;
}

export function BarChart({ data, T }: BarChartProps) {
  const max = Math.max(1, ...data.map((d) => d.total || 0));
  return (
    <View style={[styles.card, { backgroundColor: T.card, borderColor: T.border }]}>
      <Text style={{ color: T.text, fontWeight: '700', marginBottom: 14 }}>Monthly Sales</Text>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', height: 140, gap: 8 }}>
        {data.map((d, i) => (
          <View key={i} style={{ flex: 1, alignItems: 'center', justifyContent: 'flex-end', height: '100%' }}>
            <Text style={{ color: T.muted, fontSize: 9, marginBottom: 4 }}>
              {d.total > 0 ? (d.total >= 100000 ? (d.total / 100000).toFixed(1) + 'L' : d.total >= 1000 ? (d.total / 1000).toFixed(1) + 'k' : String(Math.round(d.total))) : ''}
            </Text>
            <View
              style={{
                width: '70%',
                height: `${Math.max(3, (d.total / max) * 100)}%`,
                backgroundColor: i === data.length - 1 ? T.accent : T.accent2,
                borderRadius: 6,
                opacity: i === data.length - 1 ? 1 : 0.75,
              }}
            />
            <Text style={{ color: T.muted, fontSize: 10, marginTop: 6 }}>{d.label}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

export interface EmptyProps {
  title: string;
  msg?: string;
  T: ThemeColors;
  actionTitle?: string;
  onAction?: () => void;
}

export function Empty({ title, msg, T, actionTitle, onAction }: EmptyProps) {
  return (
    <View style={[styles.card, { backgroundColor: T.card, borderColor: T.border, alignItems: 'center', paddingVertical: 28 }]}>
      <Text style={{ fontSize: 32 }}>DOC</Text>
      <Text style={{ color: T.text, fontWeight: '700', fontSize: 16, marginTop: 8 }}>{title}</Text>
      {msg && <Text style={{ color: T.muted, textAlign: 'center', marginTop: 4, paddingHorizontal: 16 }}>{msg}</Text>}
      {actionTitle && onAction && (
        <Btn title={actionTitle} onPress={onAction} T={T} style={{ marginTop: 14, paddingHorizontal: 20 }} />
      )}
    </View>
  );
}

export interface ScreenHeaderProps {
  title: string;
  subtitle?: string;
  T: ThemeColors;
  onBack?: () => void;
}

export function ScreenHeader({ title, subtitle, T, onBack }: ScreenHeaderProps) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 14 }}>
      {onBack && (
        <TouchableOpacity onPress={onBack} style={[styles.backBtn, { backgroundColor: T.card, borderColor: T.border }]}>
          <Text style={{ color: T.text, fontSize: 16, fontWeight: '700' }}>\u2039</Text>
        </TouchableOpacity>
      )}
      <View style={{ flex: 1 }}>
        <Text style={{ color: T.text, fontSize: 22, fontWeight: '800' }}>{title}</Text>
        {subtitle && <Text style={{ color: T.muted, fontSize: 13, marginTop: 1 }}>{subtitle}</Text>}
      </View>
    </View>
  );
}

export interface RowProps {
  label: string;
  value: string | number;
  T: ThemeColors;
  bold?: boolean;
  color?: string;
}

export function Row({ label, value, T, bold, color }: RowProps) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 5 }}>
      <Text style={{ color: T.muted, fontSize: 13 }}>{label}</Text>
      <Text style={{ color: color || T.text, fontSize: 13, fontWeight: bold ? '800' : '600' }}>{value}</Text>
    </View>
  );
}

export { inr } from './store';

const styles = StyleSheet.create({
  btn: { borderWidth: 1, borderRadius: 12, paddingVertical: 12, paddingHorizontal: 14, alignItems: 'center', justifyContent: 'center' },
  btnText: { fontSize: 14, fontWeight: '700' },
  input: { borderWidth: 1, borderRadius: 12, paddingHorizontal: 13, paddingVertical: 11, fontSize: 15 },
  chip: { borderWidth: 1, borderRadius: 20, paddingHorizontal: 13, paddingVertical: 7 },
  badge: { borderWidth: 1, borderRadius: 16, paddingHorizontal: 9, paddingVertical: 3, alignSelf: 'flex-start' },
  card: { borderWidth: 1, borderRadius: 16, padding: 14, marginBottom: 12 },
  dot: { width: 8, height: 8, borderRadius: 4, marginBottom: 8 },
  backBtn: { width: 36, height: 36, borderRadius: 10, borderWidth: 1, alignItems: 'center', justifyContent: 'center', marginRight: 12 },
});