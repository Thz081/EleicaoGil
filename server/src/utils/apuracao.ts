type Chapa = { nome_chapa: string; votos: number };

export function apurar(chapas: Chapa[]) {
  const maior = chapas.reduce((max, chapa) => Math.max(max, chapa.votos), 0);
  const lideres = chapas.filter((chapa) => maior > 0 && chapa.votos === maior);
  return {
    semVotos: maior === 0,
    empate: lideres.length > 1,
    vencedor: lideres.length === 1 ? lideres[0].nome_chapa : null
  };
}

export function textoResultado(resultado: ReturnType<typeof apurar>) {
  if (resultado.semVotos) return "Resultado: Sem votos";
  if (resultado.empate) return "Resultado: EMPATE";
  return `Vencedora: ${resultado.vencedor}`;
}
