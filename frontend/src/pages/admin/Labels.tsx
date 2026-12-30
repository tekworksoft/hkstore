import { useQuery } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { Barcode, QrCode } from '@/components/admin/Codes';
import { Button } from '@/components/ui/Button';
import { Checkbox, SelectField } from '@/components/ui/Field';
import { Alert, PageLoader } from '@/components/ui/Feedback';
import { Icon } from '@/components/ui/Icon';
import { api } from '@/lib/api';
import { money } from '@/lib/format';
import { storefrontUrl, useActiveStore } from '@/lib/tenant';
import { useStore } from '@/providers/StoreProvider';
import { AdminPageHead } from './shared';

interface Product { id: string; title: string; slug: string; price: number; variants: { id: string; sku: string; title: string; barcode: string | null; price: number | null; stock: number; is_active: boolean }[] }

export function Labels() {
  const [params] = useSearchParams();
  const ids = useMemo(() => (params.get('ids') ?? '').split(',').filter((id) => /^[0-9a-f-]{36}$/.test(id)).slice(0, 80), [params]);
  const slug = useActiveStore();
  const { settings } = useStore();
  const [size, setSize] = useState<'sheet' | 'roll'>('sheet');
  const [copies, setCopies] = useState<'one' | 'stock'>('one');
  const [showQr, setShowQr] = useState(true);
  const [showPrice, setShowPrice] = useState(true);
  const { data, isPending, error } = useQuery({
    queryKey: ['admin', 'labels', ids],
    queryFn: () => Promise.all(ids.map((id) => api<Product>(`/admin/products/${id}`))),
    enabled: ids.length > 0,
  });
  const base = slug ? storefrontUrl(slug) : '';
  const labels = (data ?? []).flatMap((p) => p.variants.filter((v) => v.is_active).flatMap((v) => Array.from({ length: copies === 'stock' ? Math.min(Math.max(v.stock, 0), 200) : 1 }, (_, i) => ({ key: `${v.id}-${i}`, product: p, variant: v }))));

  if (!ids.length) return <Alert kind="info">Choose products on the <Link to="/admin/products">Products</Link> page, then pick Print labels.</Alert>;
  if (isPending) return <PageLoader />;
  if (error) return <Alert kind="danger">{(error as Error).message}</Alert>;
  return (
    <>
      <div className="no-print">
        <AdminPageHead
          title="Print labels"
          back={<Link to="/admin/products" className="small cluster" style={{ textDecoration: 'none' }}><Icon name="chevronLeft" size={16} />Products</Link>}
          description={`${labels.length} label${labels.length === 1 ? '' : 's'} for ${data?.length ?? 0} product${data?.length === 1 ? '' : 's'}. The barcode holds the item's barcode, or its SKU if it has none, so it scans on the Scan page.`}
          actions={<Button icon="download" onClick={() => window.print()} disabled={!labels.length}>Print</Button>}
        />
        <div className="card label-options">
          <SelectField label="Label size" value={size} onChange={(e) => setSize(e.target.value as 'sheet' | 'roll')} options={[{ value: 'sheet', label: 'A4 sheet, 3 × 8 stickers' }, { value: 'roll', label: 'Sticker roll, 50 × 30 mm' }]} />
          <SelectField label="How many" value={copies} onChange={(e) => setCopies(e.target.value as 'one' | 'stock')} options={[{ value: 'one', label: 'One per item' }, { value: 'stock', label: 'One for every piece in stock' }]} />
          <div className="stack" style={{ '--stack-gap': '6px', alignSelf: 'end' } as React.CSSProperties}>
            <Checkbox label="QR code to the product page" checked={showQr} onChange={(e) => setShowQr(e.target.checked)} />
            <Checkbox label="Price" checked={showPrice} onChange={(e) => setShowPrice(e.target.checked)} />
          </div>
        </div>
      </div>
      <div className={`labels labels-${size}`}>
        {labels.map(({ key, product, variant }) => (
          <div key={key} className="label">
            <div className="label-text">
              <span className="label-store">{settings.store.name}</span>
              <strong className="label-title">{product.title}</strong>
              {variant.title !== 'Default' && <span className="label-variant">{variant.title}</span>}
              {showPrice && <strong className="label-price">{money(variant.price ?? product.price)}</strong>}
            </div>
            {showQr && base && <QrCode className="label-qr" value={`${base}/products/${product.slug}`} />}
            <div className="label-code">
              <Barcode value={variant.barcode || variant.sku} height={36} />
              <span className="mono">{variant.barcode || variant.sku}</span>
            </div>
          </div>
        ))}
      </div>
    </>
  );
}
