# Checklist FP&A Luby - Documento Tecnico vs Implementacao

## 14 BUs EXATAS
| BU | Status |
|---|---|
| Bank Fin BR | ✅ Implementado |
| Bank Fin US | ✅ Implementado |
| DT-Cristovao | ✅ Implementado |
| DT-Lucas | ✅ Implementado |
| DT-Nikolas | ✅ Implementado |
| DT-Salatiel | ✅ Implementado |
| Outsourcing BR | ✅ Implementado |
| Outsourcing US | ✅ Implementado |
| P&D | ✅ Implementado |
| Corporativo | ✅ Implementado |
| Corporativo Provisao | ✅ Implementado |
| Cyber & Privacy | ✅ Implementado |
| Eyna | ✅ Implementado |
| Intelipromo | ✅ Implementado |

## 14 MODULOS REQUERIDOS

| Modulo | Status | Pagina | API | Notas |
|---|---|---|---|---|
| M1: Dashboard P&L/DRE | ✅ Implementado | /dashboard | /api/dashboard | Filtros mes/ano/cenario/BU, KPIs, grafico P&L por BU, tabela DRE hierarquica |
| M2: Import Timesheet | ✅ Implementado | /import/timesheet | /api/import/timesheet | Upload .xlsx, validacao colunas, preview, HC Ponderado calculado no motor |
| M3: Import Receitas | ✅ Implementado | /import/receitas | /api/import/receitas | Upload .xlsx, mapeamento colunas, calculo receita liquida |
| M4: Import Despesas Omie | ✅ Implementado | /import/despesas | /api/import/despesas | Upload .xlsx, auto-classificacao via historico_classificacao_omie |
| M5: Motor Rateio | ✅ Implementado | /rateios | /api/rateios/processar | SSE streaming, 4 tipos de rateio, validacoes, SHA-256, ociosidade |
| M6: Cadastro De-Para | ✅ Implementado | /depara | /api/depara | CRUD completo, busca, fuzzy matching (P1), paginacao |
| M7: Visao Pessoas DT | ✅ Implementado | /depara-dt | /api/depara-dt | CRUD depara_dt, mapeamento colaborador-lider-BU com vigencia |
| M8: Cadastro Colaboradores | ✅ Implementado | /colaboradores | /api/colaboradores | CRUD, filtros BU/cargo/status, ordenacao |
| M9: Import Plano de Saude | ✅ Implementado | /import/plano-saude | /api/import/plano-saude | Upload CSV/XLSX, vinculacao por nome, lista de nao-vinculados |
| M10: Provisionamentos/DPA | ✅ Implementado | /provisionamentos | /api/provisionamentos | CRUD + geracao automatica de parcelas por mes/ano |
| M11: Custos Brutos | ✅ Implementado | /custos | /api/custos | CRUD, filtros mes/ano/BU/cenario, cadastro manual + visualizacao |
| M12: Plano de Contas | ✅ Implementado | /plano-contas | /api/plano-contas | Hierarquia DRE parametrizavel, CRUD com niveis e tipos |
| M13: Permissoes de Acesso | ✅ Implementado | /permissoes | /api/permissoes | Roles admin/finance/viewer, BUs permitidas por usuario |
| M14: Auditoria e Historico | ✅ Implementado | /audit | /api/audit | Log processamento com hash SHA-256, cards resumo |

## 10 PROBLEMAS (P1-P10)

| Problema | Status | Notas |
|---|---|---|
| P1: Fuzzy matching De-Para | ✅ Implementado | Levenshtein distance + normalizacao, endpoint ?fuzzy=nome retorna sugestoes com score |
| P2: DT-1/DT-2 via depara_dt | ✅ Implementado | Tabela depara_dt + pagina Visao DT com CRUD e vigencia |
| P3: Plano Saude vinculado nome/CPF | ✅ Implementado | Import Plano Saude com vinculacao por nome do colaborador |
| P4: Classificacao Omie automatica | ✅ Implementado | historico_classificacao_omie com lookup por fornecedor no import de despesas |
| P5: Provisionamentos DPA | ✅ Implementado | Pagina + API com geracao automatica de parcelas mensais |
| P6: Zero planilhas, tudo em banco | ✅ Implementado | SQLite (better-sqlite3) com 14 tabelas, dados persistidos |
| P7: Log com hash SHA-256 | ✅ Implementado | Hash gerado no motor de rateios, exibido na auditoria |
| P8: Ociosidade calculada | ✅ Implementado | Motor calcula colaboradores ativos sem horas no periodo |
| P9: Motor de rateio em banco | ✅ Implementado | Rateios persistidos na tabela rateios, nao recriados do zero |
| P10: Validacao colaboradores inativos | ✅ Implementado | Motor detecta inativos no timesheet e retorna lista |

## SCHEMA BANCO (13+ TABELAS)

