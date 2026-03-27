# Sistema FP&A Luby Software — Documento de Entrega

**Versão:** 1.0
**Data:** 27 de Março de 2026
**Desenvolvido por:** BorisIA (Renan Bertolini / B2H4.ai)
**Repositório:** https://github.com/lostmayara-B2H4/luby-fpa

---

## 1. Resumo Executivo

O Sistema FP&A Luby Software é uma plataforma completa de Planejamento Financeiro e Análise (Financial Planning & Analysis) desenvolvida para substituir processos manuais baseados em planilhas Excel. O sistema centraliza toda a operação financeira da Luby Software em uma aplicação web moderna, cobrindo desde a importação de dados (timesheet, receitas, despesas, plano de saúde) até a geração automatizada da DRE (Demonstração do Resultado do Exercício) por Business Unit, com motor de rateio de custos indiretos e auditoria com hash SHA-256.

A plataforma resolve 10 problemas críticos identificados no documento técnico, incluindo fuzzy matching para De-Para de clientes, classificação automática de despesas do Omie, provisionamentos com geração automática de parcelas, e um motor de rateio que distribui custos indiretos com 4 critérios distintos (Geral, BU, BR/US, Outsourcing), garantindo que a soma dos rateios seja sempre 1.0. O resultado é um sistema que elimina erros manuais, provê rastreabilidade completa e permite análise financeira em tempo real para as 14 Business Units da Luby.

---

## 2. Escopo Entregue

### 2.1 Módulos Desenvolvidos (M1–M14)

| Módulo | Nome | Rota | Status | Descrição |
|--------|------|------|--------|-----------|
| M1 | Dashboard P&L/DRE | `/dashboard` | ✅ Completo | KPIs (RB, RL, EBITDA, Margem), gráfico P&L por BU, tabela DRE hierárquica, filtros mês/ano/cenário/BU |
| M2 | Import Timesheet | `/import/timesheet` | ✅ Completo | Upload .xlsx, validação de colunas, preview de dados, mapeamento automático de BU |
| M3 | Import Receitas | `/import/receitas` | ✅ Completo | Upload .xlsx, mapeamento de colunas, cálculo automático de receita líquida |
| M4 | Import Despesas Omie | `/import/despesas` | ✅ Completo | Upload .xlsx, auto-classificação via histórico Omie, lista de não-classificados |
| M5 | Motor de Rateio | `/rateios` | ✅ Completo | SSE streaming em 6 etapas, 4 tipos de rateio, validações, hash SHA-256 |
| M6 | Cadastro De-Para | `/depara` | ✅ Completo | CRUD completo, busca textual, fuzzy matching Levenshtein, contagem de não-mapeados |
| M7 | Visão Pessoas DT | `/depara-dt` | ✅ Completo | CRUD depara_dt, mapeamento colaborador→líder→BU com datas de vigência |
| M8 | Cadastro Colaboradores | `/colaboradores` | ✅ Completo | CRUD, filtros por BU/cargo/status, ordenação, paginação |
| M9 | Import Plano de Saúde | `/import/plano-saude` | ✅ Completo | Upload CSV/XLSX, vinculação por nome do colaborador, lista de não-vinculados |
| M10 | Provisionamentos/DPA | `/provisionamentos` | ✅ Completo | CRUD com geração automática de parcelas mensais |
| M11 | Custos Brutos | `/custos` | ✅ Completo | CRUD, filtros mês/ano/BU/cenário, cadastro manual e visualização |
| M12 | Plano de Contas | `/plano-contas` | ✅ Completo | Hierarquia DRE parametrizável, CRUD com níveis e tipos |
| M13 | Permissões de Acesso | `/permissoes` | ✅ Completo | Roles admin/finance/viewer, BUs permitidas por usuário |
| M14 | Auditoria e Histórico | `/audit` | ✅ Completo | Log de processamento com hash SHA-256, cards de resumo |

### 2.2 Problemas Resolvidos (P1–P10)

