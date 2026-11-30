import { SelectField, TextField } from '../ui/Field';
import { countries, countryName } from '@/lib/countries';
import { Address } from '@/lib/types';

export const emptyAddress = (country = 'US'): Address => ({ fullName: '', line1: '', line2: '', city: '', region: '', postalCode: '', country, phone: '' });

export function AddressFields({ value, onChange, errors = {} }: { value: Address; onChange: (next: Address) => void; errors?: Partial<Record<keyof Address, string>> }) {
  const set = (key: keyof Address) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => onChange({ ...value, [key]: e.target.value });
  return (
    <div className="form-grid">
      <TextField className="span-all" label="Full name" autoComplete="name" required value={value.fullName} onChange={set('fullName')} error={errors.fullName} />
      <TextField className="span-all" label="Address" autoComplete="address-line1" required value={value.line1} onChange={set('line1')} error={errors.line1} />
      <TextField className="span-all" label="Apartment, suite, etc. (optional)" autoComplete="address-line2" value={value.line2 ?? ''} onChange={set('line2')} />
      <TextField label="City" autoComplete="address-level2" required value={value.city} onChange={set('city')} error={errors.city} />
      <TextField label="State / region" autoComplete="address-level1" value={value.region ?? ''} onChange={set('region')} />
      <TextField label="Postal code" autoComplete="postal-code" value={value.postalCode ?? ''} onChange={set('postalCode')} />
      <SelectField label="Country" autoComplete="country" required value={value.country} onChange={set('country')} options={countries().map((c) => ({ value: c.code, label: c.name }))} />
      <TextField className="span-all" label="Phone (for delivery updates)" type="tel" autoComplete="tel" value={value.phone ?? ''} onChange={set('phone')} error={errors.phone} />
    </div>
  );
}

export function AddressBlock({ address }: { address: Partial<Address> }) {
  const a = address;
  return (
    <address className="address-card">
      <strong>{a.fullName}</strong>
      <span>{a.line1}</span>
      {a.line2 && <span>{a.line2}</span>}
      <span>{[a.city, a.region, a.postalCode].filter(Boolean).join(', ')}</span>
      <span>{countryName(a.country)}</span>
      {a.phone && <span className="muted">{a.phone}</span>}
    </address>
  );
}
