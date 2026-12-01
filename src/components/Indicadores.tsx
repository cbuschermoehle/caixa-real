import type { ReactNode } from 'react';
import { pct1, type Faixa, type Indicadores } from '../lib/indicadores';

const TEXTO_FAIXA: Record<Faixa, string> = { ok: 'bom', atencao: 'atenção', alto: 'alerta' };

/** Linhas dos indicadores, iguais na tela e no PDF. `formatar` = brl da tela (respeita o olho) ou do PDF. */
export function linhasIndicadores(i: Indicadores, formatar: (v: number) => string, porMes: boolean) {
  const sufixo = porMes ? ' por mês' : ' no mês';
  const linhas: { id: string; rotulo: string; valor: ReactNode; faixa?: Faixa | null; ajuda: string }[] = [
    {
      id: 'margem',
      rotulo: 'Margem de contribuição',
      valor: <>{formatar(i.margem)} <small>({pct1(i.margemPct)})</small></>,
      ajuda: 'Quanto sobra das vendas depois dos custos variáveis (matéria-prima, ferramentas, terceirizados, impostos sobre a nota) para pagar a estrutura fixa. Se cair, revise preços, refugos ou fornecedores.',
    },
    {
      id: 'operacional',
      rotulo: 'Resultado operacional',
      valor: formatar(i.operacional),
      faixa: i.operacional >= 0 ? 'ok' : 'alto',
      ajuda: 'Entradas menos custos variáveis e despesas fixas (aluguel, energia, folha, pró-labore). É o "EBITDA" do texto, em regime de caixa: mostra se a operação dá lucro por si só, antes das parcelas de empréstimos. Positivo = operação saudável.',
    },
    {
      id: 'dividas',
      rotulo: 'Parcelas de dívidas',
      valor: formatar(i.dividas),
      ajuda: 'Parcelas de empréstimos, financiamentos e REFIS pagas no período (categorias marcadas como dívida em Ajustes › Categorias › Outras movimentações).',
    },
    {
      id: 'sobra',
      rotulo: 'Sobra depois das dívidas',
      valor: <>{formatar(i.sobra)} <small>({pct1(i.sobraPct)} das entradas)</small></>,
      faixa: i.sobraFaixa,
      ajuda: 'Resultado operacional menos as parcelas de dívidas (a "margem líquida"): o que fica livre para retiradas ou para reinvestir. Em pequenas indústrias, 8% a 15% das entradas costuma ser saudável.',
    },
    {
      id: 'peso',
      rotulo: 'Peso das dívidas',
      valor: i.dividas <= 0 ? 'sem parcelas' : i.pesoDividas === null ? 'operação não cobriu as parcelas' : `${pct1(i.pesoDividas)} do resultado operacional`,
      faixa: i.pesoFaixa,
      ajuda: 'Quanto do resultado operacional vai para as parcelas. Até 30% é tranquilo; de 30% a 40% pede atenção; acima de 40%, um mês fraco de pedidos pode deixar o caixa no vermelho.',
    },
    {
      id: 'equilibrio',
      rotulo: 'Faturamento mínimo (ponto de equilíbrio)',
      valor: i.equilibrio === null ? '–' : <>{formatar(i.equilibrio)}{sufixo}</>,
      ajuda: `Quanto é preciso faturar${sufixo} só para cobrir as despesas fixas (${formatar(i.fixas)}), com a margem de contribuição de ${pct1(i.margemPct)}. Abaixo disso há prejuízo.`,
    },
  ];
  return linhas;
}

/** Quadro "Indicadores" da tela do Relatório. */
export function CartaoIndicadores({ i, formatar, porMes, titulo, nota }: { i: Indicadores; formatar: (v: number) => string; porMes: boolean; titulo: string; nota?: ReactNode }) {
  const linhas = linhasIndicadores(i, formatar, porMes);
  return (
    <section className="cartao cartao-indicadores" aria-labelledby="t-indicadores">
      <h2 id="t-indicadores">{titulo}</h2>
      {nota && <p className="ajuda">{nota}</p>}
      <dl className="indicadores">
        {linhas.map((l) => (
          <div key={l.id}>
            <dt>{l.rotulo}</dt>
            <dd className={l.faixa ? `pct-faixa-${l.faixa}` : undefined}>
              {l.valor}
              {l.faixa && l.id !== 'operacional' && <span className={`selo selo-${l.faixa}`}>{TEXTO_FAIXA[l.faixa]}</span>}
            </dd>
          </div>
        ))}
      </dl>
      <details className="explica">
        <summary>O que significa cada indicador</summary>
        <dl>
          {linhas.map((l) => (
            <div key={l.id}>
              <dt>{l.rotulo}</dt>
              <dd>{l.ajuda}</dd>
            </div>
          ))}
        </dl>
      </details>
    </section>
  );
}

/** Tabela dos indicadores para o PDF. */
export function TabelaIndicadoresPDF({ i, formatar, porMes }: { i: Indicadores; formatar: (v: number) => string; porMes: boolean }) {
  return (
    <table className="p-tabela">
      <tbody>
        {linhasIndicadores(i, formatar, porMes).map((l) => (
          <tr key={l.id}>
            <th>{l.rotulo}</th>
            <td className="num">{l.valor}{l.faixa && l.id !== 'operacional' ? ` · ${TEXTO_FAIXA[l.faixa]}` : ''}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
