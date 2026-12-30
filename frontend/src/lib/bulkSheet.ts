import { normaliseImageUrl } from '@/components/ui/ImageUrl';

export interface SheetRow {
  name: string;
  option: string;
  price: string;
  stock: string;
  category: string;
  sku: string;
  barcode: string;
  cost: string;
  image: string;
  description: string;
}

export const COLUMNS: { key: keyof SheetRow; label: string; width: number; required?: boolean; numeric?: boolean; example: string }[] = [
  { key: 'name', label: 'Name', width: 200, required: true, example: 'Lawn suit 3 piece' },
  { key: 'option', label: 'Option', width: 120, example: 'Size: M' },
  { key: 'price', label: 'Price', width: 90, required: true, numeric: true, example: '4500' },
  { key: 'stock', label: 'Stock', width: 70, numeric: true, example: '10' },
  { key: 'category', label: 'Category', width: 130, example: 'Women' },
  { key: 'sku', label: 'SKU', width: 110, example: 'LS-M' },
  { key: 'barcode', label: 'Barcode', width: 130, example: '8964000123451' },
  { key: 'cost', label: 'Cost', width: 80, numeric: true, example: '2900' },
  { key: 'image', label: 'Image link', width: 200, example: 'https://…' },
  { key: 'description', label: 'Description', width: 220, example: 'Soft lawn with embroidery' },
];

export const emptyRow = (): SheetRow => ({ name: '', option: '', price: '', stock: '', category: '', sku: '', barcode: '', cost: '', image: '', description: '' });

export function parsePasted(text: string) {
  const rows = text.replace(/\r\n?/g, '\n').replace(/\n+$/, '').split('\n');
  return rows.map((line) => line.split('\t').map((cell) => cell.trim().replace(/^"(.*)"$/s, '$1')));
}

const num = (v: string) => Number(v.replace(/[,\s]|rs\.?|pkr/gi, ''));

export function rowProblems(row: SheetRow) {
  const problems: string[] = [];
  const any = Object.values(row).some((v) => v.trim());
  if (!any) return problems;
  if (!row.name.trim()) problems.push('Name is missing');
  if (!row.price.trim()) problems.push('Price is missing');
  else if (!Number.isFinite(num(row.price)) || num(row.price) < 0) problems.push('Price must be a number');
  if (row.stock.trim() && (!Number.isInteger(num(row.stock)) || num(row.stock) < 0)) problems.push('Stock must be a whole number');
  if (row.cost.trim() && (!Number.isFinite(num(row.cost)) || num(row.cost) < 0)) problems.push('Cost must be a number');
  if (row.sku.trim() && !/^[A-Za-z0-9._-]{2,64}$/.test(row.sku.trim())) problems.push('SKU can only use letters, numbers and . _ -');
  if (row.barcode.trim() && !/^[A-Za-z0-9._/+-]{3,64}$/.test(row.barcode.trim())) problems.push('Barcode can only use letters, numbers and . _ / + -');
  if (row.image.trim() && !/^https:\/\//i.test(normaliseImageUrl(row.image.trim()))) problems.push('Image link must start with https://');
  return problems;
}

export function handleFor(name: string) {
  return name.toLowerCase().normalize('NFKD').replace(/[^\w\s-]/g, '').trim().replace(/[\s_]+/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '').slice(0, 70) || 'product';
}

function parseOption(raw: string) {
  const text = raw.trim();
  if (!text) return '';
  const pairs = text.split(/[;,/]/).map((part) => part.trim()).filter(Boolean).map((part) => {
    const m = /^([^:=]+)[:=]\s*(.+)$/.exec(part);
    return m ? `${m[1]!.trim()}=${m[2]!.trim()}` : `Option=${part}`;
  });
  return pairs.join(';');
}

function skuFor(handle: string, option: string, index: number) {
  const base = handle.replace(/-/g, '').toUpperCase().slice(0, 10) || 'ITEM';
  const opt = option.replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 8);
  return `${base}-${opt || index + 1}`.slice(0, 64);
}

export function buildImportRows(rows: SheetRow[], active: boolean) {
  const used = new Map<string, number>();
  return rows.map((row) => {
    const handle = handleFor(row.name);
    const index = used.get(handle) ?? 0;
    used.set(handle, index + 1);
    const options = parseOption(row.option);
    const out: Record<string, string> = {
      handle,
      title: row.name.trim(),
      price: String(num(row.price)),
      status: active ? 'active' : 'draft',
      variant_sku: row.sku.trim() || skuFor(handle, row.option, index),
      variant_title: options ? options.split(';').map((p) => p.split('=')[1]).join(' / ') : 'Default',
    };
    if (options) out.variant_options = options;
    if (row.stock.trim()) out.variant_stock = String(num(row.stock));
    if (row.category.trim()) out.category = row.category.trim();
    if (row.barcode.trim()) out.variant_barcode = row.barcode.trim();
    if (row.cost.trim()) out.variant_cost = String(num(row.cost));
    if (row.image.trim()) out.image_url = normaliseImageUrl(row.image.trim());
    if (row.description.trim()) out.description = row.description.trim();
    return out;
  });
}
