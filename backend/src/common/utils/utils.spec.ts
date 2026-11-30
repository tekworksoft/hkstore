import { createHmac } from 'crypto';
import { verifyStripeSignature } from '../../modules/payments/stripe.gateway';
import { parseCsv, toCsv } from './csv';
import { escapeHtml, renderTemplate, slugify } from './text';
import { insertSql, QueryBuilder, updateSql, ident, pickColumns } from '../database/sql';

describe('text utilities', () => {
  it('slugifies unicode titles', () => {
    expect(slugify('  Crème Brûlée — Large Édition! ')).toBe('creme-brulee-large-edition');
  });

  it('escapes html and renders templates with escaped and raw placeholders', () => {
    expect(escapeHtml('<a href="x">&</a>')).toBe('&lt;a href=&quot;x&quot;&gt;&amp;&lt;/a&gt;');
    expect(renderTemplate('Hi {{name}} {{{html}}} {{missing}}', { name: '<b>', html: '<i>ok</i>' })).toBe('Hi &lt;b&gt; <i>ok</i> ');
  });
});

describe('csv', () => {
  it('round-trips quoted values and neutralises formulas', () => {
    const csv = toCsv([{ a: 'plain', b: 'with, comma', c: 'quote "x"', d: '=SUM(A1)' }]);
    const [row] = parseCsv(csv);
    expect(row).toEqual({ a: 'plain', b: 'with, comma', c: 'quote "x"', d: '=SUM(A1)' });
    expect(csv).toContain("'=SUM(A1)");
  });

  it('handles CRLF, BOM and multiline fields', () => {
    const rows = parseCsv('﻿name,notes\r\n"A","line1\nline2"\r\nB,\r\n');
    expect(rows).toEqual([{ name: 'A', notes: 'line1\nline2' }, { name: 'B', notes: '' }]);
  });
});

describe('sql helpers', () => {
  it('rejects unsafe identifiers', () => {
    expect(() => ident('users; drop table x')).toThrow();
    expect(ident('product_variants')).toBe('"product_variants"');
  });

  it('builds parameterised statements from allowed columns only', () => {
    const data = pickColumns({ title: 'A', isFeatured: true, role: 'admin' }, ['title', 'is_featured']);
    expect(data).toEqual({ title: 'A', is_featured: true });
    const [insert, params] = insertSql('products', data);
    expect(insert).toBe('insert into "products" ("title", "is_featured") values ($1, $2) returning *');
    expect(params).toEqual(['A', true]);
    const [update, updateParams] = updateSql('products', 'id-1', { options: { a: 1 } });
    expect(update).toContain('set "options" = $2 where "id" = $1');
    expect(updateParams).toEqual(['id-1', '{"a":1}']);
  });

  it('numbers placeholders across conditions', () => {
    const qb = new QueryBuilder().where('a = ?', 1).whereIf(undefined, 'b = ?').whereIf('x', 'c = ? or d = ?', 'x', 'y');
    expect(qb.whereSql).toBe('where a = $1 and c = $2 or d = $3');
    expect(qb.params).toEqual([1, 'x', 'y']);
  });
});

describe('verifyStripeSignature', () => {
  const secret = 'whsec_test';
  const payload = Buffer.from('{"id":"evt_1"}');
  const sign = (t: number, body = payload) => createHmac('sha256', secret).update(`${t}.`).update(body).digest('hex');

  it('accepts a valid signature within tolerance', () => {
    const t = 1_700_000_000;
    expect(verifyStripeSignature(payload, `t=${t},v1=${sign(t)}`, secret, t + 10)).toBe(true);
  });

  it('rejects tampered payloads, stale timestamps and missing headers', () => {
    const t = 1_700_000_000;
    expect(verifyStripeSignature(Buffer.from('{"id":"evt_2"}'), `t=${t},v1=${sign(t)}`, secret, t)).toBe(false);
    expect(verifyStripeSignature(payload, `t=${t},v1=${sign(t)}`, secret, t + 3600)).toBe(false);
    expect(verifyStripeSignature(payload, undefined, secret, t)).toBe(false);
    expect(verifyStripeSignature(payload, `t=${t},v1=deadbeef`, secret, t)).toBe(false);
  });
});
