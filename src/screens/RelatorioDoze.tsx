import { Fragment, useState, type ReactNode } from 'react';
import type { Bloco, Dados } from '../types';
import { blocosDe, ehPessoal, linhasDoRelatorio } from '../data/planos';
import { mediaDe, pct1, type Doze, type Linha12 } from '../lib/indicadores';
import { brl, mesCurto, num, pctDe } from '../lib/format';
import { Icone } from '../components/ui';

const soma = (xs: number[]) => xs.reduce((a, v) => a + v, 0);

/** Tabela dos últimos 12 meses: total, média por mês e, opcional, uma coluna por mês. */
export function TabelaDoze({ dados, d, mesAMes }: { dados: Dados; d: Doze; mesAMes: boolean }) {
  const [abertos, setAbertos] = useState<Set<Bloco>>(new Set());
  const blocos = blocosDe(dados.empresa);
  const pessoal = ehPessoal(dados.empresa);
  const base = d.blocos.entradas.total;
  const nCols = 4 + (mesAMes ? d.meses.length : 0);

  const alternar = (b: Bloco) =>
    setAbertos((s) => {
      const n = new Set(s);
      if (n.has(b)) n.delete(b);
      else n.add(b);
      return n;
    });

  const colunas = (meses: number[], total: number) => (
    <>
      {mesAMes && meses.map((v, i) => <td key={i} className={`num mes ${d.comDados[i] ? '' : 'apagado'}`}>{v ? num(v) : '–'}</td>)}
      <td className="num">{brl(total)}</td>
      <td className="num">{brl(mediaDe(d, total))}</td>
      <td className="num pct">{pctDe(total, base)}</td>
    </>
  );

  const linhaCat = (l: Linha12, sub = false) => (
    <tr key={l.categoria.id + l.categoria.nome} className={`linha-cat ${sub ? 'linha-sub' : ''}`}>
      <th scope="row">{sub ? '↳ ' : ''}{l.categoria.nome}</th>
      {colunas(l.meses, l.total)}
    </tr>
  );

  const linhaBloco = (b: Bloco, operador: string) => {
    const t = d.blocos[b];
    const info = blocos.find((x) => x.id === b)!;
    const aberto = abertos.has(b);
    return (
      <>
        <tr className="linha-bloco">
          <th scope="row">
            <button type="button" onClick={() => alternar(b)} aria-expanded={aberto}>
              <span className="operador" aria-hidden="true">{operador}</span>
              {info.nome}
              <span className={`seta ${aberto ? 'aberta' : ''}`} aria-hidden="true"><Icone nome="seta" tamanho={14} /></span>
            </button>
          </th>
          {colunas(t.meses, t.total)}
        </tr>
        {aberto &&
          (t.linhas.length ? (
            t.linhas.map((l) => (
              <Fragment key={l.categoria.id}>
                {linhaCat(l)}
                {l.subs?.map((x) => linhaCat(x, true))}
              </Fragment>
            ))
          ) : (
            <tr className="linha-cat"><th scope="row" colSpan={nCols} className="apagado">Nada lançado neste bloco no período.</th></tr>
          ))}
      </>
    );
  };

  const resultado = (rotulo: ReactNode, v: number[], forte = false) => (
    <tr className={`linha-resultado ${forte ? 'forte' : ''}`}>
      <th scope="row">{rotulo}</th>
      {colunas(v, soma(v))}
    </tr>
  );

  return (
    <div className="tabela-rolagem">
      <table className={`cascata ${mesAMes ? 'cascata-meses' : ''}`}>
        <thead>
          <tr>
            <th scope="col"><span className="sr">Linha</span></th>
            {mesAMes && d.meses.map((m, i) => <th key={m} scope="col" className={`num mes ${d.comDados[i] ? '' : 'apagado'}`}>{mesCurto(`${m}-01`)}</th>)}
            <th scope="col" className="num">Total</th>
            <th scope="col" className="num">Média/mês</th>
            <th scope="col" className="num pct">{pessoal ? '% da renda' : '% entradas'}</th>
          </tr>
        </thead>
        <tbody>
          {linhasDoRelatorio(dados.empresa).map((x) => (
            <Fragment key={'bloco' in x ? x.bloco : x.resultado}>
              {'bloco' in x ? linhaBloco(x.bloco, x.op) : resultado(x.rotulo, d.resultados[x.resultado], x.forte)}
            </Fragment>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Evolução mês a mês dos indicadores principais (para ver se sobem ou caem). */
export function CartaoEvolucao({ d }: { d: Doze }) {
  const meses = d.meses.map((m, i) => ({ m, i })).filter((x) => d.comDados[x.i]);
  if (!meses.length) return null;
  return (
    <section className="cartao cartao-evolucao" aria-labelledby="t-evolucao">
      <h2 id="t-evolucao">Mês a mês</h2>
      <p className="ajuda">Acompanhe se os números estão subindo ou caindo. Margem e sobra em % das entradas; peso das dívidas em % do resultado operacional. Verde bom, amarelo atenção, vermelho alerta.</p>
      <div className="tabela-rolagem">
        <table className="cascata evolucao">
          <thead>
            <tr>
              <th scope="col">Mês</th>
              <th scope="col" className="num">Margem</th>
              <th scope="col" className="num">Resultado oper.</th>
              <th scope="col" className="num">Sobra</th>
              <th scope="col" className="num">Peso dívidas</th>
            </tr>
          </thead>
          <tbody>
            {meses.map(({ m, i }) => {
              const x = d.porMes[i];
              return (
                <tr key={m}>
                  <th scope="row">{mesCurto(`${m}-01`)}</th>
                  <td className="num">{pct1(x.margemPct)}</td>
                  <td className={`num pct-faixa-${x.operacional >= 0 ? 'ok' : 'alto'}`}>{brl(x.operacional)}</td>
                  <td className={`num ${x.sobraFaixa ? `pct-faixa-${x.sobraFaixa}` : ''}`}>{pct1(x.sobraPct)}</td>
                  <td className={`num pct-faixa-${x.pesoFaixa}`}>{x.dividas <= 0 ? '–' : x.pesoDividas === null ? 'não cobriu' : pct1(x.pesoDividas)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