| Tabela | Status | Notas |
|---|---|---|
| bus | ✅ Implementado | 14 BUs com tipo e pais |
| colaboradores | ✅ Implementado | 25 colaboradores mock com valor_hora |
| depara | ✅ Implementado | 40 mapeamentos cliente/projeto |
| depara_dt | ✅ Implementado | 9 mapeamentos DT com vigencia + seed data |
| plano_contas | ✅ Implementado | 19 contas hierarquicas (2 niveis) |
| plano_saude | ✅ Implementado | 25 registros seed Fev/2026 |
| rateios | ✅ Implementado | HC Ponderado, 4 tipos rateio |
| custos_brutos | ✅ Implementado | 26 registros seed + CRUD |
| provisionamentos | ✅ Implementado | 3 provisionamentos seed + geracao parcelas |
| historico_classificacao_omie | ✅ Implementado | 7 registros seed para auto-classificacao |
| base_dre | ✅ Implementado | DRE consolidado com dados mock |
| permissoes | ✅ Implementado | 3 usuarios (admin/finance/viewer) |
| log_processamento | ✅ Implementado | Com campo hash_sha256 |
| receitas | ✅ Implementado | 17 receitas Fev/2026 (~R$4M) |

## 4 TIPOS DE RATEIO

| Tipo | Status | Notas |
|---|---|---|
| HC_Ponderado | ✅ Implementado | (horas_proj / horas_geral) * quant_linhas |
| Rateio Geral | ✅ Implementado | HC(X) / sum(HC todos) = 1.0, para SG&A, D&A |
| Rateio BU | ✅ Implementado | HC(X) / sum(HC mesma BU) = 1.0 por BU, para COV Indireto |
| Rateio BR/US | ✅ Implementado | Separacao Nacional/Internacional por pais da BU |
| Rateio Outsourcing | ✅ Implementado | Apenas BUs tipo Outsourcing por pais |

## VALIDACOES OBRIGATORIAS

| Validacao | Status | Notas |
|---|---|---|
| sum(HC_Ponderado colab) ≈ 1.0 | ✅ Implementado | Tolerancia ±0.001, exibido no resumo |
| sum(Rateio_Geral) = 1.0 | ✅ Implementado | Tolerancia ±0.0001, validado e exibido |
| sum(Rateio_BU) = 1.0 por BU | ✅ Implementado | Validado para cada BU processada |
| Todos colaboradores com BU | ✅ Implementado | FK obrigatoria bu_id em colaboradores |
| Todos projetos com De-Para | ✅ Implementado | Contagem unmapped_count na API |

## HIERARQUIA DRE

| Nivel | Status | Notas |
|---|---|---|
| cod=1: Receita Bruta | ✅ Implementado | |
| cod=1.1: Impostos | ✅ Implementado | PIS+Cofins+ISS+IR+CSLL |
| Receita Liquida (calculado) | ✅ Implementado | RB - Impostos |
| cod=2: COV Direto | ✅ Implementado | Salarios, Beneficios, Plano Saude |
| cod=3: COV Indireto | ✅ Implementado | Infra, Treinamentos |
| Margem Contribuicao (calculado) | ✅ Implementado | RL - COV |
| cod=5: SG&A | ✅ Implementado | Administrativo, Comercial, Marketing |
| EBITDA (calculado) | ✅ Implementado | MC - SG&A |
| cod=7: Custos Fixos | ✅ Implementado | Aluguel, Depreciacao |
| D&A | ✅ Implementado | Dentro de Custos Fixos (Depreciacao) |

## STACK DEFINIDA

| Tecnologia | Status |
|---|---|
| Next.js (App Router) | ✅ Next.js 16.2.1 |
| TypeScript | ✅ TypeScript 5 |
| Tailwind CSS | ✅ Tailwind CSS 4 |
| SQLite (better-sqlite3) | ✅ WAL mode, FK ON |
| Auth por senha | ✅ Cookie-based, senha luby2026 |

## FLUXO 10 ETAPAS

| Etapa | Status | Rota |
|---|---|---|
| 1. Upload Timesheet | ✅ | /import/timesheet |
| 2. Resolver De-Para | ✅ | /depara (fuzzy matching) |
| 3. Upload Plano Saude | ✅ | /import/plano-saude |
| 4. Upload Despesas Omie | ✅ | /import/despesas |
| 5. Provisionamentos | ✅ | /provisionamentos |
| 6. Upload Receitas | ✅ | /import/receitas |
| 7. Processar Rateios | ✅ | /rateios |
| 8. Dashboard P&L | ✅ | /dashboard |

## NOTAS DE IMPLEMENTACAO

- **Build**: `npm run build` passa sem erros
- **Banco**: SQLite recriado automaticamente ao iniciar (14 tabelas + seed data)
- **Tema**: Dark theme consistente (gray-950/900/800)
- **Navegacao**: Sidebar com todos os 14 modulos acessiveis
- **Middleware**: Todas as rotas protegidas por autenticacao
- **SSE**: Motor de rateios usa Server-Sent Events para progresso em tempo real
- **Fuzzy**: Algoritmo Levenshtein + normalizacao para De-Para
- **SHA-256**: Hash criptografico gerado e persistido em cada processamento
