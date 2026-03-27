import Database from 'better-sqlite3';
import path from 'path';

const DB_PATH = path.join(process.cwd(), 'data', 'luby-fpa.db');

let db: Database.Database | null = null;

export function getDb(): Database.Database {
  if (!db) {
    db = new Database(DB_PATH);
    db.pragma('journal_mode = WAL');
    db.pragma('foreign_keys = ON');
    initializeDatabase(db);
  }
  return db;
}

function initializeDatabase(db: Database.Database) {
  // ── Tabela de BUs (Business Units) ──
  db.exec(`
    CREATE TABLE IF NOT EXISTS bus (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      nome TEXT NOT NULL UNIQUE,
      tipo TEXT NOT NULL,
      pais TEXT NOT NULL DEFAULT 'BR',
      ativo INTEGER NOT NULL DEFAULT 1
    )
  `);

  // ── Plano de Contas hierárquico ──
  db.exec(`
    CREATE TABLE IF NOT EXISTS plano_contas (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      codigo TEXT NOT NULL UNIQUE,
      nome TEXT NOT NULL,
      parent_id INTEGER,
      nivel INTEGER NOT NULL DEFAULT 1,
      tipo TEXT NOT NULL,
      criterio_rateio TEXT,
      cod_dre TEXT,
      ativo INTEGER NOT NULL DEFAULT 1,
      FOREIGN KEY (parent_id) REFERENCES plano_contas(id)
    )
  `);

  // ── Colaboradores ──
  db.exec(`
    CREATE TABLE IF NOT EXISTS colaboradores (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      nome TEXT NOT NULL,
      cargo TEXT NOT NULL,
      nivel TEXT,
      bu_id INTEGER NOT NULL,
      tipo_contrato TEXT NOT NULL DEFAULT 'CLT',
      valor_hora REAL,
      status TEXT NOT NULL DEFAULT 'Ativo',
      data_admissao TEXT,
      data_demissao TEXT,
      lider_bu TEXT,
      FOREIGN KEY (bu_id) REFERENCES bus(id)
    )
  `);

  // ── De-Para: mapeamento cliente/projeto ──
  db.exec(`
    CREATE TABLE IF NOT EXISTS depara (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      cliente_de TEXT NOT NULL,
      projeto_de TEXT NOT NULL,
      cliente_para TEXT NOT NULL,
      projeto_para TEXT NOT NULL,
      bu_id INTEGER NOT NULL,
      class_comercial TEXT,
      tipo_faturamento TEXT,
      ativo INTEGER NOT NULL DEFAULT 1,
      FOREIGN KEY (bu_id) REFERENCES bus(id)
    )
  `);

  // ── De-Para DT: mapeamento de colaboradores para BUs de DT ──
  db.exec(`
    CREATE TABLE IF NOT EXISTS depara_dt (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      colaborador TEXT NOT NULL,
      lider_bu TEXT,
      bu_id INTEGER NOT NULL,
      vigente_de TEXT,
      vigente_ate TEXT,
      FOREIGN KEY (bu_id) REFERENCES bus(id)
    )
  `);

  // ── Plano de Saúde por colaborador/mês ──
  db.exec(`
    CREATE TABLE IF NOT EXISTS plano_saude (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      colaborador_id INTEGER NOT NULL,
      mes INTEGER NOT NULL,
      ano INTEGER NOT NULL,
      tipo_plano TEXT,
      valor_total REAL NOT NULL DEFAULT 0,
      FOREIGN KEY (colaborador_id) REFERENCES colaboradores(id)
    )
  `);

  // ── Rateios calculados ──
  db.exec(`
    CREATE TABLE IF NOT EXISTS rateios (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      mes INTEGER NOT NULL,
      ano INTEGER NOT NULL,
      colaborador TEXT NOT NULL,
      bu_id INTEGER NOT NULL,
      cliente TEXT,
      projeto TEXT,
      cargo TEXT,
      estrutura TEXT,
      tipo_fat TEXT,
      horas_geral REAL DEFAULT 0,
      horas_proj REAL DEFAULT 0,
      quant_linhas INTEGER DEFAULT 0,
      hc_ponderado REAL DEFAULT 0,
      rateio_geral REAL DEFAULT 0,
      rateio_br_us REAL DEFAULT 0,
      rateio_bu REAL DEFAULT 0,
      rateio_outsourcing REAL DEFAULT 0,
      remuneracao REAL DEFAULT 0,
      plano_saude_val REAL DEFAULT 0,
      FOREIGN KEY (bu_id) REFERENCES bus(id)
    )
  `);

  // ── Custos Brutos importados ──
  db.exec(`
    CREATE TABLE IF NOT EXISTS custos_brutos (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      mes INTEGER NOT NULL,
      ano INTEGER NOT NULL,
      cenario TEXT NOT NULL DEFAULT 'Real',
      bu_id INTEGER,
      conta_id INTEGER,
      valor REAL NOT NULL DEFAULT 0,
      criterio TEXT,
      fonte TEXT,
      descricao TEXT,
      fornecedor TEXT,
      FOREIGN KEY (bu_id) REFERENCES bus(id),
      FOREIGN KEY (conta_id) REFERENCES plano_contas(id)
    )
  `);

  // ── Provisionamentos (custos parcelados) ──
  db.exec(`
    CREATE TABLE IF NOT EXISTS provisionamentos (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      descricao TEXT NOT NULL,
      fornecedor TEXT,
      valor_total REAL NOT NULL,
      data_inicio TEXT NOT NULL,
      meses_total INTEGER NOT NULL,
      bu_id INTEGER,
      conta_id INTEGER,
      criterio TEXT,
      ativo INTEGER NOT NULL DEFAULT 1,
      FOREIGN KEY (bu_id) REFERENCES bus(id),
      FOREIGN KEY (conta_id) REFERENCES plano_contas(id)
    )
  `);

  // ── Histórico de classificação Omie ──
  db.exec(`
    CREATE TABLE IF NOT EXISTS historico_classificacao_omie (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      fornecedor TEXT NOT NULL,
      categoria_omie TEXT,
      estrutura TEXT,
      conta_id INTEGER,
      bu_id INTEGER,
      confirmado_por TEXT,
      criado_em TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (conta_id) REFERENCES plano_contas(id),
      FOREIGN KEY (bu_id) REFERENCES bus(id)
    )
  `);

  // ── Base DRE (resultado final consolidado) ──
  db.exec(`
    CREATE TABLE IF NOT EXISTS base_dre (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      mes INTEGER NOT NULL,
      ano INTEGER NOT NULL,
      cenario TEXT NOT NULL DEFAULT 'Real',
      bu_nome TEXT,
      cliente TEXT,
      projeto TEXT,
      cargo TEXT,
      colaborador TEXT,
      cod_dre TEXT,
      nivel_1 TEXT,
      nivel_2 TEXT,
      nivel_3 TEXT,
      nivel_4 TEXT,
      conta_nome TEXT,
      conta_cod TEXT,
      valor REAL NOT NULL DEFAULT 0,
      criterio TEXT,
      fonte TEXT
    )
  `);

  // ── Receitas por cliente/projeto ──
  db.exec(`
    CREATE TABLE IF NOT EXISTS receitas (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      mes INTEGER NOT NULL,
      ano INTEGER NOT NULL,
      cliente TEXT NOT NULL,
      projeto TEXT NOT NULL,
      bu_id INTEGER NOT NULL,
      receita_bruta REAL NOT NULL DEFAULT 0,
      impostos REAL NOT NULL DEFAULT 0,
      receita_liquida REAL NOT NULL DEFAULT 0,
      tipo_fat TEXT,
      FOREIGN KEY (bu_id) REFERENCES bus(id)
    )
  `);

  // ── Log de processamento / auditoria ──
  db.exec(`
    CREATE TABLE IF NOT EXISTS log_processamento (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      mes INTEGER,
      ano INTEGER,
      cenario TEXT,
      modulo TEXT NOT NULL,
      acao TEXT NOT NULL,
      usuario TEXT,
      arquivo_nome TEXT,
      linhas_processadas INTEGER DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'OK',
      erro_detalhes TEXT,
      hash_sha256 TEXT,
      criado_em TEXT DEFAULT (datetime('now'))
    )
  `);

  // ── Permissões / controle de acesso ──
  db.exec(`
    CREATE TABLE IF NOT EXISTS permissoes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      usuario TEXT NOT NULL,
      senha_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'viewer',
      bus_permitidas TEXT,
      ativo INTEGER NOT NULL DEFAULT 1,
      criado_em TEXT DEFAULT (datetime('now'))
    )
  `);

  // Popular dados mock se tabelas estiverem vazias
  const count = db.prepare('SELECT COUNT(*) as c FROM bus').get() as { c: number };
  if (count.c === 0) {
    seedData(db);
  }
}

