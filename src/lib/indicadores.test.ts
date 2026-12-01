import { describe, expect, it } from 'vitest';
import type { Dados, Lancamento } from '../types';
import { planoDoRamo } from '../data/planos';
import { cascata } from './calc';
import { dozeMeses, ehDivida, indicadores, indicadoresDoMes, mediaDe, parcelasDeDivida } from './indicadores';

const base = (): Dados => ({
  versao: 1,
  empresa: { id: 'e', nome: 'Teste', ramo: 'industria', criadaEm: '2026-01-01' },
  contas: [{ id: 'pj', nome: 'PJ', tipo: 'corrente', saldoInicial: 0, dataSaldoInicial: '2025-01-01', arquivada: false }],
  categorias: planoDoRamo('industria'),
  lancamentos: [],
});
const cat = (d: Dados, nome: string) => d.categorias.find((c) => c.nome === nome)!;
let n = 0;
const l = (p: Partial<Lancamento>): Lancamento => ({
  id: `l${n++}`, tipo: 'saida', valor: 0, data: '2026-11-10', status: 'pago', contaId: 'pj', origem: 'manual', criadoEm: '2026-11-01', ...p,
});

/** Mês com R$ 100 mil de vendas, 50 mil de custos variáveis, 30 mil de fixas, 6 mil de parcelas e 4 mil de retirada. */
const mes = (d: Dados, m: string) => [
  l({ tipo: 'entrada', valor: 10_000_000, data: `${m}-05`, categoriaId: cat(d, 'Venda de produtos').id }),
  l({ valor: 5_000_000, data: `${m}-06`, categoriaId: cat(d, 'Matéria-prima').id }),
  l({ valor: 3_000_000, data: `${m}-07`, categoriaId: cat(d, 'Aluguel e condomínio').id }),
  l({ valor: 400_000, data: `${m}-08`, categoriaId: cat(d, 'Parcelas de empréstimos').id }),
  l({ valor: 200_000, data: `${m}-08`, categoriaId: cat(d, 'Parcelamento de impostos (REFIS)').id }),
  l({ valor: 400_000, data: `${m}-09`, categoriaId: cat(d, 'Retiradas dos sócios').id }),
];

describe('dívidas', () => {
  it('parcelas de empréstimos e REFIS vêm marcadas; retiradas e entradas não', () => {
    const d = base();
    expect(ehDivida(cat(d, 'Parcelas de empréstimos'))).toBe(true);
    expect(ehDivida(cat(d, 'Parcelamento de impostos (REFIS)'))).toBe(true);
    expect(ehDivida(cat(d, 'Retiradas dos sócios'))).toBe(false);
    expect(ehDivida(cat(d, 'Distribuição de lucros'))).toBe(false);
    expect(ehDivida(cat(d, 'Empréstimos recebidos'))).toBe(false);
    expect(ehDivida(cat(d, 'Aluguel e condomínio'))).toBe(false);
  });
  it('a marcação feita pela pessoa vale mais que o nome', () => {
    const d = base();
    expect(ehDivida({ ...cat(d, 'Parcelas de empréstimos'), divida: false })).toBe(false);
    expect(ehDivida({ ...cat(d, 'Retiradas dos sócios'), divida: true })).toBe(true);
    // Despesa fixa nunca conta como dívida (já está no resultado operacional).
    expect(ehDivida({ ...cat(d, 'Aluguel e condomínio'), divida: true })).toBe(false);
  });
  it('soma as parcelas do mês, inclusive de subcategorias', () => {
    const d = base();
    const emp = cat(d, 'Parcelas de empréstimos');
    d.categorias.push({ ...emp, id: 'sub', nome: 'Financiamento torno', paiId: emp.id });
    d.lancamentos = [...mes(d, '2026-11'), l({ valor: 100_000, categoriaId: 'sub' }), l({ valor: 50_000, status: 'previsto', categoriaId: emp.id })];
    expect(parcelasDeDivida(cascata(d, '2026-11', '2026-11-30'))).toEqual([700_000, 50_000]);
  });
});

describe('indicadores', () => {
  it('calcula os cinco indicadores do mês', () => {
    const d = base();
    d.lancamentos = mes(d, '2026-11');
    const i = indicadoresDoMes(cascata(d, '2026-11', '2026-11-30'));
    expect(i.margem).toBe(5_000_000);
    expect(i.margemPct).toBeCloseTo(50);
    expect(i.operacional).toBe(2_000_000);
    expect(i.dividas).toBe(600_000);
    expect(i.sobra).toBe(1_400_000);
    expect(i.sobraPct).toBeCloseTo(14);
    expect(i.sobraFaixa).toBe('ok');
    expect(i.pesoDividas).toBeCloseTo(30);
    expect(i.pesoFaixa).toBe('ok');
    // R$ 30 mil de fixas com margem de 50% => precisa faturar R$ 60 mil.
    expect(i.equilibrio).toBe(6_000_000);
  });
  it('faixas de alerta e casos sem base', () => {
    expect(indicadores(10_000, 5_000, 4_000, 450).pesoFaixa).toBe('alto');
    expect(indicadores(10_000, 5_000, 4_000, 350).pesoFaixa).toBe('atencao');
    expect(indicadores(10_000, 5_000, 6_000, 100)).toMatchObject({ pesoDividas: null, pesoFaixa: 'alto', sobraFaixa: 'alto' });
    expect(indicadores(10_000, 5_000, 6_000, 0).pesoFaixa).toBe('ok');
    expect(indicadores(0, 0, 3_000, 0)).toMatchObject({ margemPct: null, sobraPct: null, equilibrio: null });
    expect(indicadores(10_000, 12_000, 3_000, 0).equilibrio).toBeNull();
  });
});

describe('últimos 12 meses', () => {
  it('soma por categoria e tira a média só dos meses com lançamentos', () => {
    const d = base();
    d.lancamentos = [...mes(d, '2026-09'), ...mes(d, '2026-10'), ...mes(d, '2026-11'), l({ valor: 300_000, data: '2026-10-15', categoriaId: cat(d, 'Energia').id })];
    const r = dozeMeses(d, '2026-11', 12, '2026-11-30');
    expect(r.meses[0]).toBe('2025-12');
    expect(r.meses[11]).toBe('2026-11');
    expect(r.n).toBe(3);
    expect(r.blocos.entradas.total).toBe(30_000_000);
    expect(mediaDe(r, r.blocos.entradas.total)).toBe(10_000_000);
    const energia = r.blocos.despesas_fixas.linhas.find((x) => x.categoria.nome === 'Energia')!;
    expect(energia.total).toBe(300_000);
    expect(energia.meses[10]).toBe(300_000);
    expect(mediaDe(r, energia.total)).toBe(100_000);
    expect(r.resultados.operacional[11]).toBe(2_000_000);
    expect(r.dividas.slice(9)).toEqual([600_000, 600_000, 600_000]);
    expect(r.media.fixas).toBe(3_100_000);
    expect(r.media.dividas).toBe(600_000);
    expect(r.porMes[11].sobraPct).toBeCloseTo(14);
    // Categorias sem nenhum valor no período não aparecem.
    expect(r.blocos.investimentos.linhas).toHaveLength(0);
  });
  it('não conta previstos', () => {
    const d = base();
    d.lancamentos = [l({ tipo: 'entrada', valor: 1_000, status: 'previsto', categoriaId: cat(d, 'Venda de produtos').id })];
    const r = dozeMeses(d, '2026-11', 12, '2026-11-30');
    expect(r.n).toBe(0);
    expect(r.blocos.entradas.total).toBe(0);
  });
});
