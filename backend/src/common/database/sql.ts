const IDENTIFIER = /^[a-z_][a-z0-9_]*$/;

export function ident(name: string) {
  if (!IDENTIFIER.test(name)) throw new Error(`Unsafe identifier: ${name}`);
  return `"${name}"`;
}

export function toSnake(key: string) {
  return key.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`);
}

export function pickColumns(data: object, allowed: readonly string[]) {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(data)) {
    const column = toSnake(key);
    if (value !== undefined && allowed.includes(column)) out[column] = value;
  }
  return out;
}

function serialize(value: unknown) {
  if (value !== null && typeof value === 'object' && !Array.isArray(value) && !(value instanceof Date)) return JSON.stringify(value);
  return value;
}

export function insertSql(table: string, data: Record<string, unknown>, returning = '*'): [string, unknown[]] {
  const columns = Object.keys(data);
  if (!columns.length) throw new Error('Nothing to insert');
  const placeholders = columns.map((_, i) => `$${i + 1}`);
  return [
    `insert into ${ident(table)} (${columns.map(ident).join(', ')}) values (${placeholders.join(', ')}) returning ${returning}`,
    columns.map((c) => serialize(data[c])),
  ];
}

export function updateSql(table: string, id: unknown, data: Record<string, unknown>, idColumn = 'id', returning = '*'): [string, unknown[]] {
  const columns = Object.keys(data);
  if (!columns.length) return [`select ${returning} from ${ident(table)} where ${ident(idColumn)} = $1`, [id]];
  const sets = columns.map((c, i) => `${ident(c)} = $${i + 2}`);
  return [
    `update ${ident(table)} set ${sets.join(', ')} where ${ident(idColumn)} = $1 returning ${returning}`,
    [id, ...columns.map((c) => serialize(data[c]))],
  ];
}

export class QueryBuilder {
  readonly params: unknown[] = [];
  private readonly conditions: string[] = [];

  param(value: unknown) {
    this.params.push(value);
    return `$${this.params.length}`;
  }

  where(condition: string, ...values: unknown[]) {
    let index = 0;
    this.conditions.push(condition.replace(/\?/g, () => this.param(values[index++])));
    return this;
  }

  whereIf(value: unknown, condition: string, ...values: unknown[]) {
    if (value !== undefined && value !== null && value !== '') this.where(condition, ...(values.length ? values : [value]));
    return this;
  }

  get whereSql() {
    return this.conditions.length ? `where ${this.conditions.join(' and ')}` : '';
  }
}
