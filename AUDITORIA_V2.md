# AUDITORIA TÉCNICA V2 — Luby FP&A
## Documento Original vs Sistema Implementado
**Data:** 2026-03-26 | **Auditor:** Claude Opus 4.6

---

## 1. CAMPOS EXATOS DAS FONTES DE DADOS

### 1.1 Import Timesheet (Arquivo 1/2/3)

O documento especifica que o Timesheet Consolidado possui:
- `IdDeveloper`, `Colaborador`, `Cargo`, `Cliente`, `Projeto`
- `TotalHorasGeral` (HH:MM), `TotalHorasPorProjeto` (HH:MM)
- `ValorTotalGeral`, `ValorTotalPorProjeto`, `BusinessUnitName`
- `Remuneração` (col 19), `Plano de Saúde` (col 20)
- `Projeto Ajustado` (col 24), `Cliente Ajustado` (col 25), `BU` (col 27)
- `Estrutura` (col 31): "COV D" ou "COV I"

**Implementado em:** `src/app/api/import/timesheet/route.ts`

| Campo Doc | Implementado? | Evidência |
|-----------|--------------|-----------|
| IdDeveloper | ❌ NÃO | REQUIRED_COLUMNS = ['colaborador', 'cliente', 'projeto', 'horas'] |
| Colaborador | ✅ SIM | colMap['colaborador'] |
| Cargo | ⚠️ PARCIAL | Opcional, não obrigatório |
| Cliente | ✅ SIM | colMap['cliente'] |
| Projeto | ✅ SIM | colMap['projeto'] |
| TotalHorasGeral (HH:MM) | ❌ NÃO | Não há distinção horas_geral vs horas_proj. Linha 109-110: ambos recebem mesmo valor |
| TotalHorasPorProjeto (HH:MM) | ❌ NÃO | Campo único 'horas' parseado como float, sem conversão HH:MM |
| Conversão HH:MM→decimal | ❌ NÃO | Linha 79: `parseFloat(String(row[colMap['horas']]))` — não trata "47:33" |
| ValorTotalGeral | ❌ NÃO | Não existe no import |
| ValorTotalPorProjeto | ❌ NÃO | Não existe no import |
| BusinessUnitName | ⚠️ PARCIAL | 'bu' é opcional, default bu_id=1 sem alerta |
| Remuneração (col 19) | ❌ NÃO | Campo não importado |
| Plano de Saúde (col 20) | ❌ NÃO | Campo não importado |
| Estrutura COV D/I (col 31) | ⚠️ PARCIAL | Campo existe mas não é calculado automaticamente |

**Aba específica "Timesheet Consolidado":** ❌ Lê a primeira aba (`workbook.SheetNames[0]`), não busca por nome.

### 1.2 Import Receitas (Arquivo 10)

| Item | Status | Evidência |
|------|--------|-----------|
| Lê aba "Planilha2" | ❌ NÃO | Lê primeira aba |
| Campos: Cliente Ajustado, BU Ajustada, Projeto Ajustado | ✅ SIM | colMap detecta por nome |
| Soma de Bruto, Impostos, Líquido | ✅ SIM | Mapeados corretamente |
| Validação Líquido = Bruto − Impostos | ⚠️ PARCIAL | Calcula se não fornecido, mas não valida discrepância |
| Alíquotas por regime tributário | ❌ NÃO | Nenhuma alíquota implementada |

### 1.3 Import Despesas Omie (Arquivo 8)

| Item | Status | Evidência |
|------|--------|-----------|
| Campos L-O (Estrutura/Conta/Fornecedor/BU) | ⚠️ PARCIAL | Detecta 'fornecedor', 'valor', 'bu', 'conta' — falta campo 'estrutura' explícito |
| Auto-classificação por histórico | ⚠️ PARCIAL | Match exato por fornecedor (linha 128). Sem fuzzy matching, sem scoring de confiança |
| Confirmação em batch pelo usuário | ❌ NÃO | Insere direto, não pausa para confirmação |
| "Aprovar tudo" em lote | ❌ NÃO | Não implementado |
| Aprendizado por confirmação | ❌ NÃO | Não salva novas classificações no histórico |

### 1.4 Import Plano de Saúde (Arquivo 7)

