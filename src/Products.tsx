import React, { useMemo, useState } from 'react';
import { View, Text, ScrollView, TouchableOpacity, Alert, TextInput } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { inr, num, uid } from './store';
import { Btn, Field, ScreenHeader, Empty, ThemeColors } from './ui';
import { AppData, Product, ScreenName } from './types';

interface ProductListProps {
  data: AppData;
  updateData: (mutator: (draft: AppData) => void) => void;
  T: ThemeColors;
  go: (name: ScreenName, params?: Record<string, unknown>) => void;
}

/** Saved services (stored in the legacy `products` array for backward compatibility). */
export function ProductList({ data, updateData, T, go }: ProductListProps) {
  const [q, setQ] = useState('');
  const list = useMemo(() => {
    const query = q.trim().toLowerCase();
    return data.products.filter((p) => !query || p.name.toLowerCase().includes(query)).sort((a, b) => a.name.localeCompare(b.name));
  }, [data.products, q]);

  const del = (p: Product) =>
    Alert.alert('Delete Service?', `Delete "${p.name}"? Existing invoices are not affected.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => updateData((d) => { d.products = d.products.filter((x) => x.id !== p.id); }) },
    ]);

  return (
    <View style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 110 }} showsVerticalScrollIndicator={false}>
        <Text style={{ color: T.text, fontSize: 18, fontWeight: '800' }}>Services</Text>
        <Text style={{ color: T.muted, marginBottom: 12 }}>Your usual service types</Text>
        <TextInput
          value={q}
          onChangeText={setQ}
          placeholder="Search services..."
          placeholderTextColor={T.muted}
          style={{ backgroundColor: T.input, borderColor: T.border, borderWidth: 1, borderRadius: 12, paddingHorizontal: 13, paddingVertical: 11, color: T.text, fontSize: 15, marginBottom: 12 }}
        />
        {list.length === 0 ? (
          <Empty
            title="No services yet"
            T={T}
            actionTitle="Add Service"
            onAction={() => go('productForm', {})}
          />
        ) : (
          list.map((p) => (
            <View key={p.id} style={{ backgroundColor: T.card, borderColor: T.border, borderWidth: 1, borderRadius: 12, padding: 12, marginBottom: 8 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <Text style={{ color: T.text, fontWeight: '700', fontSize: 15, flex: 1 }}>{p.name}</Text>
                {p.price > 0 ? <Text style={{ color: T.accent, fontWeight: '800' }}>{inr(p.price)}</Text> : null}
              </View>
              <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 6, marginTop: 8 }}>
                <TouchableOpacity onPress={() => go('customerForm', { prefillService: p.name, prefillServicePrice: p.price })} activeOpacity={0.8} style={{ backgroundColor: T.accent + '26', borderRadius: 8, padding: 7 }} accessible accessibilityLabel="Use for Customer">
                  <Ionicons name="person-add-outline" size={17} color={T.accent} />
                </TouchableOpacity>
                <TouchableOpacity onPress={() => go('productForm', { productId: p.id })} activeOpacity={0.8} style={{ backgroundColor: T.chip, borderColor: T.border, borderWidth: 1, borderRadius: 8, padding: 7 }} accessible accessibilityLabel="Edit Service">
                  <Ionicons name="create-outline" size={17} color={T.text} />
                </TouchableOpacity>
                <TouchableOpacity onPress={() => del(p)} activeOpacity={0.8} style={{ backgroundColor: T.red + '26', borderRadius: 8, padding: 7 }} accessible accessibilityLabel="Delete Service">
                  <Ionicons name="trash-outline" size={17} color={T.red} />
                </TouchableOpacity>
              </View>
            </View>
          ))
        )}
      </ScrollView>
      <TouchableOpacity onPress={() => go('productForm', {})} activeOpacity={0.85} style={{ position: 'absolute', right: 16, bottom: 88, backgroundColor: T.accent, borderRadius: 28, width: 56, height: 56, alignItems: 'center', justifyContent: 'center', elevation: 6 }}>
        <Text style={{ color: T.onAccent, fontSize: 28, fontWeight: '300' }}>+</Text>
      </TouchableOpacity>
    </View>
  );
}

export function ProductForm({ data, updateData, T, go, productId }: { data: AppData; updateData: (mutator: (draft: AppData) => void) => void; T: ThemeColors; go: (name: ScreenName, params?: Record<string, unknown>) => void; productId?: string }) {
  const existing = productId ? data.products.find((p) => p.id === productId) : null;
  const [name, setName] = useState(existing?.name || '');
  const [price, setPrice] = useState(existing && existing.price > 0 ? String(existing.price) : '');
  const [error, setError] = useState('');

  const save = () => {
    if (!name.trim()) return setError('Service name/type is required.');
    if (num(price) < 0) return setError('Amount cannot be negative.');
    updateData((d) => {
      const payload = {
        name: name.trim(),
        desc: existing?.desc || '',
        // Price is only a suggestion for this service type; amounts are entered per customer.
        price: Math.round(num(price) * 100) / 100,
        gst: 0,
        unit: '',
      };
      if (existing) {
        const p = d.products.find((x) => x.id === existing.id);
        if (p) Object.assign(p, payload);
      } else {
        d.products.unshift({ id: uid(), ...payload, createdAt: new Date().toISOString() });
      }
    });
    go('products', {});
  };

  return (
    <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }} showsVerticalScrollIndicator={false}>
      <ScreenHeader title={existing ? 'Edit Service' : 'Add Service'} T={T} onBack={() => go('products', {})} />
      {error && (
        <View style={{ backgroundColor: T.red + '22', borderColor: T.red, borderWidth: 1, borderRadius: 12, padding: 12, marginBottom: 12 }}>
          <Text style={{ color: T.red, fontWeight: '700' }}>{error}</Text>
        </View>
      )}
      <View style={{ backgroundColor: T.card, borderColor: T.border, borderWidth: 1, borderRadius: 16, padding: 14 }}>
        <Field label="Service Name*" value={name} onChangeText={setName} T={T} />
        <Field label="Default Amount (Optional)" value={price} onChangeText={setPrice} T={T} keyboardType="decimal-pad" placeholder="0" />
      </View>
      <Btn title={existing ? 'Save Changes' : 'Add Service'} T={T} onPress={save} style={{ marginTop: 14, paddingVertical: 14 }} />
      <Btn title="Cancel" variant="ghost" T={T} onPress={() => go('products', {})} style={{ marginTop: 6 }} />
    </ScrollView>
  );
}