| # | Descrição Original | Solução Implementada | Status |
|---|--------------------|-----------------------|--------|
| P1 | Fuzzy matching no De-Para | Algoritmo Levenshtein + normalização de texto. Endpoint `?fuzzy=nome` retorna sugestões com score (threshold > 0.4) | ✅ |
| P2 | Separação DT-1/DT-2 via depara_dt | Tabela `depara_dt` com mapeamento colaborador→líder→BU com datas de vigência | ✅ |
| P3 | Plano de Saúde vinculado por nome/CPF | Import com vinculação automática por nome do colaborador | ✅ |
| P4 | Classificação automática Omie | Tabela `historico_classificacao_omie` com lookup por fornecedor no import de despesas | ✅ |
| P5 | Provisionamentos DPA | Página + API com geração automática de parcelas mensais a partir de contratos anuais | ✅ |
| P6 | Zero planilhas, tudo em banco | SQLite (better-sqlite3) com 15 tabelas, dados 100% persistidos | ✅ |
| P7 | Log com hash SHA-256 | Hash criptográfico gerado a cada processamento de rateios, persistido na auditoria | ✅ |
| P8 | Ociosidade calculada | Motor detecta colaboradores ativos sem horas no período e calcula ociosidade | ✅ |
| P9 | Motor de rateio em banco | Rateios persistidos na tabela `rateios`, não recalculados do zero a cada consulta | ✅ |
| P10 | Validação de colaboradores inativos | Motor detecta colaboradores inativos que aparecem no timesheet e retorna lista | ✅ |

### 2.3 Banco de Dados

| Tabela | Registros Mock | Descrição |
|--------|---------------|-----------|
| `bus` | 14 | Business Units com tipo (Produto, DT, Outsourcing, P&D, Corporativo) e país |
| `colaboradores` | 25 | Colaboradores com cargo, nível, valor/hora, tipo de contrato, BU |
| `depara` | 40 | Mapeamento De→Para de clientes e projetos com classificação comercial |
| `depara_dt` | 9 | Mapeamento colaborador→líder DT com datas de vigência |
| `plano_contas` | 19 | Plano de contas hierárquico (2 níveis) com critério de rateio |
| `plano_saude` | 25 | Registros de plano de saúde por colaborador (Fev/2026) |
| `rateios` | 15 | Rateios calculados com HC Ponderado e 4 tipos de rateio |
| `custos_brutos` | 26 | Custos por BU, conta, cenário (salários, benefícios, infra, SG&A) |
| `provisionamentos` | 3 | Provisionamentos anuais (AWS, Atlassian, D&O) |
| `historico_classificacao_omie` | 7 | Histórico de classificação automática por fornecedor |
| `base_dre` | 59 | DRE consolidado por BU, conta, nível hierárquico |
| `receitas` | 17 | Receitas por cliente/projeto (Fev/2026, ~R$ 4M) |
| `log_processamento` | 4 | Logs de processamento com hash SHA-256 |
| `permissoes` | 3 | Usuários (admin, finance, viewer) com roles e BUs permitidas |

---

## 3. Arquitetura Técnica

### 3.1 Stack Tecnológico

| Camada | Tecnologia | Versão |
|--------|-----------|--------|
| Framework | Next.js (App Router) | 16.2.1 |
| Linguagem | TypeScript | 5.x |
| Frontend | React | 19.2.4 |
| Banco de dados | SQLite (better-sqlite3) | 12.8.0 |
| Estilização | Tailwind CSS | 4.x |
| Componentes UI | Radix UI (Dialog, Select, Tabs, Progress) | 1.x–2.x |
| Ícones | Lucide React | 1.7.0 |
| Gráficos | Recharts | 3.8.1 |
| Excel I/O | XLSX (SheetJS) | 0.18.5 |
| CSV I/O | PapaParse | 5.5.3 |
| Autenticação | Cookie-based (httpOnly, secure, sameSite) | — |

### 3.2 Estrutura de Arquivos

