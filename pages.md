# Plant Manager — Descrição Detalhada de Páginas e Features

Documento complementar ao plano de desenvolvimento, focado exclusivamente no **frontend**: descrição de cada página, funcionalidades que devem existir, comportamento responsivo e diretrizes de acessibilidade/dark mode.

---

## 0. Diretrizes Globais (aplicam-se a todas as páginas)

### 0.1 Responsividade (mobile-first)

- Layout desenhado primeiro para telas pequenas (~360–420px), depois adaptado para tablet/desktop via breakpoints.
- Breakpoints sugeridos: `mobile < 600px`, `tablet 600–1024px`, `desktop > 1024px`.
- Navegação principal:
    - **Mobile:** menu inferior fixo (bottom navigation bar) com ícones: Dashboard, Monitorização, Espaços, Configurações.
    - **Desktop/Tablet:** sidebar lateral fixa com os mesmos itens + labels.
- Cards, tabelas e gráficos devem colapsar/empilhar em coluna única no mobile.
- Botões de ação importantes (ex: "Adicionar planta", "Registrar medição") devem estar acessíveis com o polegar — usar FAB (_floating action button_) no mobile quando fizer sentido.
- Imagens (fotos de plantas) devem ser carregadas em tamanhos otimizados/responsivos (`srcset` ou componente Angular equivalente) para não pesar em conexões móveis.

### 0.2 Dark Mode

- Toggle de tema (claro/escuro/automático conforme sistema) disponível em **Configurações** e também como atalho rápido no header/menu, acessível de qualquer página.
- Preferência salva localmente (`localStorage`) e, futuramente, podendo ser persistida em `settings` no backend.
- Implementação via Angular Material theming (ou CSS custom properties/variáveis), nunca cores "hardcoded" nos componentes — tudo referenciando variáveis de tema.
- Contraste de cores deve respeitar WCAG AA tanto no tema claro quanto no escuro (especialmente em gráficos e badges de alerta).

### 0.3 Acessibilidade

- Todos os elementos interativos navegáveis por teclado (`tab`/`enter`/`space`) e com `aria-label` quando o conteúdo for apenas ícone.
- Contraste mínimo AA (texto normal 4.5:1, texto grande 3:1) em ambos os temas.
- Tamanho mínimo de área de toque: 44x44px para botões/ícones no mobile.
- Formulários com `label` associado a cada campo, mensagens de erro anunciadas via `aria-live`.
- Gráficos devem ter alternativa textual (ex: tabela de dados ou resumo) para leitores de tela.
- Suporte a `prefers-reduced-motion` para animações/transições.
- Foco visível (`focus-visible`) customizado, mas nunca removido.

### 0.4 Padrões de UI reutilizáveis

- **Empty states**: toda lista (plantas, espaços, sensores, alertas) precisa de um estado vazio ilustrado com call-to-action ("Você ainda não tem plantas. Adicionar primeira planta").
- **Loading states**: skeletons em vez de spinners genéricos sempre que possível.
- **Confirmação de exclusão**: modal/dialog de confirmação para ações destrutivas (remover planta, espaço, sensor, alerta).
- **Toasts/snackbars** para feedback de ações (sucesso/erro).

---

## 1. Login / Registro

**Rotas:** `/login`, `/register`

### Descrição

Telas simples de autenticação, ponto de entrada do app.

### Features

- Formulário de login: e-mail + senha, validação inline.
- Formulário de registro: nome, e-mail, senha, confirmação de senha.
- Opção "Esqueci minha senha" (fluxo de recuperação — pode ficar como fase futura, mas o layout já deve prever o link).
- Exibir erros de autenticação de forma clara (ex: "e-mail ou senha inválidos").
- Redirecionamento automático para `/` (Dashboard) após login bem-sucedido.
- Persistência de sessão (token) para não pedir login toda vez que abrir o app no telemóvel.

### Responsivo/Mobile

- Formulário centralizado, largura total no mobile, card centralizado com largura máxima no desktop.
- Teclado do telemóvel não deve cobrir o campo em foco (scroll automático).

---

## 2. Dashboard (Home)

**Rota:** `/`

### Descrição

Página inicial, visão geral rápida do estado de todas as plantas — o que a pessoa vê ao abrir o app no telemóvel pela manhã.

### Features

- **Bloco de alertas ativos** em destaque no topo (ex: "🔴 Umidade do solo baixa — Samambaia, Sala"), com link direto para a planta/espaço afetado.
- **Resumo geral**: nº total de plantas, nº de espaços, nº de sensores conectados.
- **Atividade recente**: últimas medições registradas, últimos comentários, últimas fotos adicionadas (feed cronológico curto).
- **Acesso rápido**: cards/atalhos para "Monitorização", "Espaços", "Configurações".
- **Ação rápida**: botão para registrar uma medição manual rapidamente sem precisar navegar até a planta (ex: "Registrar rega" com seleção rápida da planta).

### Responsivo/Mobile

- Alertas em lista vertical full-width no mobile; em desktop podem aparecer como cards em grid.
- Seção de atalhos vira uma grade 2x2 no mobile, linha única no desktop.

---

## 3. Monitorização

**Rota:** `/monitoring`

### Descrição

Página analítica com gráficos de todas as medidas ao longo do tempo, e o local onde o usuário configura alertas.

### Features

- **Filtros**: por planta, por espaço, por tipo de medida (umidade do solo, temperatura, luz etc.), por período (últimas 24h, 7 dias, 30 dias, personalizado).
- **Gráficos**: linha do tempo para medidas numéricas (ex: umidade do solo x tempo); múltiplas séries podem ser sobrepostas (ex: comparar umidade de duas plantas do mesmo espaço).
- **Lista de eventos discretos** (regas, fotos) sobrepostos na timeline como marcadores, quando fizer sentido.
- **Seção "Alertas configurados"**: lista dos alertas existentes com status (ativo/inativo) e botão para criar novo.
- **Criação de alerta**: formulário — tipo de medida, alvo (planta ou espaço), condição (`<`, `<=`, `>`, `>=`, `=`), valor limite, nome do alerta.
- **Histórico de disparos de alerta**: lista dos eventos já ocorridos (quando disparou, quando foi resolvido).