function seedData(db: Database.Database) {
  // ══════════════════════════════════════════
  // 1. BUs — 14 unidades de negócio exatas
  // ══════════════════════════════════════════
  const bus = [
    { nome: 'Bank Fin BR', tipo: 'Produto', pais: 'BR' },
    { nome: 'Bank Fin US', tipo: 'Produto', pais: 'US' },
    { nome: 'DT-Cristovão', tipo: 'DT', pais: 'BR' },
    { nome: 'DT-Lucas', tipo: 'DT', pais: 'BR' },
    { nome: 'DT-Nikolas', tipo: 'DT', pais: 'BR' },
    { nome: 'DT-Salatiel', tipo: 'DT', pais: 'BR' },
    { nome: 'Outsourcing BR', tipo: 'Outsourcing', pais: 'BR' },
    { nome: 'Outsourcing US', tipo: 'Outsourcing', pais: 'US' },
    { nome: 'P&D', tipo: 'P&D', pais: 'BR' },
    { nome: 'Corporativo', tipo: 'Corporativo', pais: 'BR' },
    { nome: 'Corporativo Provisão', tipo: 'Corporativo', pais: 'BR' },
    { nome: 'Cyber & Privacy', tipo: 'Produto', pais: 'BR' },
    { nome: 'Eyna', tipo: 'Produto', pais: 'BR' },
    { nome: 'Intelipromo', tipo: 'Produto', pais: 'BR' },
  ];
  const insertBu = db.prepare('INSERT INTO bus (nome, tipo, pais) VALUES (?, ?, ?)');
  for (const bu of bus) insertBu.run(bu.nome, bu.tipo, bu.pais);

  // ══════════════════════════════════════════
  // 2. Plano de Contas — Hierarquia DRE completa conforme documento técnico
  // cod_dre: 1=RB, 2=Impostos, 4=COV, 6=Custos Fixos, 8=SG&A, 10=D&A, 0=Não Recorrentes
  // ══════════════════════════════════════════
  const contas: Array<{ codigo: string; nome: string; parent_id: number | null; nivel: number; tipo: string; criterio_rateio: string | null; cod_dre: string }> = [
    // ── RECEITA BRUTA (cod_dre=1) ──
    { codigo: '100000001', nome: 'Receita Bruta', parent_id: null, nivel: 1, tipo: 'Receita', criterio_rateio: 'DIRETO', cod_dre: '1' },
    // ── IMPOSTOS (cod_dre=2) ──
    { codigo: '200000000', nome: 'Impostos sobre Receita', parent_id: null, nivel: 1, tipo: 'Dedução', criterio_rateio: 'DIRETO', cod_dre: '2' },
    // ── COV (cod_dre=4) ──
    // COV DIRETO — 1. Remuneração + Benefícios por cargo
    { codigo: '300000000', nome: 'Remuneração - Desenvolvedor', parent_id: null, nivel: 2, tipo: 'Custo', criterio_rateio: 'DIRETO', cod_dre: '4' },
    { codigo: '300000001', nome: 'Remuneração - Product Owner', parent_id: null, nivel: 2, tipo: 'Custo', criterio_rateio: 'DIRETO', cod_dre: '4' },
    { codigo: '300000002', nome: 'Remuneração - Tech Lead', parent_id: null, nivel: 2, tipo: 'Custo', criterio_rateio: 'DIRETO', cod_dre: '4' },
    { codigo: '300000003', nome: 'Remuneração - Analista de Dados', parent_id: null, nivel: 2, tipo: 'Custo', criterio_rateio: 'DIRETO', cod_dre: '4' },
    { codigo: '300000004', nome: 'Remuneração - Learner', parent_id: null, nivel: 2, tipo: 'Custo', criterio_rateio: 'DIRETO', cod_dre: '4' },
    { codigo: '300000005', nome: 'Remuneração - Analista de Teste', parent_id: null, nivel: 2, tipo: 'Custo', criterio_rateio: 'DIRETO', cod_dre: '4' },
    { codigo: '300000006', nome: 'Remuneração - Designer UX/UI', parent_id: null, nivel: 2, tipo: 'Custo', criterio_rateio: 'DIRETO', cod_dre: '4' },
    { codigo: '300000007', nome: 'Remuneração - Demais Funções', parent_id: null, nivel: 2, tipo: 'Custo', criterio_rateio: 'DIRETO', cod_dre: '4' },
    { codigo: '400000000', nome: 'Plano de Saúde', parent_id: null, nivel: 2, tipo: 'Custo', criterio_rateio: 'DIRETO', cod_dre: '4' },
    // COV DIRETO — 2. Outros
    { codigo: '500000000', nome: 'Ociosidade', parent_id: null, nivel: 2, tipo: 'Custo', criterio_rateio: 'RATEIO_BU', cod_dre: '4' },
    { codigo: '600000000', nome: 'Cloud', parent_id: null, nivel: 2, tipo: 'Custo', criterio_rateio: 'RATEIO_BU', cod_dre: '4' },
    { codigo: '700000000', nome: 'Ferramentas para Desenvolvimento', parent_id: null, nivel: 2, tipo: 'Custo', criterio_rateio: 'RATEIO_BU', cod_dre: '4' },
    { codigo: '1000000001', nome: 'Alinhamentos de Gestão', parent_id: null, nivel: 2, tipo: 'Custo', criterio_rateio: 'DIRETO', cod_dre: '4' },
    { codigo: '1000000002', nome: 'Workshop', parent_id: null, nivel: 2, tipo: 'Custo', criterio_rateio: 'DIRETO', cod_dre: '4' },
    { codigo: '1000000003', nome: 'Demais horas não apontadas', parent_id: null, nivel: 2, tipo: 'Custo', criterio_rateio: 'DIRETO', cod_dre: '4' },
    // COV INDIRETO — 3. Remuneração Líderes
    { codigo: '310000000', nome: 'Remuneração Líderes de BU', parent_id: null, nivel: 2, tipo: 'Custo', criterio_rateio: 'RATEIO_BU', cod_dre: '4' },
    { codigo: '410000000', nome: 'Plano de Saúde Líderes', parent_id: null, nivel: 2, tipo: 'Custo', criterio_rateio: 'RATEIO_BU', cod_dre: '4' },
    // COV INDIRETO — 4. Outros
    { codigo: '420000000', nome: 'Viagens e Estadias COV', parent_id: null, nivel: 2, tipo: 'Custo', criterio_rateio: 'RATEIO_BU', cod_dre: '4' },
    { codigo: '430000000', nome: 'Cursos e Certificações COV', parent_id: null, nivel: 2, tipo: 'Custo', criterio_rateio: 'RATEIO_BU', cod_dre: '4' },
    { codigo: '440000000', nome: 'Demais Custos COV Indireto', parent_id: null, nivel: 2, tipo: 'Custo', criterio_rateio: 'RATEIO_BU', cod_dre: '4' },
    // ── CUSTOS FIXOS (cod_dre=6) ──
    { codigo: '610000000', nome: 'Aluguel', parent_id: null, nivel: 2, tipo: 'Custo', criterio_rateio: 'RATEIO_BU', cod_dre: '6' },
    { codigo: '620000000', nome: 'Condomínio', parent_id: null, nivel: 2, tipo: 'Custo', criterio_rateio: 'RATEIO_BU', cod_dre: '6' },
    { codigo: '630000000', nome: 'Energia', parent_id: null, nivel: 2, tipo: 'Custo', criterio_rateio: 'RATEIO_BU', cod_dre: '6' },
    { codigo: '640000000', nome: 'Internet', parent_id: null, nivel: 2, tipo: 'Custo', criterio_rateio: 'RATEIO_BU', cod_dre: '6' },
    { codigo: '650000000', nome: 'Demais Ocupação', parent_id: null, nivel: 2, tipo: 'Custo', criterio_rateio: 'RATEIO_BU', cod_dre: '6' },
    // ── SG&A (cod_dre=8) — 11+ centros de custo ──
    { codigo: '810000000', nome: 'SG&A 1 - Financeiro/Administrativo', parent_id: null, nivel: 2, tipo: 'Despesa', criterio_rateio: 'RATEIO_GERAL', cod_dre: '8' },
    { codigo: '820000000', nome: 'SG&A 2 - Recrutamento & Seleção', parent_id: null, nivel: 2, tipo: 'Despesa', criterio_rateio: 'RATEIO_GERAL', cod_dre: '8' },
    { codigo: '830000000', nome: 'SG&A 3 - DHO', parent_id: null, nivel: 2, tipo: 'Despesa', criterio_rateio: 'RATEIO_GERAL', cod_dre: '8' },
    { codigo: '840000000', nome: 'SG&A 4 - Departamento Pessoal', parent_id: null, nivel: 2, tipo: 'Despesa', criterio_rateio: 'RATEIO_GERAL', cod_dre: '8' },
    { codigo: '850000000', nome: 'SG&A 5 - Incubadora', parent_id: null, nivel: 2, tipo: 'Despesa', criterio_rateio: 'RATEIO_GERAL', cod_dre: '8' },
    { codigo: '860000000', nome: 'SG&A 6 - Comercial BR', parent_id: null, nivel: 2, tipo: 'Despesa', criterio_rateio: 'RATEIO_GERAL', cod_dre: '8' },
    { codigo: '870000000', nome: 'SG&A 7 - Comercial US', parent_id: null, nivel: 2, tipo: 'Despesa', criterio_rateio: 'RATEIO_GERAL', cod_dre: '8' },
    { codigo: '880000000', nome: 'SG&A 8 - Marketing', parent_id: null, nivel: 2, tipo: 'Despesa', criterio_rateio: 'RATEIO_GERAL', cod_dre: '8' },
    { codigo: '890000000', nome: 'SG&A - Diretoria', parent_id: null, nivel: 2, tipo: 'Despesa', criterio_rateio: 'RATEIO_GERAL', cod_dre: '8' },
    { codigo: '891000000', nome: 'SG&A - PDD', parent_id: null, nivel: 2, tipo: 'Despesa', criterio_rateio: 'RATEIO_GERAL', cod_dre: '8' },
    { codigo: '892000000', nome: 'SG&A - Corporativo', parent_id: null, nivel: 2, tipo: 'Despesa', criterio_rateio: 'RATEIO_GERAL', cod_dre: '8' },
    { codigo: '893000000', nome: 'SG&A - Comercial BR Farm', parent_id: null, nivel: 2, tipo: 'Despesa', criterio_rateio: 'RATEIO_GERAL', cod_dre: '8' },
    { codigo: '894000000', nome: 'SG&A - Segurança e Proteção de Dados', parent_id: null, nivel: 2, tipo: 'Despesa', criterio_rateio: 'RATEIO_GERAL', cod_dre: '8' },
    // ── DEPRECIAÇÃO / D&A (cod_dre=10) ──
    { codigo: '1010000000', nome: 'Depreciação e Amortização', parent_id: null, nivel: 1, tipo: 'Custo', criterio_rateio: 'RATEIO_GERAL', cod_dre: '10' },
    // ── NÃO RECORRENTES (cod_dre=0) ──
    { codigo: '9000000000', nome: 'Não Recorrentes', parent_id: null, nivel: 1, tipo: 'Outros', criterio_rateio: 'DIRETO', cod_dre: '0' },
  ];
  const insertConta = db.prepare(
    'INSERT INTO plano_contas (codigo, nome, parent_id, nivel, tipo, criterio_rateio, cod_dre) VALUES (?, ?, ?, ?, ?, ?, ?)'
  );
  for (const c of contas) insertConta.run(c.codigo, c.nome, c.parent_id, c.nivel, c.tipo, c.criterio_rateio, c.cod_dre);

  // ══════════════════════════════════════════
  // 3. Colaboradores — 20 pessoas mock
  // ══════════════════════════════════════════
  const colaboradores = [
    { nome: 'Ana Silva', cargo: 'Tech Lead', nivel: 'Senior', bu_id: 1, tipo_contrato: 'CLT', valor_hora: 185, data_admissao: '2021-03-15', lider_bu: 'Cristovão' },
    { nome: 'Bruno Costa', cargo: 'Desenvolvedor', nivel: 'Pleno', bu_id: 1, tipo_contrato: 'CLT', valor_hora: 120, data_admissao: '2022-06-01', lider_bu: 'Cristovão' },
    { nome: 'Carla Mendes', cargo: 'Product Owner', nivel: 'Senior', bu_id: 2, tipo_contrato: 'CLT', valor_hora: 165, data_admissao: '2020-11-10', lider_bu: 'Lucas' },
    { nome: 'Daniel Oliveira', cargo: 'Desenvolvedor', nivel: 'Junior', bu_id: 3, tipo_contrato: 'CLT', valor_hora: 75, data_admissao: '2024-01-08', lider_bu: 'Cristovão' },
    { nome: 'Elena Ferreira', cargo: 'Designer UX', nivel: 'Pleno', bu_id: 3, tipo_contrato: 'PJ', valor_hora: 130, data_admissao: '2023-04-20', lider_bu: 'Cristovão' },
    { nome: 'Felipe Santos', cargo: 'Desenvolvedor', nivel: 'Senior', bu_id: 4, tipo_contrato: 'CLT', valor_hora: 155, data_admissao: '2021-08-01', lider_bu: 'Lucas' },
    { nome: 'Gabriela Lima', cargo: 'Analista de Dados', nivel: 'Pleno', bu_id: 5, tipo_contrato: 'CLT', valor_hora: 110, data_admissao: '2023-02-15', lider_bu: 'Nikolas' },
    { nome: 'Henrique Alves', cargo: 'Tech Lead', nivel: 'Senior', bu_id: 6, tipo_contrato: 'CLT', valor_hora: 180, data_admissao: '2020-05-01', lider_bu: 'Salatiel' },
    { nome: 'Isabela Rocha', cargo: 'Desenvolvedor', nivel: 'Pleno', bu_id: 7, tipo_contrato: 'CLT', valor_hora: 125, data_admissao: '2022-09-12', lider_bu: null },
    { nome: 'João Pedro Martins', cargo: 'Desenvolvedor', nivel: 'Senior', bu_id: 7, tipo_contrato: 'CLT', valor_hora: 150, data_admissao: '2021-01-20', lider_bu: null },
    { nome: 'Karen Nascimento', cargo: 'Product Owner', nivel: 'Senior', bu_id: 8, tipo_contrato: 'PJ', valor_hora: 200, data_admissao: '2022-03-01', lider_bu: null },
    { nome: 'Lucas Barbosa', cargo: 'Desenvolvedor', nivel: 'Junior', bu_id: 9, tipo_contrato: 'CLT', valor_hora: 70, data_admissao: '2025-01-10', lider_bu: null },
    { nome: 'Mariana Souza', cargo: 'Analista de Dados', nivel: 'Senior', bu_id: 10, tipo_contrato: 'CLT', valor_hora: 140, data_admissao: '2020-02-01', lider_bu: null },
    { nome: 'Nathan Pereira', cargo: 'Desenvolvedor', nivel: 'Pleno', bu_id: 12, tipo_contrato: 'CLT', valor_hora: 130, data_admissao: '2023-07-15', lider_bu: null },
    { nome: 'Olivia Cardoso', cargo: 'Designer UX', nivel: 'Senior', bu_id: 13, tipo_contrato: 'PJ', valor_hora: 160, data_admissao: '2022-11-01', lider_bu: null },
    { nome: 'Paulo Henrique', cargo: 'Tech Lead', nivel: 'Senior', bu_id: 14, tipo_contrato: 'CLT', valor_hora: 175, data_admissao: '2021-06-15', lider_bu: null },
    { nome: 'Rafaela Dias', cargo: 'Desenvolvedor', nivel: 'Pleno', bu_id: 2, tipo_contrato: 'CLT', valor_hora: 135, data_admissao: '2023-01-10', lider_bu: 'Lucas' },
    { nome: 'Thiago Monteiro', cargo: 'Desenvolvedor', nivel: 'Senior', bu_id: 4, tipo_contrato: 'CLT', valor_hora: 160, data_admissao: '2020-09-01', lider_bu: 'Lucas' },
    { nome: 'Vanessa Ribeiro', cargo: 'Analista de Dados', nivel: 'Pleno', bu_id: 5, tipo_contrato: 'CLT', valor_hora: 115, data_admissao: '2024-03-01', lider_bu: 'Nikolas' },
    { nome: 'William Torres', cargo: 'Desenvolvedor', nivel: 'Junior', bu_id: 6, tipo_contrato: 'CLT', valor_hora: 80, data_admissao: '2025-02-01', lider_bu: 'Salatiel' },
    { nome: 'Amanda Gomes', cargo: 'Analista de Teste', nivel: 'Pleno', bu_id: 1, tipo_contrato: 'CLT', valor_hora: 105, data_admissao: '2023-05-10', lider_bu: 'Cristovão' },
    { nome: 'Ricardo Lopes', cargo: 'Desenvolvedor', nivel: 'Senior', bu_id: 3, tipo_contrato: 'CLT', valor_hora: 160, data_admissao: '2021-11-01', lider_bu: 'Cristovão' },
    { nome: 'Fernanda Azevedo', cargo: 'Product Owner', nivel: 'Senior', bu_id: 7, tipo_contrato: 'CLT', valor_hora: 170, data_admissao: '2022-04-15', lider_bu: null },
    { nome: 'Gustavo Campos', cargo: 'Desenvolvedor', nivel: 'Pleno', bu_id: 13, tipo_contrato: 'CLT', valor_hora: 125, data_admissao: '2023-09-01', lider_bu: null },
    { nome: 'Larissa Vieira', cargo: 'Analista de Teste', nivel: 'Senior', bu_id: 14, tipo_contrato: 'CLT', valor_hora: 135, data_admissao: '2022-07-20', lider_bu: null },
  ];
  const insertColab = db.prepare(
    'INSERT INTO colaboradores (nome, cargo, nivel, bu_id, tipo_contrato, valor_hora, data_admissao, lider_bu) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
  );
  for (const c of colaboradores) {
    insertColab.run(c.nome, c.cargo, c.nivel, c.bu_id, c.tipo_contrato, c.valor_hora, c.data_admissao, c.lider_bu);
  }

  // ══════════════════════════════════════════
  // 4. De-Para — 30 mapeamentos de projetos
  // ══════════════════════════════════════════
  const deparas = [
    { cliente_de: 'Banco ABC', projeto_de: 'PIX-2026', cliente_para: 'Banco ABC', projeto_para: 'PIX Integration', bu_id: 1, class_comercial: 'Produto', tipo_faturamento: 'Fixed Price' },
    { cliente_de: 'Banco ABC', projeto_de: 'OPEN-BANK', cliente_para: 'Banco ABC', projeto_para: 'Open Banking', bu_id: 1, class_comercial: 'Produto', tipo_faturamento: 'T&M' },
    { cliente_de: 'First National', projeto_de: 'CORE-BANK', cliente_para: 'First National Bank', projeto_para: 'Core Banking', bu_id: 2, class_comercial: 'Produto', tipo_faturamento: 'Fixed Price' },
    { cliente_de: 'First National', projeto_de: 'MOBILE-APP', cliente_para: 'First National Bank', projeto_para: 'Mobile App', bu_id: 2, class_comercial: 'Produto', tipo_faturamento: 'T&M' },
    { cliente_de: 'TechCorp', projeto_de: 'ERP-IMPL', cliente_para: 'TechCorp Ltda', projeto_para: 'ERP Implementation', bu_id: 3, class_comercial: 'Serviço', tipo_faturamento: 'T&M' },
    { cliente_de: 'TechCorp', projeto_de: 'DATA-LAKE', cliente_para: 'TechCorp Ltda', projeto_para: 'Data Lake', bu_id: 3, class_comercial: 'Serviço', tipo_faturamento: 'T&M' },
    { cliente_de: 'MegaRetail', projeto_de: 'E-COMM', cliente_para: 'MegaRetail SA', projeto_para: 'E-Commerce Platform', bu_id: 4, class_comercial: 'Serviço', tipo_faturamento: 'Fixed Price' },
    { cliente_de: 'MegaRetail', projeto_de: 'BI-DASH', cliente_para: 'MegaRetail SA', projeto_para: 'BI Dashboard', bu_id: 4, class_comercial: 'Serviço', tipo_faturamento: 'T&M' },
    { cliente_de: 'HealthPlus', projeto_de: 'TELE-MED', cliente_para: 'HealthPlus Tech', projeto_para: 'Telemedicina', bu_id: 5, class_comercial: 'Serviço', tipo_faturamento: 'T&M' },
    { cliente_de: 'HealthPlus', projeto_de: 'PAC-MGMT', cliente_para: 'HealthPlus Tech', projeto_para: 'Gestão Pacientes', bu_id: 5, class_comercial: 'Serviço', tipo_faturamento: 'Fixed Price' },
    { cliente_de: 'AutoMakers', projeto_de: 'IOT-FLEET', cliente_para: 'AutoMakers BR', projeto_para: 'IoT Fleet', bu_id: 6, class_comercial: 'Serviço', tipo_faturamento: 'T&M' },
    { cliente_de: 'AutoMakers', projeto_de: 'PRED-MAINT', cliente_para: 'AutoMakers BR', projeto_para: 'Predictive Maintenance', bu_id: 6, class_comercial: 'Serviço', tipo_faturamento: 'T&M' },
    { cliente_de: 'LogiTrans', projeto_de: 'TMS-V2', cliente_para: 'LogiTrans', projeto_para: 'TMS v2', bu_id: 7, class_comercial: 'Outsourcing', tipo_faturamento: 'T&M' },
    { cliente_de: 'LogiTrans', projeto_de: 'WMS-INT', cliente_para: 'LogiTrans', projeto_para: 'WMS Integration', bu_id: 7, class_comercial: 'Outsourcing', tipo_faturamento: 'T&M' },
    { cliente_de: 'CloudBase Inc', projeto_de: 'SAAS-PLAT', cliente_para: 'CloudBase Inc', projeto_para: 'SaaS Platform', bu_id: 8, class_comercial: 'Outsourcing', tipo_faturamento: 'T&M' },
    { cliente_de: 'CloudBase Inc', projeto_de: 'API-GW', cliente_para: 'CloudBase Inc', projeto_para: 'API Gateway', bu_id: 8, class_comercial: 'Outsourcing', tipo_faturamento: 'Fixed Price' },
    { cliente_de: 'Luby Internal', projeto_de: 'RD-AI', cliente_para: 'Luby', projeto_para: 'P&D Inteligência Artificial', bu_id: 9, class_comercial: 'Interno', tipo_faturamento: 'Interno' },
    { cliente_de: 'Luby Internal', projeto_de: 'RD-BLOCK', cliente_para: 'Luby', projeto_para: 'P&D Blockchain', bu_id: 9, class_comercial: 'Interno', tipo_faturamento: 'Interno' },
    { cliente_de: 'Luby Internal', projeto_de: 'CORP-FIN', cliente_para: 'Luby', projeto_para: 'FP&A', bu_id: 10, class_comercial: 'Interno', tipo_faturamento: 'Interno' },
    { cliente_de: 'Luby Internal', projeto_de: 'CORP-RH', cliente_para: 'Luby', projeto_para: 'Recursos Humanos', bu_id: 10, class_comercial: 'Interno', tipo_faturamento: 'Interno' },
    { cliente_de: 'SecureBank', projeto_de: 'PEN-TEST', cliente_para: 'SecureBank', projeto_para: 'Pentest Anual', bu_id: 12, class_comercial: 'Serviço', tipo_faturamento: 'Fixed Price' },
    { cliente_de: 'SecureBank', projeto_de: 'SOC-IMPL', cliente_para: 'SecureBank', projeto_para: 'SOC Implementation', bu_id: 12, class_comercial: 'Serviço', tipo_faturamento: 'T&M' },
    { cliente_de: 'Eyna Platform', projeto_de: 'EYNA-CORE', cliente_para: 'Eyna', projeto_para: 'Eyna Core Platform', bu_id: 13, class_comercial: 'Produto', tipo_faturamento: 'SaaS' },
    { cliente_de: 'Eyna Platform', projeto_de: 'EYNA-MOBILE', cliente_para: 'Eyna', projeto_para: 'Eyna Mobile', bu_id: 13, class_comercial: 'Produto', tipo_faturamento: 'SaaS' },
    { cliente_de: 'InteliPromo', projeto_de: 'PROMO-ENGINE', cliente_para: 'Intelipromo', projeto_para: 'Promotion Engine', bu_id: 14, class_comercial: 'Produto', tipo_faturamento: 'SaaS' },
    { cliente_de: 'InteliPromo', projeto_de: 'PROMO-DASH', cliente_para: 'Intelipromo', projeto_para: 'Dashboard Analytics', bu_id: 14, class_comercial: 'Produto', tipo_faturamento: 'SaaS' },
    { cliente_de: 'EdTech Pro', projeto_de: 'LMS-V3', cliente_para: 'EdTech Pro', projeto_para: 'LMS v3', bu_id: 7, class_comercial: 'Outsourcing', tipo_faturamento: 'T&M' },
    { cliente_de: 'FinServ Global', projeto_de: 'RISK-ENGINE', cliente_para: 'FinServ Global', projeto_para: 'Risk Engine', bu_id: 1, class_comercial: 'Produto', tipo_faturamento: 'Fixed Price' },
    { cliente_de: 'GovDigital', projeto_de: 'PORTAL-GOV', cliente_para: 'GovDigital', projeto_para: 'Portal Cidadão', bu_id: 5, class_comercial: 'Serviço', tipo_faturamento: 'Fixed Price' },
    { cliente_de: 'AgroSmart', projeto_de: 'FARM-IOT', cliente_para: 'AgroSmart', projeto_para: 'Farm IoT Platform', bu_id: 6, class_comercial: 'Serviço', tipo_faturamento: 'T&M' },
    { cliente_de: 'BANCO DO BRASIL', projeto_de: 'PIX-CORP', cliente_para: 'Banco do Brasil', projeto_para: 'PIX Corporativo', bu_id: 1, class_comercial: 'Produto', tipo_faturamento: 'Fixed Price' },
    { cliente_de: 'ITAÚ', projeto_de: 'CARTOES-V2', cliente_para: 'Itaú Unibanco', projeto_para: 'Cartões v2', bu_id: 1, class_comercial: 'Produto', tipo_faturamento: 'T&M' },
    { cliente_de: 'BRADESCO', projeto_de: 'OPEN-FIN', cliente_para: 'Bradesco', projeto_para: 'Open Finance', bu_id: 2, class_comercial: 'Produto', tipo_faturamento: 'Fixed Price' },
    { cliente_de: 'Ambev', projeto_de: 'SUPPLY-CHAIN', cliente_para: 'Ambev SA', projeto_para: 'Supply Chain Digital', bu_id: 7, class_comercial: 'Outsourcing', tipo_faturamento: 'T&M' },
    { cliente_de: 'Votorantim', projeto_de: 'ESG-DASH', cliente_para: 'Votorantim Cimentos', projeto_para: 'ESG Dashboard', bu_id: 4, class_comercial: 'Serviço', tipo_faturamento: 'Fixed Price' },
    { cliente_de: 'Localiza', projeto_de: 'FLEET-APP', cliente_para: 'Localiza', projeto_para: 'Fleet Management App', bu_id: 5, class_comercial: 'Serviço', tipo_faturamento: 'T&M' },
    { cliente_de: 'Stone', projeto_de: 'PAY-API', cliente_para: 'Stone Pagamentos', projeto_para: 'Payment API', bu_id: 8, class_comercial: 'Outsourcing', tipo_faturamento: 'T&M' },
    { cliente_de: 'Nubank', projeto_de: 'RISK-ML', cliente_para: 'Nubank', projeto_para: 'Risk ML Models', bu_id: 12, class_comercial: 'Serviço', tipo_faturamento: 'T&M' },
    { cliente_de: 'Magazine Luiza', projeto_de: 'MKTPLACE', cliente_para: 'Magalu', projeto_para: 'Marketplace Integration', bu_id: 3, class_comercial: 'Serviço', tipo_faturamento: 'T&M' },
    { cliente_de: 'TOTVS', projeto_de: 'ERP-MIG', cliente_para: 'TOTVS SA', projeto_para: 'ERP Migration', bu_id: 6, class_comercial: 'Serviço', tipo_faturamento: 'Fixed Price' },
  ];
  const insertDepara = db.prepare(
    'INSERT INTO depara (cliente_de, projeto_de, cliente_para, projeto_para, bu_id, class_comercial, tipo_faturamento) VALUES (?, ?, ?, ?, ?, ?, ?)'
  );
  for (const d of deparas) {
    insertDepara.run(d.cliente_de, d.projeto_de, d.cliente_para, d.projeto_para, d.bu_id, d.class_comercial, d.tipo_faturamento);
  }

  // ══════════════════════════════════════════
  // 5. Receitas — Fevereiro/2026 (~R$4M total)
  // ══════════════════════════════════════════
  const receitasData = [
    { cliente: 'Banco ABC', projeto: 'PIX Integration', bu_id: 1, receita_bruta: 520000, impostos: 54600, tipo_fat: 'Fixed Price' },
    { cliente: 'Banco ABC', projeto: 'Open Banking', bu_id: 1, receita_bruta: 380000, impostos: 39900, tipo_fat: 'T&M' },
    { cliente: 'First National Bank', projeto: 'Core Banking', bu_id: 2, receita_bruta: 450000, impostos: 47250, tipo_fat: 'Fixed Price' },
    { cliente: 'First National Bank', projeto: 'Mobile App', bu_id: 2, receita_bruta: 180000, impostos: 18900, tipo_fat: 'T&M' },
    { cliente: 'TechCorp Ltda', projeto: 'ERP Implementation', bu_id: 3, receita_bruta: 290000, impostos: 30450, tipo_fat: 'T&M' },
    { cliente: 'TechCorp Ltda', projeto: 'Data Lake', bu_id: 3, receita_bruta: 145000, impostos: 15225, tipo_fat: 'T&M' },
    { cliente: 'MegaRetail SA', projeto: 'E-Commerce Platform', bu_id: 4, receita_bruta: 310000, impostos: 32550, tipo_fat: 'Fixed Price' },
    { cliente: 'MegaRetail SA', projeto: 'BI Dashboard', bu_id: 4, receita_bruta: 95000, impostos: 9975, tipo_fat: 'T&M' },
    { cliente: 'HealthPlus Tech', projeto: 'Telemedicina', bu_id: 5, receita_bruta: 175000, impostos: 18375, tipo_fat: 'T&M' },
    { cliente: 'HealthPlus Tech', projeto: 'Gestão Pacientes', bu_id: 5, receita_bruta: 120000, impostos: 12600, tipo_fat: 'Fixed Price' },
    { cliente: 'AutoMakers BR', projeto: 'IoT Fleet', bu_id: 6, receita_bruta: 205000, impostos: 21525, tipo_fat: 'T&M' },
    { cliente: 'LogiTrans', projeto: 'TMS v2', bu_id: 7, receita_bruta: 260000, impostos: 27300, tipo_fat: 'T&M' },
    { cliente: 'CloudBase Inc', projeto: 'SaaS Platform', bu_id: 8, receita_bruta: 320000, impostos: 33600, tipo_fat: 'T&M' },
    { cliente: 'SecureBank', projeto: 'Pentest Anual', bu_id: 12, receita_bruta: 85000, impostos: 8925, tipo_fat: 'Fixed Price' },
    { cliente: 'Eyna', projeto: 'Eyna Core Platform', bu_id: 13, receita_bruta: 195000, impostos: 20475, tipo_fat: 'SaaS' },
    { cliente: 'Intelipromo', projeto: 'Promotion Engine', bu_id: 14, receita_bruta: 160000, impostos: 16800, tipo_fat: 'SaaS' },
    { cliente: 'FinServ Global', projeto: 'Risk Engine', bu_id: 1, receita_bruta: 110000, impostos: 11550, tipo_fat: 'Fixed Price' },
  ];
  const insertReceita = db.prepare(
    'INSERT INTO receitas (mes, ano, cliente, projeto, bu_id, receita_bruta, impostos, receita_liquida, tipo_fat) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
  );
  for (const r of receitasData) {
    insertReceita.run(2, 2026, r.cliente, r.projeto, r.bu_id, r.receita_bruta, r.impostos, r.receita_bruta - r.impostos, r.tipo_fat);
  }

  // ══════════════════════════════════════════
  // 6. Custos Brutos — Fevereiro/2026
  // ══════════════════════════════════════════
  // Resolve conta IDs by codigo lookup
  const findContaId = db.prepare('SELECT id FROM plano_contas WHERE codigo = ?');
  const cid = (codigo: string) => (findContaId.get(codigo) as { id: number })?.id ?? null;

  const custos = [
    // COV Direto — Remuneração Desenvolvedor (300000000)
    { bu_id: 1, conta_codigo: '300000000', valor: 185000, criterio: 'DIRETO', fonte: 'Folha', descricao: 'Salários Bank Fin BR', fornecedor: 'Folha de Pagamento' },
    { bu_id: 2, conta_codigo: '300000000', valor: 142000, criterio: 'DIRETO', fonte: 'Folha', descricao: 'Salários Bank Fin US', fornecedor: 'Folha de Pagamento' },
    { bu_id: 3, conta_codigo: '300000000', valor: 98000, criterio: 'DIRETO', fonte: 'Folha', descricao: 'Salários DT-Cristovão', fornecedor: 'Folha de Pagamento' },
    { bu_id: 4, conta_codigo: '300000000', valor: 112000, criterio: 'DIRETO', fonte: 'Folha', descricao: 'Salários DT-Lucas', fornecedor: 'Folha de Pagamento' },
    { bu_id: 5, conta_codigo: '300000000', valor: 87000, criterio: 'DIRETO', fonte: 'Folha', descricao: 'Salários DT-Nikolas', fornecedor: 'Folha de Pagamento' },
    { bu_id: 6, conta_codigo: '300000000', valor: 95000, criterio: 'DIRETO', fonte: 'Folha', descricao: 'Salários DT-Salatiel', fornecedor: 'Folha de Pagamento' },
    { bu_id: 7, conta_codigo: '300000000', valor: 165000, criterio: 'DIRETO', fonte: 'Folha', descricao: 'Salários Outsourcing BR', fornecedor: 'Folha de Pagamento' },
    { bu_id: 8, conta_codigo: '300000000', valor: 128000, criterio: 'DIRETO', fonte: 'Folha', descricao: 'Salários Outsourcing US', fornecedor: 'Folha de Pagamento' },
    { bu_id: 9, conta_codigo: '300000000', valor: 45000, criterio: 'DIRETO', fonte: 'Folha', descricao: 'Salários P&D', fornecedor: 'Folha de Pagamento' },
    { bu_id: 12, conta_codigo: '300000000', valor: 52000, criterio: 'DIRETO', fonte: 'Folha', descricao: 'Salários Cyber', fornecedor: 'Folha de Pagamento' },
    { bu_id: 13, conta_codigo: '300000000', valor: 68000, criterio: 'DIRETO', fonte: 'Folha', descricao: 'Salários Eyna', fornecedor: 'Folha de Pagamento' },
    { bu_id: 14, conta_codigo: '300000000', valor: 72000, criterio: 'DIRETO', fonte: 'Folha', descricao: 'Salários Intelipromo', fornecedor: 'Folha de Pagamento' },
    // COV Direto — Plano de Saúde (400000000)
    { bu_id: 1, conta_codigo: '400000000', valor: 32000, criterio: 'DIRETO', fonte: 'RH', descricao: 'Plano de Saúde Bank Fin BR', fornecedor: 'Unimed' },
    { bu_id: 2, conta_codigo: '400000000', valor: 28000, criterio: 'DIRETO', fonte: 'RH', descricao: 'Plano de Saúde Bank Fin US', fornecedor: 'Unimed' },
    { bu_id: 7, conta_codigo: '400000000', valor: 24000, criterio: 'DIRETO', fonte: 'RH', descricao: 'Plano de Saúde Outsourcing BR', fornecedor: 'Unimed' },
    { bu_id: 8, conta_codigo: '400000000', valor: 22000, criterio: 'DIRETO', fonte: 'RH', descricao: 'Plano de Saúde Outsourcing US', fornecedor: 'Unimed' },
    // COV Direto — Cloud (600000000)
    { bu_id: 10, conta_codigo: '600000000', valor: 45000, criterio: 'RATEIO_BU', fonte: 'Omie', descricao: 'AWS + Azure', fornecedor: 'AWS' },
    // COV Direto — Ferramentas (700000000)
    { bu_id: 10, conta_codigo: '700000000', valor: 18000, criterio: 'RATEIO_BU', fonte: 'Omie', descricao: 'Licenças GitHub/Jira', fornecedor: 'Atlassian' },
    { bu_id: 10, conta_codigo: '700000000', valor: 12000, criterio: 'RATEIO_BU', fonte: 'Omie', descricao: 'Slack Enterprise', fornecedor: 'Slack' },
    // COV Indireto — Cursos (430000000)
    { bu_id: 10, conta_codigo: '430000000', valor: 15000, criterio: 'RATEIO_BU', fonte: 'Omie', descricao: 'Udemy Business', fornecedor: 'Udemy' },
    // SG&A 1 — Financeiro/Administrativo (810000000)
    { bu_id: 10, conta_codigo: '810000000', valor: 85000, criterio: 'RATEIO_GERAL', fonte: 'Folha', descricao: 'Equipe Corporativa', fornecedor: 'Folha de Pagamento' },
    { bu_id: 10, conta_codigo: '810000000', valor: 12000, criterio: 'RATEIO_GERAL', fonte: 'Omie', descricao: 'Contabilidade', fornecedor: 'BDO' },
    // SG&A 6 — Comercial BR (860000000)
    { bu_id: 10, conta_codigo: '860000000', valor: 35000, criterio: 'RATEIO_GERAL', fonte: 'Folha', descricao: 'Equipe Comercial', fornecedor: 'Folha de Pagamento' },
    // SG&A 8 — Marketing (880000000)
    { bu_id: 10, conta_codigo: '880000000', valor: 22000, criterio: 'RATEIO_GERAL', fonte: 'Omie', descricao: 'Marketing Digital', fornecedor: 'Agência MKT' },
    // Custos Fixos — Aluguel (610000000)
    { bu_id: 10, conta_codigo: '610000000', valor: 42000, criterio: 'RATEIO_BU', fonte: 'Omie', descricao: 'Aluguel escritório', fornecedor: 'Imobiliária' },
    // Depreciação / D&A (1010000000)
    { bu_id: 10, conta_codigo: '1010000000', valor: 8500, criterio: 'RATEIO_GERAL', fonte: 'Contabilidade', descricao: 'Depreciação equipamentos', fornecedor: 'Contabilidade' },
  ];
  const insertCusto = db.prepare(
    'INSERT INTO custos_brutos (mes, ano, cenario, bu_id, conta_id, valor, criterio, fonte, descricao, fornecedor) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
  );
  for (const c of custos) {
    insertCusto.run(2, 2026, 'Real', c.bu_id, cid(c.conta_codigo), c.valor, c.criterio, c.fonte, c.descricao, c.fornecedor);
  }

  // ══════════════════════════════════════════
  // 7. Base DRE — dados consolidados Fev/2026
  // ══════════════════════════════════════════
  const buNames = bus.map(b => b.nome);
  const insertDre = db.prepare(
    'INSERT INTO base_dre (mes, ano, cenario, bu_nome, cod_dre, nivel_1, nivel_2, nivel_3, nivel_4, conta_nome, conta_cod, valor, fonte) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
  );

  // Para cada BU que tem receita, inserir linhas de DRE com cod_dre numéricos conforme documento
  const buReceitaMap: Record<number, { bruta: number; impostos: number }> = {};
  for (const r of receitasData) {
    if (!buReceitaMap[r.bu_id]) buReceitaMap[r.bu_id] = { bruta: 0, impostos: 0 };
    buReceitaMap[r.bu_id].bruta += r.receita_bruta;
    buReceitaMap[r.bu_id].impostos += r.impostos;
  }

  for (const [buIdStr, rec] of Object.entries(buReceitaMap)) {
    const buId = parseInt(buIdStr);
    const buNome = buNames[buId - 1];
    insertDre.run(2, 2026, 'Real', buNome, '1', 'RECEITA BRUTA', null, null, null, 'Receita Bruta', '100000001', rec.bruta, 'Importação');
    insertDre.run(2, 2026, 'Real', buNome, '2', 'IMPOSTOS', null, null, null, 'Impostos sobre Receita', '200000000', -rec.impostos, 'Importação');
  }

  // Custos por BU na DRE — usar hierarquia correta
  for (const c of custos) {
    const buNome = buNames[c.bu_id - 1];
    const conta = contas.find(co => co.codigo === c.conta_codigo);
    if (!conta) continue;

    // Determinar nivel_1 e nivel_2 pela hierarquia DRE
    let nivel_1 = 'COV';
    let nivel_2: string | null = 'COV DIRETO';
    let nivel_3: string | null = '1. Remuneração + Benefícios';
    const nivel_4: string | null = null;

    if (conta.cod_dre === '6') { nivel_1 = 'CUSTOS FIXOS'; nivel_2 = 'Ocupação'; nivel_3 = '5. Outros'; }
    else if (conta.cod_dre === '8') { nivel_1 = 'SG&A'; nivel_2 = conta.nome; nivel_3 = null; }
    else if (conta.cod_dre === '10') { nivel_1 = 'DEPRECIAÇÃO / D&A'; nivel_2 = null; nivel_3 = null; }
    else if (conta.cod_dre === '0') { nivel_1 = 'NÃO RECORRENTES'; nivel_2 = null; nivel_3 = null; }
    else if (conta.criterio_rateio === 'RATEIO_BU') { nivel_2 = 'COV DIRETO'; nivel_3 = '2. Outros'; }

    insertDre.run(2, 2026, 'Real', buNome, conta.cod_dre, nivel_1, nivel_2, nivel_3, nivel_4, conta.nome, conta.codigo, -c.valor, c.fonte);
  }

  // ══════════════════════════════════════════
  // 8. Logs de processamento iniciais
  // ══════════════════════════════════════════
  const insertLog = db.prepare(
    'INSERT INTO log_processamento (modulo, acao, arquivo_nome, linhas_processadas, status) VALUES (?, ?, ?, ?, ?)'
  );
  insertLog.run('Sistema', 'Inicialização', null, 0, 'OK');
  insertLog.run('Receitas', 'Importação Mock', 'receitas_fev2026.xlsx', 17, 'OK');
  insertLog.run('Custos', 'Importação Mock', 'custos_fev2026.xlsx', 26, 'OK');
  insertLog.run('DRE', 'Consolidação', null, 45, 'OK');

  // ══════════════════════════════════════════
  // 9. Permissões — usuários padrão
  // ══════════════════════════════════════════
  const insertPermissao = db.prepare(
    'INSERT INTO permissoes (usuario, senha_hash, role, bus_permitidas) VALUES (?, ?, ?, ?)'
  );
  insertPermissao.run('admin', 'luby2026', 'admin', null);
  insertPermissao.run('finance', 'finance2026', 'finance', null);
  insertPermissao.run('viewer', 'viewer2026', 'viewer', 'Bank Fin BR,Bank Fin US');

  // ══════════════════════════════════════════
  // 10. Provisionamentos — dados exemplo
  // ══════════════════════════════════════════
  const insertProv = db.prepare(
    'INSERT INTO provisionamentos (descricao, fornecedor, valor_total, data_inicio, meses_total, bu_id, conta_id, criterio, ativo) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
  );
  insertProv.run('Licença Anual AWS Enterprise', 'AWS', 360000, '2026-01-01', 12, 10, cid('600000000'), 'RATEIO_BU', 1);
  insertProv.run('Contrato Anual Atlassian', 'Atlassian', 96000, '2026-01-01', 12, 10, cid('700000000'), 'RATEIO_BU', 1);
  insertProv.run('Seguro D&O Diretoria', 'Porto Seguro', 48000, '2026-01-01', 12, 10, cid('810000000'), 'RATEIO_GERAL', 1);

  // ══════════════════════════════════════════
  // 11. Plano de Saúde — dados exemplo Fev/2026
  // ══════════════════════════════════════════
  const insertPS = db.prepare(
    'INSERT INTO plano_saude (colaborador_id, mes, ano, tipo_plano, valor_total) VALUES (?, ?, ?, ?, ?)'
  );
  for (let i = 1; i <= 25; i++) {
    const tipo = i % 3 === 0 ? 'Enfermaria' : i % 3 === 1 ? 'Apartamento' : 'VIP';
    const valor = tipo === 'VIP' ? 1200 : tipo === 'Apartamento' ? 850 : 550;
    insertPS.run(i, 2, 2026, tipo, valor);
  }

  // ══════════════════════════════════════════
  // 12. De-Para DT — mapeamento DT colaboradores
  // ══════════════════════════════════════════
  const insertDeparaDt = db.prepare(
    'INSERT INTO depara_dt (colaborador, lider_bu, bu_id, vigente_de, vigente_ate) VALUES (?, ?, ?, ?, ?)'
  );
  insertDeparaDt.run('Daniel Oliveira', 'Cristovão', 3, '2024-01-01', null);
  insertDeparaDt.run('Elena Ferreira', 'Cristovão', 3, '2023-04-20', null);
  insertDeparaDt.run('Ricardo Lopes', 'Cristovão', 3, '2021-11-01', null);
  insertDeparaDt.run('Felipe Santos', 'Lucas', 4, '2021-08-01', null);
  insertDeparaDt.run('Thiago Monteiro', 'Lucas', 4, '2020-09-01', null);
  insertDeparaDt.run('Gabriela Lima', 'Nikolas', 5, '2023-02-15', null);
  insertDeparaDt.run('Vanessa Ribeiro', 'Nikolas', 5, '2024-03-01', null);
  insertDeparaDt.run('Henrique Alves', 'Salatiel', 6, '2020-05-01', null);
  insertDeparaDt.run('William Torres', 'Salatiel', 6, '2025-02-01', null);

  // ══════════════════════════════════════════
  // 13. Histórico Classificação Omie — dados exemplo
  // ══════════════════════════════════════════
  const insertHistOmie = db.prepare(
    'INSERT INTO historico_classificacao_omie (fornecedor, categoria_omie, estrutura, conta_id, bu_id, confirmado_por) VALUES (?, ?, ?, ?, ?, ?)'
  );
  insertHistOmie.run('AWS', 'Cloud Computing', 'COV Direto', cid('600000000'), 10, 'admin');
  insertHistOmie.run('Atlassian', 'Software License', 'COV Direto', cid('700000000'), 10, 'admin');
  insertHistOmie.run('Slack', 'Software License', 'COV Direto', cid('700000000'), 10, 'admin');
  insertHistOmie.run('Udemy', 'Treinamento', 'COV Indireto', cid('430000000'), 10, 'admin');
  insertHistOmie.run('BDO', 'Consultoria Contábil', 'SG&A', cid('810000000'), 10, 'admin');
  insertHistOmie.run('Agência MKT', 'Marketing', 'SG&A', cid('880000000'), 10, 'admin');
  insertHistOmie.run('Imobiliária', 'Ocupação', 'Custos Fixos', cid('610000000'), 10, 'admin');
  insertHistOmie.run('LinkedIn Corporation', 'Sistemas', 'SG&A', cid('820000000'), 10, 'admin');
  insertHistOmie.run('HubSpot', 'CRM', 'SG&A', cid('880000000'), 10, 'admin');
}