```
luby-fpa/
├── src/
│   ├── app/
│   │   ├── api/
│   │   │   ├── auth/login/route.ts
│   │   │   ├── dashboard/route.ts
│   │   │   ├── rateios/route.ts
│   │   │   ├── rateios/processar/route.ts
│   │   │   ├── depara/route.ts
│   │   │   ├── depara-dt/route.ts
│   │   │   ├── colaboradores/route.ts
│   │   │   ├── custos/route.ts
│   │   │   ├── plano-contas/route.ts
│   │   │   ├── provisionamentos/route.ts
│   │   │   ├── permissoes/route.ts
│   │   │   ├── audit/route.ts
│   │   │   └── import/
│   │   │       ├── timesheet/route.ts
│   │   │       ├── receitas/route.ts
│   │   │       ├── despesas/route.ts
│   │   │       └── plano-saude/route.ts
│   │   ├── dashboard/page.tsx
│   │   ├── login/page.tsx
│   │   ├── rateios/page.tsx
│   │   ├── depara/page.tsx
│   │   ├── depara-dt/page.tsx
│   │   ├── colaboradores/page.tsx
│   │   ├── custos/page.tsx
│   │   ├── plano-contas/page.tsx
│   │   ├── provisionamentos/page.tsx
│   │   ├── permissoes/page.tsx
│   │   ├── audit/page.tsx
│   │   ├── import/{timesheet,receitas,despesas,plano-saude}/page.tsx
│   │   ├── layout.tsx
│   │   ├── page.tsx
│   │   └── globals.css
│   ├── components/
│   │   ├── LayoutShell.tsx
│   │   └── Sidebar.tsx
│   ├── lib/
│   │   ├── db.ts          # Schema, migrations, seed data
│   │   ├── auth.ts        # Login/logout, cookie management
│   │   └── utils.ts       # Formatação moeda/percentual
│   └── middleware.ts       # Proteção de rotas
├── data/
│   └── luby-fpa.db        # Banco SQLite (WAL mode)
├── package.json
├── tsconfig.json
└── next.config.ts
```

### 3.3 Hierarquia DRE Implementada

```
Receita Bruta (cod=1)
  ├── (−) Impostos (cod=1.1)          [PIS + Cofins + ISS + IR + CSLL]
  └── (=) Receita Líquida (cod=1.2)   [RB − Impostos]
(−) COV Direto (cod=2)
  ├── Salários e Encargos (cod=2.1)
  ├── Benefícios (cod=2.2)
  └── Plano de Saúde (cod=2.3)
(−) COV Indireto (cod=3)
  ├── Infra e Ferramentas (cod=3.1)
  └── Treinamentos (cod=3.2)
(=) Margem de Contribuição (cod=4)     [RL − COV Direto − COV Indireto]
(−) SG&A (cod=5)
  ├── Administrativo (cod=5.1)
  ├── Comercial (cod=5.2)
  └── Marketing (cod=5.3)
(=) EBITDA (cod=6)                      [MC − SG&A]
(−) Custos Fixos (cod=7)
  ├── Aluguel e Condomínio (cod=7.1)
  └── Depreciação (cod=7.2)            [D&A]
(=) EBIT                                [EBITDA − D&A]
```

### 3.4 Motor de Rateio

O motor de rateio processa a alocação de custos indiretos em 6 etapas via SSE (Server-Sent Events):

**Tipo 1 — HC Ponderado (Headcount Ponderado)**
```
quant_linhas = número de linhas do timesheet por colaborador
HC_Ponderado = (horas_proj / horas_geral) × quant_linhas
```

**Tipo 2 — Rateio Geral** (para SG&A, D&A)
```
Rateio_Geral(i) = HC_Ponderado(i) / Σ(HC_Ponderado_todos)
Σ(Rateio_Geral) = 1.000000
```

**Tipo 3 — Rateio BU** (para COV Indireto)
```
Rateio_BU(i) = HC_Ponderado(i) / Σ(HC_Ponderado_mesma_BU)
Σ(Rateio_BU) = 1.0 por BU
```

**Tipo 4 — Rateio BR/US e Outsourcing** (separação geográfica)
```
Rateio_BR_US(i) = HC_Ponderado(i) / Σ(HC_Ponderado_mesmo_país)
Rateio_Outsourcing(i) = HC_Ponderado(i) / Σ(HC_Ponderado_outsourcing_mesmo_país)
```

---

## 4. Resultados dos Testes

### 4.1 Testes Funcionais