### Responsivo/Mobile

- Gráficos com scroll horizontal ou zoom por gesto (pinch) quando muitos pontos de dados no mobile.
- Filtros colapsáveis em um painel "Filtros" (bottom sheet no mobile, sidebar no desktop) para não ocupar espaço vertical.
- Cards de alerta empilhados verticalmente no mobile.

---

## 4. Espaços — Lista

**Rota:** `/spaces`

### Descrição

Lista de todos os espaços físicos cadastrados pelo usuário (ex: Sala, Varanda, Quintal).

### Features

- Grid/lista de cards de espaço, cada card mostrando: nome, nº de plantas dentro, foto de capa (opcional/futuro), indicador se há algum alerta ativo relacionado a plantas daquele espaço.
- Botão "Criar espaço" (FAB no mobile).
- Ações rápidas por card: editar, excluir (com confirmação — impedir exclusão se houver plantas dentro, ou pedir realocação).

### Responsivo/Mobile

- Grid de 1 coluna no mobile, 2–3 colunas no tablet/desktop.

---

## 5. Espaços — Detalhe

**Rota:** `/spaces/:id`

### Descrição

Detalhe de um espaço específico, com a lista de plantas que estão nele no momento.

### Features

- Nome e descrição do espaço (editáveis inline ou via modal).
- Lista/grid das plantas atualmente no espaço (card com foto principal, título, indicador de alerta ativo).
- Botão "Adicionar planta" (cria já vinculada a este espaço).
- Lista de sensores associados a este espaço (com link para configurações de sensores).
- Botão para excluir o espaço (bloqueado ou com aviso se houver plantas dentro).

### Responsivo/Mobile

- Mesma lógica de grid responsivo da lista de espaços.

---

## 6. Planta — Detalhe

**Rota:** `/plants/:id`

### Descrição

Página mais rica do app — todos os dados de uma planta específica.

### Features

- **Cabeçalho**: foto principal (com opção de trocar), título, descrição, espécie (se informada), espaço atual com botão "Mover para outro espaço" (seleção do novo espaço via modal/dropdown).
- **Abas ou seções** (no mobile, preferencialmente abas horizontais roláveis):
    - **Visão geral**: últimos valores registrados de cada tipo de medida (cards tipo "Umidade do solo: 34% — há 2h"), gráfico resumido.
    - **Medições**: histórico completo, com filtro por tipo de medida; botão "Registrar medição manual" (seleciona tipo + valor + data/hora).
    - **Fotos**: galeria cronológica de fotos da planta; upload de nova foto (câmera do telemóvel ou galeria); visualização em tela cheia com swipe entre fotos.
    - **Comentários**: lista cronológica de comentários (tipo "diário" da planta), campo para adicionar novo comentário.
    - **Histórico de espaços**: em quais espaços a planta já esteve e por quanto tempo (linha do tempo simples).
- Indicador visual se a planta está com algum alerta ativo (ex: badge vermelho no cabeçalho).
- Botão de excluir planta (com confirmação).

### Responsivo/Mobile

- Upload de foto deve integrar diretamente com a câmera do telemóvel (`<input type="file" accept="image/*" capture>`).
- Abas roláveis horizontalmente no mobile em vez de sidebar de navegação interna.
- Galeria de fotos em grid 2–3 colunas no mobile, mais colunas no desktop.

---

## 7. Configurações — Geral

**Rota:** `/settings`

### Descrição

Configurações gerais do dashboard.

### Features

- **Tema**: seletor claro / escuro / automático (dark mode).
- Dados da conta (nome, e-mail, alterar senha).
- Preferências gerais (ex: unidade de medida padrão, se aplicável).
- Links para as sub-seções: "Sensores e Integrações".
- Botão de logout.

### Responsivo/Mobile

- Lista de configurações em formato "settings list" (padrão mobile: itens em lista vertical com ícone + label + chevron).

---

## 8. Configurações — Sensores e Integrações

**Rota:** `/settings/sensors`

### Descrição

Página onde o usuário conecta a conta Tuya e gerencia seus sensores.

### Features

- **Status da integração Tuya**: conectado/desconectado, botão conectar/desconectar.
- **Lista de dispositivos Tuya disponíveis** (buscados via API) para facilitar o cadastro (evitar digitar ID manualmente).
- **Lista de sensores cadastrados** no app: nome, tipo de medida, alvo associado (planta ou espaço), status (ativo/inativo).
- **Cadastro/edição de sensor**: nome, seleção do dispositivo Tuya (ou ID manual), tipo de medida, alvo (planta ou espaço — dropdown de seleção), toggle ativo/inativo.
- **Última leitura recebida** de cada sensor, para o usuário confirmar que está funcionando.

### Responsivo/Mobile

- Lista de sensores em cards empilhados no mobile, tabela no desktop (opcional).
- Formulário de cadastro em tela cheia no mobile (não modal pequeno), modal no desktop.

---

## 9. Resumo de Navegação

```
/login
/register
/                          → Dashboard
/monitoring                → Monitorização + Alertas
/spaces                    → Lista de espaços
/spaces/:id                → Detalhe do espaço
/plants/:id                → Detalhe da planta (abas: visão geral, medições, fotos, comentários, histórico)
/settings                  → Configurações gerais (inclui dark mode)
/settings/sensors          → Sensores e integração Tuya
```
