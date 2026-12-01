import type { Bloco, Categoria, Dados } from '../types';
import { cascata, type Cascata, type LinhaCategoria } from './calc';
import { hoje, somaMesesMes } from './format';

/*
 * Indicadores de saúde da empresa (perfil empresa) e o relatório dos últimos 12 meses.
 * Tudo em regime de caixa: usa os mesmos números do relatório do mês.
 */

const DIVIDA_PADRAO = /parcelas? de empr[eé]stimo|refis|parcelamento de impostos/i;

/**
 * Se a categoria conta como parcela de dívida (empréstimos, financiamentos, REFIS).
 * Só vale para saídas de "Outras movimentações": as despesas fixas já entram no resultado operacional.
 * Sem marcação feita pela pessoa, vêm marcadas "Parcelas de empréstimos" e "Parcelamento de impostos (REFIS)".
 */
export function ehDivida(c: Categoria): boolean {
  if (c.bloco !== 'outras' || c.sentido !== 'saida') return false;
  return c.divida ?? DIVIDA_PADRAO.test(c.nome);
}

/** Parcelas de dívida do mês a partir do relatório: [realizado, previsto em aberto], em valores positivos. */
export function parcelasDeDivida(c: Cascata): [number, number] {
  let real = 0;
  let prev = 0;
  for (const l of c.blocos.outras.linhas) {
    if (!ehDivida(l.categoria)) continue;
    // Em "outras" as saídas vêm negativas.
    real -= l.realizado;
    prev -= l.previsto;
  }
  return [real, prev];
}

export type Faixa = 'ok' | 'atencao' | 'alto';

export interface Indicadores {
  entradas: number;
  custosVariaveis: number;
  fixas: number;
  dividas: number;
  margem: number;
  /** Margem de contribuição em % das entradas (null sem entradas). */
  margemPct: number | null;
  operacional: number;
  /** Resultado operacional menos parcelas de dívida. */
  sobra: number;
  /** Sobra em % das entradas (a "margem líquida"). */
  sobraPct: number | null;
  sobraFaixa: Faixa | null;
  /** Quanto do resultado operacional vai para as parcelas (null quando não há resultado positivo). */
  pesoDividas: number | null;
  pesoFaixa: Faixa | null;
  /** Faturamento mínimo para cobrir as despesas fixas (null quando a margem não é positiva). */
  equilibrio: number | null;
}

/** Calcula os indicadores a partir dos totais de um período (um mês ou a média de vários). */
export function indicadores(entradas: number, custosVariaveis: number, fixas: number, dividas: number): Indicadores {
  const margem = entradas - custosVariaveis;
  const operacional = margem - fixas;
  const sobra = operacional - dividas;
  const margemPct = entradas > 0 ? (margem / entradas) * 100 : null;
  const sobraPct = entradas > 0 ? (sobra / entradas) * 100 : null;
  const pesoDividas = operacional > 0 ? (dividas / operacional) * 100 : null;
  return {
    entradas,
    custosVariaveis,
    fixas,
    dividas,
    margem,
    margemPct,
    operacional,
    sobra,
    sobraPct,
    // Referência do texto: margem líquida saudável entre 8% e 15% em pequenas indústrias.
    sobraFaixa: sobraPct === null ? null : sobraPct >= 8 ? 'ok' : sobraPct >= 0 ? 'atencao' : 'alto',
    pesoDividas,
    // Até 30% do resultado operacional é tranquilo; de 30% a 40% pede atenção; acima disso aperta o caixa.
    pesoFaixa: dividas <= 0 ? 'ok' : pesoDividas === null ? 'alto' : pesoDividas <= 30 ? 'ok' : pesoDividas <= 40 ? 'atencao' : 'alto',
    equilibrio: fixas > 0 && margem > 0 && entradas > 0 ? Math.round(fixas / (margem / entradas)) : null,
  };
}

/** Indicadores de um mês do relatório. Com `comPrevistos`, soma o que ainda falta pagar e receber. */
export function indicadoresDoMes(c: Cascata, comPrevistos = false): Indicadores {
  const v = (x: [number, number] | { realizado: number; previsto: number }) =>
    Array.isArray(x) ? x[0] + (comPrevistos ? x[1] : 0) : x.realizado + (comPrevistos ? x.previsto : 0);
  return indicadores(v(c.blocos.entradas), v(c.blocos.custos_variaveis), v(c.blocos.despesas_fixas), v(parcelasDeDivida(c)));
}

// ---------- Últimos 12 meses ----------

export interface Linha12 {
  categoria: Categoria;
  /** Valor realizado em cada mês, na mesma ordem de `Doze.meses`. */
  meses: number[];
  total: number;
  subs?: Linha12[];
}

export interface Bloco12 {
  bloco: Bloco;
  meses: number[];
  total: number;
  linhas: Linha12[];
}

export type Resultado12 = 'margem' | 'operacional' | 'aposInvestimentos' | 'variacao';