| Item | Status | Evidência |
|------|--------|-----------|
| Formato CSV Unimed | ⚠️ PARCIAL | Parser genérico xlsx, não específico Unimed |
| Campos: CNPJ, Titular, CPF, Tipo Dependência, Plano | ❌ NÃO | Busca apenas 'colaborador/nome' e 'valor' |
| Vinculação por CPF | ❌ NÃO | Vincula por nome normalizado (linha 96-97) |
| Tabela de valores por faixa etária | ❌ NÃO | Não implementada |
| Histórico mensal (uma aba por mês) | ❌ NÃO | Lê primeira aba |

---

## 2. REGRAS CRÍTICAS DO TIMESHEET

| Regra | Status | Evidência |
|-------|--------|-----------|
| AGRUPAMENTO Colaborador+ProjetoAjustado antes de calcular | ❌ NÃO | Insere cada linha raw diretamente (linhas 72-117). Sem agrupamento |
| horasGeral é o MESMO para todas as linhas do colaborador | ❌ NÃO | Linha 109-110: `horas_geral: horas, horas_proj: horas` — trata ambos como iguais |
| De-Para lookup na importação | ❌ NÃO | Não consulta tabela depara. Usa cliente/projeto brutos |
| DT-1/DT-2 resolução automática | ❌ NÃO | Não consulta tabela depara_dt na importação |
| Classificação COV D/I por lista de Líderes | ❌ NÃO | Não verifica líderes de BU |
| PAUSAR importação para nomes não mapeados | ❌ NÃO | Importa tudo sem pausa, ignora silenciosamente |
| Ociosidade = horasGeral − Σ(horasProj) | ❌ NÃO | Não calculada na importação |

---

## 3. FÓRMULA DO HC PONDERADO

**Documento:** `HC_Ponderado = (Horas_no_Projeto / Total_Horas_Colaborador_no_Mês) × Quant_Linhas_Apontamento`

**Validação pelo exemplo do documento:** Os valores do exemplo (Jonathas) batem com `HC = Horas_Projeto / Σ(Horas_todos_projetos)`, com Quant_Linhas=1 após agrupamento. A soma resulta em ≈1.0.

**Implementação** (`src/app/api/rateios/processar/route.ts` linhas ~95-110):
```js
// horasGeral = soma de TODOS os horas_proj do colaborador
horasGeralPorColab.set(row.colaborador, (...) + row.horas_proj);
// quantLinhas = contagem de linhas do colaborador
// HC = (horas_proj / horasGeral) * quantLinhas
row.hc_ponderado = (row.horas_proj / horasGeral) * quantLinhas;
```

| Item | Status | Problema |
|------|--------|---------|
| Fórmula base (horas_proj / total) | ✅ CORRETO | Divisão presente |
| Multiplicação por quant_linhas | ❌ INCORRETO | Multiplica por nº de linhas do colaborador → Σ(HC) = N (nº linhas), NÃO 1.0 |
| horasGeral = TotalHorasGeral do timesheet | ❌ INCORRETO | Soma horas_proj de todas as linhas em vez de usar o valor fixo do timesheet |

**RESULTADO:** Σ(HC_Ponderado por colaborador) = número de linhas, não ≈1.0. Fórmula está **ERRADA**.

---

## 4. OS 4 TIPOS DE RATEIO

### 4.1 Rateio Geral
- **Doc:** HC_pond(X) / Σ(HC de TODOS os projetos) = 1.000000
- **Implementação:** ✅ CORRETO (linha ~120): `rateioGeral = hc_ponderado / totalHcPonderado`
- **Porém:** depende do HC estar correto (que não está — ver item 3)

### 4.2 Rateio BU
- **Doc:** HC_pond(X) / Σ(HC de projetos da MESMA BU) = 1.0 por BU
- **Implementação:** ✅ CORRETO (linha ~140): agrupa por bu_id

### 4.3 Rateio BR/US
- **Doc:** HC_pond(X) / Σ(HC de projetos do mesmo TIPO — Nacional ou Internacional)
- **Implementação:** ⚠️ INCORRETO — Usa `bu.pais` (BR/US) da tabela bus. O documento diz que deve usar `tipo_faturamento` (Nacional/Internacional) da tabela depara/rateios, não o país da BU.

### 4.4 Rateio Outsourcing
- **Doc:** HC_pond(X) / Σ(HC de projetos de BU Outsourcing), =0 para não-Outsourcing
- **Implementação:** ⚠️ PARCIAL — Agrupa por país dentro de Outsourcing (linha ~150). Doc diz que é um único pool para todo Outsourcing, Σ=1.0

