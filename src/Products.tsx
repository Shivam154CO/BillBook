import React, { useMemo, useState } from 'react';
import { View, Text, ScrollView, TouchableOpacity, Alert, TextInput } from 'react-native';
import { GST_RATES_VALUES, inr, num, uid } from './store';
import { Btn, Field, Chips, ScreenHeader, Empty, ThemeColors } from './ui';
import { AppData, Product, ScreenName } from './types';

interface ProductListProps {
  data: AppData;
  updateData: (mutator: (draft: AppData) => void) => void;
  T: ThemeColors;
  go: (name: ScreenName, params?: Record<string, unknown>) => void;
}

export function ProductList({ data, updateData, T, go }: ProductListProps) {
  const [q, setQ] = useState('');
  const list = useMemo(() => {
    const query = q.trim().toLowerCase();
    return data.products.filter((p) => !query || p.name.toLowerCase().includes(query)).sort((a, b) => a.name.localeCompare(b.name));
  }, [data.products, q]);

  const del = (p: Product) =>
    Alert.alert('Delete Product?', `Delete "${p.name}"? Existing invoices are not affected.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => updateData((d) => { d.products = d.products.filter((x) => x.id !== p.id); }) },
    ]);

  return (
    <View style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 110 }} showsVerticalScrollIndicator={false}>
        <Text style={{ color: T.text, fontSize: 24, fontWeight: '800' }}>Products & Services</Text>
        <Text style={{ color: T.muted, marginBottom: 12 }}>Tap a product while creating an invoice to auto-fill price + GST.</Text>
        <TextInput
          value={q}
          onChangeText={setQ}
          placeholder="Search products..."
          placeholderTextColor={T.muted}
          style={{ backgroundColor: T.input, borderColor: T.border, borderWidth: 1, borderRadius: 12, paddingHorizontal: 13, paddingVertical: 11, color: T.text, fontSize: 15, marginBottom: 12 }}
        />
        {list.length === 0 ? (
          <Empty
            title="No products yet"
            msg={q ? 'No product matches your search.' : 'Save frequently billed items to speed up invoices.'}
            T={T}
            actionTitle="Add Product"
            onAction={() => go('productForm', {})}
          />
        ) : (
          list.map((p) => (
            <View key={p.id} style={{ backgroundColor: T.card, borderColor: T.border, borderWidth: 1, borderRadius: 16, padding: 14, marginBottom: 10 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <View style={{ flex: 1 }}>
                  <Text style={{ color: T.text, fontWeight: '700', fontSize: 16 }}>{p.name}</Text>
                  {p.desc && <Text style={{ color: T.muted, fontSize: 12, marginTop: 2 }}>{p.desc}</Text>}
                </View>
                <Text style={{ color: T.accent, fontWeight: '800' }}>{inr(p.price)}</Text>
              </View>
              <Text style={{ color: T.muted, fontSize: 12, marginTop: 6 }}>GST {p.gst}%{p.unit ? `  \u2022  per ${p.unit}` : ''}</Text>
              <View style={{ flexDirection: 'row', gap: 8, marginTop: 12, flexWrap: 'wrap' }}>
                <Btn title="Edit" T={T} variant="outline" onPress={() => go('productForm', { productId: p.id })} style={{ flex: 1, minWidth: 100, paddingVertical: 8 }} />
                <Btn title="Delete" T={T} variant="danger" onPress={() => del(p)} style={{ flex: 1, minWidth: 100, paddingVertical: 8 }} />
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
  const [desc, setDesc] = useState(existing?.desc || '');
  const [price, setPrice] = useState(existing ? String(existing.price) : '');
  const [gst, setGst] = useState(existing?.gst ?? data.settings.defaultGst ?? 18);
  const [unit, setUnit] = useState(existing?.unit || '');
  const [error, setError] = useState('');

  const save = () => {
    if (!name.trim()) return setError('Product name is required.');
    if (num(price) < 0) return setError('Price cannot be negative.');
    if (String(price).trim() === '') return setError('Enter a price (use 0 if free).');
    updateData((d) => {
      const payload = { name: name.trim(), desc: desc.trim(), price: Math.round(num(price) * 100) / 100, gst: num(gst), unit: unit.trim() };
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
      <ScreenHeader title={existing ? 'Edit Product' : 'Add Product'} T={T} onBack={() => go('products', {})} />
      {error && (
        <View style={{ backgroundColor: T.red + '22', borderColor: T.red, borderWidth: 1, borderRadius: 12, padding: 12, marginBottom: 12 }}>
          <Text style={{ color: T.red, fontWeight: '700' }}>{error}</Text>
        </View>
      )}
      <View style={{ backgroundColor: T.card, borderColor: T.border, borderWidth: 1, borderRadius: 16, padding: 14 }}>
        <Field label="Product / Service Name *" value={name} onChangeText={setName} T={T} placeholder="e.g. Wheat Flour 10kg" />
        <Field label="Description" value={desc} onChangeText={setDesc} T={T} placeholder="Short description (optional)" multiline />
        <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap' }}>
          <View style={{ flex: 1, minWidth: 140 }}>
            <Field label="Price *" value={price} onChangeText={setPrice} T={T} keyboardType="numeric" placeholder="0" />
          </View>
          <View style={{ flex: 1, minWidth: 140 }}>
            <Field label="Unit" value={unit} onChangeText={setUnit} T={T} placeholder="pc / kg / hour" />
          </View>
        </View>
        <Text style={{ color: T.muted, fontSize: 11, fontWeight: '600', marginBottom: 5 }}>GST %</Text>
        <Chips
          options={GST_RATES_VALUES.map((r) => `${r}%`)}
          selected={`${gst}%`}
          onSelect={(v) => setGst(parseInt(v as string, 10) || 0)}
          T={T}
        />
      </View>
      <Btn title={existing ? 'Save Changes' : 'Add Product'} T={T} onPress={save} style={{ marginTop: 14, paddingVertical: 14 }} />
      <Btn title="Cancel" variant="ghost" T={T} onPress={() => go('products', {})} style={{ marginTop: 6 }} />
    </ScrollView>
  );
}