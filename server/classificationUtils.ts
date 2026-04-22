/**
 * Utilitários para classificação inteligente de atividades
 * Baseado em palavras-chave no nome da atividade
 */

// Normalizar texto (maiúsculas, remover acentos)
const normalize = (text: string): string => {
  if (!text) return "";
  return text
    .toUpperCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
};

// ================= ÁREA =================
export function classifyArea(taskName: string, taskCode: string): string {
  const name = normalize(taskName);
  const code = normalize(taskCode);
  
  // Áreas específicas
  if (name.includes("TECAM") || code.includes("TECAM")) return "TECAM";
  if (name.includes("GASLUB") || code.includes("GASLUB")) return "GASLUB";
  
  // OCERJ 20 e OCERJ 26
  if (name.includes("OCERJ 20") || name.includes("OCERJ20") || code.includes("OCERJ20")) return "OCERJ20";
  if (name.includes("OCERJ 26") || name.includes("OCERJ26") || code.includes("OCERJ26")) return "OCERJ26";
  if (name.includes("OCERJ")) return "OCERJ";
  
  // Área de Válvulas
  if (name.includes("VÁLVULA") || name.includes("VALVULA")) return "Área de Válvulas";
  
  // Faixa de Dutos
  if (name.includes("KM") || name.includes("FAIXA") || name.includes("DUTO") || name.includes("TRECHO")) return "Faixa de Dutos";
  
  return "Geral";
}

// ================= DISCIPLINA =================
export function classifyDiscipline(taskName: string): string {
  const name = normalize(taskName);
  
  // Engenharia (documentos de projeto)
  if (/DE-|LI-|FD-|PT-|IS-|MC-|PL-|RL-/.test(name)) return "Engenharia";
  
  // Suprimentos
  if (/ENTREGA|FABRICAÇÃO|FABRICACAO|TRANSPORTE|OC |FORNECIMENTO|COMPRA|PEDIDO/.test(name)) return "Suprimentos";
  
  // Comissionamento
  if (/INSPEÇÃO|INSPECAO|TESTE|ACEITE|COMISSIONAMENTO|PRÉ-OPERAÇÃO|PRE-OPERACAO|PARTIDA/.test(name)) return "Comissionamento";
  
  // Execução (campo)
  if (/REVESTIMENTO|ABAIXAMENTO|DESFILE|LANÇAMENTO|LANCAMENTO|MONTAGEM|ESCAVAÇÃO|ESCAVACAO|ATERRO|SOLDAGEM|ABAIXAR|VALA/.test(name)) return "Execução";
  
  // Ambiental
  if (/FAUNA|SUPRESSÃO|SUPRESSAO|RESGATE|VEGETAÇÃO|VEGETACAO|LIMPEZA/.test(name)) return "Ambiental";
  
  // Mobilização
  if (/MOBILIZAÇÃO|MOBILIZACAO|CANTEIRO|ESCRITÓRIO|ESCRITORIO/.test(name)) return "Mobilização";
  
  // Documentação
  if (/DOCUMENTAÇÃO|DOCUMENTACAO|RELATÓRIO|RELATORIO|EMISSÃO|EMISSAO|APRESENTAÇÃO|APRESENTACAO/.test(name)) return "Documentação";
  
  return "Outros";
}

// ================= TIPO =================
export function classifyType(taskName: string): string {
  const name = normalize(taskName);
  
  // Marcos
  if (/INÍCIO|INICIO|TÉRMINO|TERMINO|MARCO/.test(name)) return "Marco";
  
  // Projeto
  if (/DE-|LI-|FD-|PT-|MC-|PL-|MEMÓRIA|MEMORIA|PROJETO/.test(name)) return "Projeto";
  
  // Logística
  if (/DESFILE|TRANSPORTE|ENTREGA|LANÇAMENTO|LANCAMENTO/.test(name)) return "Logística";
  
  // Fabricação
  if (/FABRICAÇÃO|FABRICACAO|SPOOL|SUPORTE/.test(name)) return "Fabricação";
  
  // Teste
  if (/TESTE|HIDROSTÁTICO|HIDROSTATICO|ESTANQUEIDADE|CALIBRAÇÃO|CALIBRACAO/.test(name)) return "Teste";
  
  // Inspeção
  if (/INSPEÇÃO|INSPECAO|ACEITE|VERIFICAÇÃO|VERIFICACAO/.test(name)) return "Inspeção";
  
  // Montagem de Tubulação
  if (/ABAIXAMENTO|SOLDAGEM|ACOPLAMENTO|TIE-IN|TIE IN/.test(name)) return "Montagem de Tubulação";
  
  // Revestimento
  if (/REVESTIMENTO/.test(name)) return "Revestimento";
  
  // Elétrica
  if (/CABOS|ELÉTRICA|ELETRICA|PAINEL|TRANSFORMADOR|UPS|BATERIA/.test(name)) return "Elétrica";
  
  // Obra Civil
  if (/ESCAVAÇÃO|ESCAVACAO|ATERRO|FUNDAÇÃO|FUNDACAO|CONCRETO|DRENAGEM/.test(name)) return "Obra Civil";
  
  // Instrumentação
  if (/INSTRUMENTAÇÃO|INSTRUMENTACAO|TRANSMISSOR|MANÔMETRO|MANOMETRO|VÁLVULA|VALVULA/.test(name)) return "Instrumentação";
  
  // Ambiental
  if (/FAUNA|RESGATE|SUPRESSÃO|SUPRESSAO/.test(name)) return "Ambiental";
  
  return "Outros";
}

// Função principal que retorna todas as classificações
export function classifyTask(taskName: string, taskCode: string): {
  area: string;
  discipline: string;
  type: string;
} {
  // Usar o nome da atividade para classificação (mais rico em informações)
  const area = classifyArea(taskName, taskCode);
  const discipline = classifyDiscipline(taskName);
  const type = classifyType(taskName);
  
  return { area, discipline, type };
}