### 4.5 Regra TA Outsourcing 60/40
- **Doc:** Custos Outsourcing divididos 60% COV + 40% SG&A
- **Implementação:** ❌ NÃO IMPLEMENTADO — Nenhuma referência a 60/40 no código

---

## 5. HIERARQUIA DRE / PLANO DE CONTAS

### 5.1 Códigos DRE

| Código Doc | Nome Doc | Implementado como | Status |
|-----------|----------|-------------------|--------|
| cod=1 | RECEITA BRUTA | 'REC_BRUTA' | ⚠️ String diferente |
| cod=2 | IMPOSTOS | 'IMPOSTOS' | ⚠️ String diferente |
| — | RECEITA LÍQUIDA (calculado) | 'REC_LIQ' | ⚠️ String diferente |
| cod=4 | COV | 'COV_DIR' / 'COV_IND' | ⚠️ String diferente |
| — | MARGEM CONTRIBUIÇÃO (calculado) | 'MARG_CONTRIB' | ⚠️ String diferente |
| cod=6 | CUSTOS FIXOS | 'CUSTOS_FIXOS' | ⚠️ String diferente |
| — | MARGEM OPERACIONAL (calculado) | ❌ AUSENTE | ❌ NÃO EXISTE |
| cod=8 | SG&A | 'SGA' | ⚠️ String diferente |
| cod=10 | DEPRECIAÇÃO / D&A | ❌ AUSENTE | ❌ cod separado não existe |
| cod=0 | NÃO RECORRENTES | ❌ AUSENTE | ❌ NÃO EXISTE |
| — | EBITDA (calculado) | 'EBITDA' | ⚠️ String diferente |
| — | EBIT (calculado) | ❌ AUSENTE | ❌ NÃO EXISTE |

### 5.2 Plano de Contas — Detalhamento

**Documento define 40+ contas hierárquicas.** Implementação tem apenas 19:

| Nível | Documento | Implementado? |
|-------|-----------|--------------|
| COV DIRETO → 1. Remuneração por cargo (8 cargos) | ❌ NÃO | Apenas "Salários e Encargos" genérico |
| COV DIRETO → 2. Outros (Ociosidade, Cloud, etc.) | ❌ NÃO | Não existe |
| COV INDIRETO → 3. Remuneração Líderes | ❌ NÃO | "Infra e Ferramentas" genérico |
| COV INDIRETO → 4. Outros COV | ❌ NÃO | Não existe |
| SG&A 1 — Fin./Administrativo | ❌ NÃO | Apenas "Administrativo" genérico |
| SG&A 2 — Recrutamento & Seleção | ❌ NÃO | Não existe |
| SG&A 3 — DHO | ❌ NÃO | Não existe |
| SG&A 4 — Depto Pessoal | ❌ NÃO | Não existe |
| SG&A 5 — Incubadora | ❌ NÃO | Não existe |
| SG&A 6 — Comercial BR | ❌ NÃO | Apenas "Comercial" genérico |
| SG&A 7 — Comercial US | ❌ NÃO | Não existe |
| SG&A 8 — Marketing | ✅ SIM | Existe |
| SG&A — Diretoria | ❌ NÃO | Não existe |
| SG&A — PDD | ❌ NÃO | Não existe |
| SG&A — Corporativo | ❌ NÃO | Não existe |
| SG&A — Comercial BR Farm | ❌ NÃO | Não existe |
| SG&A — Segurança e Proteção de Dados | ❌ NÃO | Não existe |
| DEPRECIAÇÃO / D&A | ⚠️ PARCIAL | Existe como subconta de Custos Fixos, não como nível 1 |
| NÃO RECORRENTES | ❌ NÃO | Não existe |

### 5.3 Hierarquia nivel_3 e nivel_4

**Documento define 4 níveis:** nivel_1, nivel_2, nivel_3, nivel_4

**base_dre tem:** nivel_1, nivel_2, conta_nome — **falta nivel_3 e nivel_4**

---

## 6. ALÍQUOTAS ESPECÍFICAS

| Regime | Alíquota Doc | Implementado? |
|--------|-------------|--------------|
| Internacional | 0% | ❌ NÃO |
| Nacional/SP | PIS 0.65% + Cofins 3% + ISS 2% + IR 1.5% + CSLL 1% = 8.15% | ❌ NÃO |
| Nacional/Cornélio | Variação regional ISS | ❌ NÃO |
| Nacional/Manaus | Variação regional | ❌ NÃO |