export interface Doze {
  /** Meses AAAA-MM, do mais antigo ao `fimMes`. */
  meses: string[];
  /** Se o mês tem algum lançamento realizado (com categoria). */
  comDados: boolean[];
  /** Quantos meses têm lançamentos: é o divisor da média. */
  n: number;
  blocos: Record<Bloco, Bloco12>;
  resultados: Record<Resultado12, number[]>;
  /** Parcelas de dívida por mês. */
  dividas: number[];
  /** Indicadores de cada mês (para ver se sobem ou caem). */
  porMes: Indicadores[];
  /** Indicadores com a média mensal do período. */
  media: Indicadores;
}

const BLOCOS: Bloco[] = ['entradas', 'custos_variaveis', 'despesas_fixas', 'dividas', 'investimentos', 'outras'];

/**
 * Relatório dos `n` meses terminando em `fimMes`, só com o realizado (pago e recebido).
 * A média divide pelos meses que têm lançamentos, para meses antes do começo do uso não puxarem a média para baixo.
 */
export function dozeMeses(dados: Dados, fimMes: string, n = 12, ref = hoje()): Doze {
  const meses = Array.from({ length: n }, (_, i) => somaMesesMes(fimMes, i - (n - 1)));
  const zeros = () => meses.map(() => 0);
  const blocos = {} as Record<Bloco, Bloco12>;
  BLOCOS.forEach((b) => (blocos[b] = { bloco: b, meses: zeros(), total: 0, linhas: [] }));
  const linhas = new Map<string, Linha12>();
  const resultados: Record<Resultado12, number[]> = { margem: zeros(), operacional: zeros(), aposInvestimentos: zeros(), variacao: zeros() };
  const dividas = zeros();
  const comDados = meses.map(() => false);
  const porMes: Indicadores[] = [];

  const somar = (alvo: Linha12, i: number, v: number) => {
    alvo.meses[i] += v;
    alvo.total += v;
  };
  const linhaDe = (l: LinhaCategoria, mapa: Map<string, Linha12>, lista: Linha12[], chave: string) => {
    let x = mapa.get(chave);
    if (!x) {
      x = { categoria: l.categoria, meses: zeros(), total: 0 };
      mapa.set(chave, x);
      lista.push(x);
    }
    return x;
  };

  meses.forEach((mes, i) => {
    const c = cascata(dados, mes, ref);
    for (const b of BLOCOS) {
      const t = c.blocos[b];
      blocos[b].meses[i] += t.realizado;
      blocos[b].total += t.realizado;
      for (const l of t.linhas) {
        if (l.realizado !== 0) comDados[i] = true;
        const linha = linhaDe(l, linhas, blocos[b].linhas, l.categoria.id);
        somar(linha, i, l.realizado);
        if (l.subs) {
          linha.subs ??= [];
          const subMapa = new Map(linha.subs.map((s) => [s.categoria.id + s.categoria.nome, s]));
          for (const s of l.subs) somar(linhaDe(s, subMapa, linha.subs, s.categoria.id + s.categoria.nome), i, s.realizado);
        }
      }
    }
    (Object.keys(resultados) as Resultado12[]).forEach((k) => (resultados[k][i] = c[k][0]));
    dividas[i] = parcelasDeDivida(c)[0];
    porMes.push(indicadoresDoMes(c));
  });

  // Tira linhas que ficaram zeradas no período e ordena como no plano de contas.
  const porOrdem = (a: Linha12, z: Linha12) => a.categoria.ordem - z.categoria.ordem;
  for (const b of BLOCOS) {
    blocos[b].linhas = blocos[b].linhas.filter((l) => l.meses.some((v) => v !== 0)).sort(porOrdem);
    for (const l of blocos[b].linhas) {
      if (!l.subs) continue;
      l.subs = l.subs.filter((s) => s.meses.some((v) => v !== 0)).sort(porOrdem);
      // Detalhe só quando existe ao menos uma subcategoria de verdade.
      if (!l.subs.some((s) => s.categoria.id !== l.categoria.id)) delete l.subs;
    }
  }

  const qtd = comDados.filter(Boolean).length;
  const media = (v: number) => (qtd ? Math.round(v / qtd) : 0);
  const soma = (xs: number[]) => xs.reduce((a, v) => a + v, 0);
  return {
    meses,
    comDados,
    n: qtd,
    blocos,
    resultados,
    dividas,
    porMes,
    media: indicadores(
      media(blocos.entradas.total),
      media(blocos.custos_variaveis.total),
      media(blocos.despesas_fixas.total),
      media(soma(dividas)),
    ),
  };
}

/** Média mensal de um total do período (divide pelos meses com lançamentos). */
export const mediaDe = (d: Doze, total: number) => (d.n ? Math.round(total / d.n) : 0);

/** "12,3%" com uma casa; "–" quando não dá para calcular. */
export function pct1(v: number | null): string {
  if (v === null || !Number.isFinite(v)) return '–';
  return `${v.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`;
}