| # | Teste | Resultado | Detalhes |
|---|-------|-----------|----------|
| 1 | Banco de dados — tabelas | ✅ PASSOU | 15 tabelas encontradas: bus, sqlite_sequence, plano_contas, colaboradores, depara, depara_dt, plano_saude, rateios, custos_brutos, provisionamentos, historico_classificacao_omie, base_dre, receitas, log_processamento, permissoes |
| 2 | 14 BUs cadastradas | ✅ PASSOU | 14 BUs: Bank Fin BR, Bank Fin US, Corporativo, Corporativo Provisão, Cyber & Privacy, DT-Cristovão, DT-Lucas, DT-Nikolas, DT-Salatiel, Eyna, Intelipromo, Outsourcing BR, Outsourcing US, P&D |
| 3 | Dados mock — volumes | ✅ PASSOU | colaboradores: 25, depara: 40, receitas: 17, custos_brutos: 26, provisionamentos: 3, plano_contas: 19, permissoes: 3, log_processamento: 4, depara_dt: 9, plano_saude: 25, historico_classificacao_omie: 7, base_dre: 59 |
| 4 | Motor de rateio — API POST | ✅ PASSOU | 15 registros processados em 6 etapas via SSE. Validação: Σ(Rateio_Geral)=1.000000, Σ(HC)=15.0000, rateio_geral_valido=true, rateio_bu_valido=true |
| 5 | API Dashboard — dados | ✅ PASSOU | RB: R$ 4.000.000 \| RL: R$ 3.580.000 \| EBITDA: R$ 1.930.500 \| Margem EBITDA: 53,9% |
| 6 | Fuzzy matching De-Para | ✅ PASSOU | Busca "BANCO BRASIL" retornou 3 sugestões fuzzy com scores: 0.80, 0.58, 0.58 |
| 7 | Rateio Σ=1.0 | ✅ PASSOU | Σ(Rateio_Geral) = 1.0000000000000002 (dentro da tolerância ±0.001) |
| 8 | TypeScript build | ✅ PASSOU | `npm run build` concluído sem erros. Todas as 14 páginas compiladas com sucesso |
| 9 | Rotas de página (14) | ✅ PASSOU | Todas retornaram HTTP 200: dashboard, import/timesheet, import/receitas, import/despesas, import/plano-saude, depara, depara-dt, colaboradores, custos, provisionamentos, plano-contas, rateios, permissoes, audit |
| 10 | Rotas de API (10) | ✅ PASSOU | Todas retornaram HTTP 200: api/dashboard, api/rateios, api/depara, api/depara-dt, api/colaboradores, api/custos, api/plano-contas, api/provisionamentos, api/permissoes, api/audit |

### 4.2 Validações do Motor de Rateio

| Validação | Resultado | Valor |
|-----------|-----------|-------|
| Σ(Rateio_Geral) de todos os projetos = 1.0 | ✅ Válido | 1.0000000000000002 |
| Σ(Rateio_BU) por BU = 1.0 | ✅ Válido | Bank Fin BR: 1.0, Bank Fin US: 1.0, DT-Cristovão: 1.0, DT-Lucas: 1.0, Outsourcing BR: ~1.0, Outsourcing US: 1.0, P&D: 1.0, Corporativo: 1.0, Cyber & Privacy: 1.0 |
| HC_Ponderado por colaborador | ✅ Válido | Exemplo: Ana Silva=2.0, Bruno Almeida=1.0, Camila Souza=2.0, Carlos Santos=2.0, Fernanda Lima=1.0 |
| Total de registros processados | ✅ | 15 registros para Fev/2026 |

### 4.3 Dados Mock — Fevereiro/2026

| Indicador | Valor |
|-----------|-------|
| **Receita Bruta (RB)** | R$ 4.000.000 |
| **Impostos** | R$ 420.000 |
| **Receita Líquida (RL)** | R$ 3.580.000 |
| **EBITDA** | R$ 1.930.500 |
| **Margem EBITDA** | 53,9% |
| **Custos Brutos Totais** | R$ 1.649.500 |
| **Total de BUs** | 14 |
| **Total de Colaboradores** | 25 |
| **Total de Projetos (De-Para)** | 40 |

---

## 5. Manual de Uso

### 5.1 Acesso ao Sistema

- **URL:** http://localhost:3001 (modo desenvolvimento)
- **Senha padrão:** `luby2026`
- **Fluxo:** Acessar URL → Digitar senha → Clicar "Entrar" → Redirecionado ao Dashboard
- **Usuários disponíveis:** admin (luby2026), finance (finance2026), viewer (viewer2026)

### 5.2 Fluxo Mensal (8 Etapas)

| Etapa | Ação | Rota | Descrição |
|-------|------|------|-----------|
| 1 | Upload Timesheet | `/import/timesheet` | Importar planilha .xlsx com horas trabalhadas por colaborador/projeto |
| 2 | Resolver De-Para | `/depara` | Mapear clientes/projetos do timesheet para nomenclatura padrão. Usar fuzzy matching para sugestões |
| 3 | Upload Plano de Saúde | `/import/plano-saude` | Importar planilha com valores de plano de saúde por colaborador |
| 4 | Upload Despesas Omie | `/import/despesas` | Importar despesas do ERP Omie. Sistema auto-classifica por fornecedor |
| 5 | Provisionamentos | `/provisionamentos` | Verificar e gerar parcelas mensais de contratos anuais |
| 6 | Upload Receitas | `/import/receitas` | Importar receitas por cliente/projeto. Receita líquida calculada automaticamente |
| 7 | Processar Rateios | `/rateios` | Executar motor de rateio — distribui custos indiretos por 4 critérios |
| 8 | Visualizar Dashboard | `/dashboard` | Analisar KPIs, P&L por BU, DRE hierárquica com filtros |