**O import de receitas aceita impostos como valor bruto, sem calcular por alíquota.**

---

## 7. SCHEMA DO BANCO — CAMPOS FALTANTES

### 7.1 Tabela `colaboradores`

| Campo Doc | Presente? | Observação |
|-----------|----------|------------|
| data_demissao | ❌ NÃO | Falta na DDL |
| salario (R$) | ❌ NÃO | Só tem valor_hora |

### 7.2 Tabela `base_dre`

| Campo Doc | Presente? | Observação |
|-----------|----------|------------|
| nivel_3 | ❌ NÃO | Falta |
| nivel_4 | ❌ NÃO | Falta |
| conta_cod | ❌ NÃO | Falta (código numérico da conta) |

### 7.3 Tabela `permissoes`

| Campo Doc | Implementado como | Status |
|-----------|-------------------|--------|
| email | usuario | ⚠️ Nome diferente |
| nivel (all/bu) | role (admin/finance/viewer) | ⚠️ Esquema diferente |
| bus (array TEXT[]) | bus_permitidas (TEXT) | ⚠️ Formato diferente |

### 7.4 Tabela `log_processamento`

| Campo Doc | Presente? |
|-----------|----------|
| mes | ❌ NÃO |
| ano | ❌ NÃO |
| cenario | ❌ NÃO |
| usuario | ❌ NÃO |

### 7.5 Tabela `rateios`

| Campo Doc | Presente? | Observação |
|-----------|----------|------------|
| remuneracao | ✅ SIM | |
| plano_saude | ⚠️ DIFERENTE | Implementado como `plano_saude_val` |

---

## 8. PROBLEMAS P1-P10

| # | Problema | Status | Evidência |
|---|---------|--------|-----------|
| P1 | Fuzzy matching De-Para | ⚠️ PARCIAL | Levenshtein implementado em `/api/depara` (score>0.4), mas NÃO usado durante import do timesheet. Fuzzy só funciona via query param `?fuzzy=` |
| P2 | DT-1/DT-2 resolução | ⚠️ PARCIAL | Tabela `depara_dt` existe com vigente_de/vigente_ate ✅, mas NÃO é consultada no import do timesheet ❌ |
| P3 | Plano de Saúde por nome | ⚠️ PARCIAL | Vincula por nome normalizado, não CPF. Sem tratamento de erros de digitação |
| P4 | Auto-classificação Omie | ⚠️ PARCIAL | Match exato por fornecedor ✅. Sem fuzzy ❌, sem scoring de confiança ❌, sem confirmação em batch ❌, sem aprendizado ❌ |
| P5 | Provisionamentos/DPA | ✅ CORRETO | `gerarParcelas()` calcula parcela mensal, verifica vigência, distribui automaticamente |
| P6 | Tudo em banco | ✅ CORRETO | Zero links externos, tudo em SQLite |
| P7 | Hash SHA-256 | ✅ CORRETO | `createHash('sha256')` em `rateios/processar` (nativo crypto) |
| P8 | Ociosidade automática | ❌ INCORRETO | Implementação: "colaboradores ativos com 0 horas" — errado! Doc: `horasGeral − Σ(horasProj)` por colaborador |
| P9 | Base Rateios sem arquivo | ✅ CORRETO | Processado em banco |
| P10 | Inativos no timesheet | ✅ CORRETO | Verifica colaboradores inativos no processamento de rateios |

---

## 9. VALIDAÇÕES OBRIGATÓRIAS

| Validação | Status | Evidência |
|-----------|--------|-----------|
| Σ(HC_Ponderado por colaborador) ≈ 1.0 (±0.001) | ❌ NÃO VALIDADO | A validação não existe. Além disso, com a fórmula errada (×quantLinhas), a soma daria N, não 1.0 |
| Σ(Rateio_Geral) = 1.000000 (±0.0001) | ⚠️ PARCIAL | Validado com tolerância 0.001 (deveria ser 0.0001). Linha ~170: `Math.abs(somaRateioGeral - 1.0) < 0.001` |
| Σ(Rateio_BU por BU) = 1.0 | ✅ CORRETO | Validado por BU, tolerância 0.001 |
| Σ(Rateio_BR_US) Nacional=1.0, Internacional=1.0 | ❌ NÃO VALIDADO | Não há validação separada BR vs US |
| Resultados exibidos ao usuário via SSE | ✅ CORRETO | Eventos SSE com progress/validation/complete |
| Receitas: Líquido = Bruto − Impostos | ❌ NÃO VALIDADO | Não valida na importação |
| Despesas: todos classificados antes de processar | ❌ NÃO BLOQUEADO | Não bloqueia processamento |
| Motor: Σ(COV DRE) ≈ Σ(custos_brutos COV) | ❌ NÃO VALIDADO | |
| Motor: RB > 0 | ❌ NÃO VALIDADO | |
| Motor: EBITDA = MO + SGA + DEP + NREC | ❌ NÃO VALIDADO | |
| Fechamento: 14 BUs presentes | ❌ NÃO VALIDADO | |

