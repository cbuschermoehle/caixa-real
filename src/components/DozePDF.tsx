import { Fragment } from 'react';
import { createPortal } from 'react-dom';
import type { Bloco, Dados } from '../types';
import { blocosDe, ehPessoal, linhasDoRelatorio } from '../data/planos';
import { mediaDe, pct1, type Doze, type Linha12 } from '../lib/indicadores';
import { brlReal as brl, dataBR, hoje, mesCurto, nomeMes, pctDe } from '../lib/format';
import { TabelaIndicadoresPDF } from './Indicadores';

const fmtNum = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const n2 = (c: number) => (c ? fmtNum.format(c / 100) : '–');
const soma = (xs: number[]) => xs.reduce((a, v) => a + v, 0);

/** PDF dos últimos 12 meses (folha deitada): todas as categorias, mês a mês, total, média e indicadores. */
export function DozePDF({ dados, d }: { dados: Dados; d: Doze }) {
  const blocos = blocosDe(dados.empresa);
  const pessoal = ehPessoal(dados.empresa);
  const base = d.blocos.entradas.total;
  const cols = (meses: number[], total: number) => (
    <>
      {meses.map((v, i) => <td key={i} className="num">{n2(v)}</td>)}
      <td className="num">{n2(total)}</td>
      <td className="num">{n2(mediaDe(d, total))}</td>
      <td className="num">{pctDe(total, base)}</td>
    </>
  );
  const linhaCat = (l: Linha12, sub = false) => (
    <tr key={l.categoria.id + l.categoria.nome} className={sub ? 'p-sub' : 'p-cat'}>
      <th>{sub ? '↳ ' : ''}{l.categoria.nome}</th>
      {cols(l.meses, l.total)}
    </tr>
  );
  const bloco = (b: Bloco, op: string) => {
    const t = d.blocos[b];
    return (
      <Fragment key={b}>
        <tr className="p-bloco">
          <th>{op} {blocos.find((x) => x.id === b)!.nome}</th>
          {cols(t.meses, t.total)}
        </tr>
        {t.linhas.map((l) => (
          <Fragment key={l.categoria.id}>
            {linhaCat(l)}
            {l.subs?.map((x) => linhaCat(x, true))}
          </Fragment>
        ))}
      </Fragment>
    );
  };
  const periodo = `${nomeMes(d.meses[0])} a ${nomeMes(d.meses.at(-1)!)}`;

  return createPortal(
    <div className="impressao p-deitado" aria-hidden="true">
      <style>{'@media print { @page { size: A4 landscape; margin: 10mm; } }'}</style>
      <header className="p-topo">
        <div>
          <p className="p-empresa">{dados.empresa?.nome ?? ''}</p>
          <h1>Últimos 12 meses</h1>
          <p className="p-emissao" style={{ textAlign: 'left' }}>{periodo}</p>
        </div>
        <p className="p-emissao">
          Emitido em {dataBR(hoje())}
          <br />
          Só o que já foi pago e recebido · média de {d.n} {d.n === 1 ? 'mês' : 'meses'} com lançamentos
        </p>
      </header>

      <section className="p-secao">
        <table className="p-tabela p-resumo p-doze">
          <thead>
            <tr>
              <th />
              {d.meses.map((m) => <th key={m} className="num">{mesCurto(`${m}-01`)}</th>)}
              <th className="num">Total</th>
              <th className="num">Média</th>
              <th className="num">{pessoal ? '% renda' : '% entr.'}</th>
            </tr>
          </thead>
          <tbody>
            {linhasDoRelatorio(dados.empresa).map((x) =>
              'bloco' in x ? (
                bloco(x.bloco, x.op)
              ) : (
                <tr key={x.resultado} className={x.forte ? 'p-res p-forte' : 'p-res'}>
                  <th>{x.rotulo}</th>
                  {cols(d.resultados[x.resultado], soma(d.resultados[x.resultado]))}
                </tr>
              ),
            )}
          </tbody>
        </table>
      </section>

      {!pessoal && (
        <section className="p-secao p-lado">
          <div>
            <h2>Indicadores (média por mês)</h2>
            <TabelaIndicadoresPDF i={d.media} formatar={brl} porMes />
          </div>
          <div>
            <h2>Mês a mês</h2>
            <table className="p-tabela">
              <thead>
                <tr><th>Mês</th><th className="num">Margem</th><th className="num">Resultado oper.</th><th className="num">Sobra após dívidas</th><th className="num">Peso dívidas</th></tr>
              </thead>
              <tbody>
                {d.meses.map((m, i) =>
                  d.comDados[i] ? (
                    <tr key={m}>
                      <th>{mesCurto(`${m}-01`)}</th>
                      <td className="num">{pct1(d.porMes[i].margemPct)}</td>
                      <td className="num">{brl(d.porMes[i].operacional)}</td>
                      <td className="num">{brl(d.porMes[i].sobra)} ({pct1(d.porMes[i].sobraPct)})</td>
                      <td className="num">{d.porMes[i].dividas <= 0 ? '–' : d.porMes[i].pesoDividas === null ? 'não cobriu' : pct1(d.porMes[i].pesoDividas)}</td>
                    </tr>
                  ) : null,
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}
      <p className="p-rodape">MicroCaixa Fácil · regime de caixa · valores em reais</p>
    </div>,
    document.body,
  );
}