### 5.3 Módulos Principais

**Dashboard** (`/dashboard`): Visão consolidada com 4 KPIs (RB, RL, EBITDA, Margem), gráfico de barras P&L por BU e tabela DRE hierárquica. Filtros por mês, ano, cenário (Real/Budget/Forecast) e BU.

**Motor de Rateio** (`/rateios`): Processa alocação de custos indiretos via SSE (progresso em tempo real). Calcula 4 tipos de rateio e valida que Σ=1.0. Gera hash SHA-256 para auditoria.

**De-Para** (`/depara`): Mapeia nomenclaturas de clientes/projetos vindas do timesheet para nomenclatura padrão. Fuzzy matching sugere correspondências automaticamente com score de similaridade.

**Import Timesheet** (`/import/timesheet`): Upload de planilha .xlsx com colunas obrigatórias (colaborador, cliente, projeto, horas). Preview antes de confirmar importação.

**Import Despesas** (`/import/despesas`): Upload de despesas do Omie com auto-classificação por fornecedor baseada no histórico. Retorna lista de itens não-classificados para revisão manual.

**Colaboradores** (`/colaboradores`): CRUD completo com filtros por BU, cargo e status. Cada colaborador tem valor/hora, tipo de contrato (CLT/PJ) e BU associada.

**Plano de Contas** (`/plano-contas`): Estrutura hierárquica da DRE com 2 níveis. Cada conta tem código, tipo, critério de rateio e código DRE.

**Auditoria** (`/audit`): Log de todos os processamentos com data/hora, módulo, ação, status e hash SHA-256. Cards de resumo com estatísticas.

---

## 6. Como Instalar

### 6.1 Pré-requisitos

- **Node.js** 18+ (recomendado 22.x)
- **npm** 9+
- **Git**

### 6.2 Instalação

```bash
# Clonar o repositório
git clone https://github.com/lostmayara-B2H4/luby-fpa.git
cd luby-fpa

# Instalar dependências
npm install

# Iniciar em modo desenvolvimento
npm run dev
# → Acesse http://localhost:3000

# OU iniciar em porta específica
npm run dev -- -p 3001
# → Acesse http://localhost:3001

# Build de produção
npm run build
npm start
```

O banco de dados SQLite é criado automaticamente no primeiro acesso em `./data/luby-fpa.db` com dados mock para Fevereiro/2026.

### 6.3 Dados de Acesso

| Usuário | Senha | Role | BUs |
|---------|-------|------|-----|
| admin | `luby2026` | Administrador | Todas |
| finance | `finance2026` | Financeiro | Todas |
| viewer | `viewer2026` | Visualizador | Bank Fin BR, Bank Fin US |

Para alterar senhas, acesse `/permissoes` com o usuário admin.

---

## 7. Próximos Passos (Fase 2)

- **Deploy em produção:** Vercel (frontend) + Supabase ou Turso (banco PostgreSQL/SQLite remoto)
- **Autenticação Google OAuth:** Restringir acesso a domínio @luby.com.br com roles por email
- **IA para classificação Omie:** Integração com OpenAI para classificar automaticamente despesas não reconhecidas
- **Importação automática Omie:** Integração direta via API do Omie (eliminar upload manual)
- **App mobile:** PWA ou React Native para consulta de KPIs e aprovações
- **Cenários Budget/Forecast:** Permitir criação e comparação de cenários orçamentários
- **Alertas automáticos:** Notificações quando margem EBITDA cair abaixo de threshold definido
- **Exportação PDF/Excel:** Geração de relatórios DRE em formato PDF para diretoria
- **Multi-moeda:** Suporte a conversão USD/BRL para BUs internacionais
- **Histórico temporal:** Gráficos de tendência mês a mês com comparativo YoY

---

*Documento gerado automaticamente após validação completa do sistema em 27/03/2026.*
*Todos os valores apresentados na seção 4 são resultados reais dos testes executados contra o banco de dados.*