---

## 10. MÓDULOS — EXISTINDO vs FUNCIONANDO

### M1 Dashboard/DRE
- ✅ KPIs: RB, RL, EBITDA, Margem EBITDA
- ✅ P&L por BU com gráfico
- ✅ DRE hierárquica (2 níveis)
- ❌ Drill-down por nível 3/4 (falta hierarquia)
- ❌ Filtro por cliente/projeto (só mês/ano/cenário/BU)
- ❌ Cenários Budget/Forecast (campos existem mas sem dados)

### M2 Import Timesheet
- ⚠️ Upload funciona, mas lógica de negócio está 80% incompleta (ver itens 1-2)

### M3 Import Receitas
- ⚠️ Upload funciona, sem alíquotas, sem validação receita líquida

### M4 Import Despesas
- ⚠️ Upload funciona, auto-classificação básica (match exato), sem batch confirm

### M5 Motor de Rateio
- ⚠️ Processa e salva, mas HC errado, falta TA 60/40, falta motor DRE completo (PASSOS 1-8 do doc)

### M6 Cadastro De-Para
- ✅ CRUD completo, fuzzy search

### M7 Visão Pessoas DT
- ✅ CRUD completo, dados de vigência

### M8 Cadastro Colaboradores
- ✅ CRUD funcional, falta data_demissao

### M9 Import Plano de Saúde
- ⚠️ Parser genérico, não trata formato Unimed específico

### M10 Provisionamentos/DPA
- ✅ CRUD + geração automática de parcelas mensais

### M11 Custos Brutos
- ✅ CRUD funcional

### M12 Plano de Contas
- ⚠️ CRUD existe, mas hierarquia incompleta vs documento

### M13 Permissões
- ⚠️ CRUD existe, senhas em plaintext, middleware não verifica role (qualquer auth cookie dá acesso total)

### M14 Auditoria
- ✅ Log de processamento com timestamp e status

---

## RESUMO DE GAPS CRÍTICOS

| # | Gap | Severidade | Corrigido nesta auditoria? |
|---|-----|-----------|---------------------------|
| G1 | HC Ponderado fórmula errada (×quantLinhas) | CRÍTICO | ✅ |
| G2 | Import Timesheet sem HH:MM, sem agrupamento, sem De-Para | CRÍTICO | ✅ |
| G3 | DRE hierarquia incompleta (19 vs 40+ contas) | ALTO | ✅ |
| G4 | Rateio BR/US usa pais em vez de tipo_faturamento | ALTO | ✅ |
| G5 | TA Outsourcing 60/40 não implementado | ALTO | ✅ |
| G6 | Ociosidade calculada errado | ALTO | ✅ |
| G7 | Alíquotas não implementadas | MÉDIO | ✅ |
| G8 | base_dre falta nivel_3, nivel_4, conta_cod | MÉDIO | ✅ |
| G9 | colaboradores falta data_demissao | MÉDIO | ✅ |
| G10 | log_processamento falta mes, ano, cenario, usuario | MÉDIO | ✅ |
| G11 | Validação Σ(HC por colaborador)≈1.0 ausente | ALTO | ✅ |
| G12 | Tolerância rateio_geral 0.001 deveria ser 0.0001 | BAIXO | ✅ |
| G13 | Despesas: sem fuzzy, sem batch confirm, sem aprendizado | MÉDIO | ⚠️ Parcial |
| G14 | Permissões: senhas plaintext, sem role-based access | BAIXO | ⚠️ Parcial |
| G15 | Plano de Saúde: sem formato Unimed, sem CPF | BAIXO | Não |

---

*Documento gerado automaticamente pela auditoria técnica v2*
