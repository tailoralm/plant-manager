# Plano de Desenvolvimento — Plant Manager

Aplicação para gerenciamento doméstico de plantas: espaços físicos, plantas, histórico de medidas, fotos, comentários, integração com sensores IoT (Tuya) e sistema de alertas.

---

## 1. Visão Geral do Projeto

### 1.1 Conceito

O usuário organiza suas plantas em **Espaços** (ex: "Sala", "Varanda", "Quintal"). Dentro de cada espaço existem **Plantas**, que podem ser movidas entre espaços. Cada planta acumula um **histórico de medições** (rega, peso, altura, umidade do solo, umidade do ar, luz, e tipos customizados), **fotos** e **comentários** ao longo do tempo.

Essas medições podem ser inseridas manualmente pelo usuário ou capturadas automaticamente via **sensores Tuya**, que podem ser associados tanto a uma planta específica quanto a um espaço inteiro (nesse caso, a leitura é propagada para todas as plantas que estavam naquele espaço no momento da leitura).

O usuário também pode configurar **alertas** com base em condições sobre as medições (ex: umidade do solo < 20%), que aparecem como notificações no dashboard principal.

### 1.2 Stack definida

- **Frontend:** Angular + TypeScript, design **mobile-first / responsivo** (o app roda num home server e precisa funcionar bem tanto no navegador do telemóvel quanto no desktop)
- **Backend:** Node.js + TypeScript + Express — API REST
- **Banco de dados:** PostgreSQL (bom para dados relacionais + histórico temporal)
- **Query builder:** Knex (migrations + seeds + queries — sem ORM completo)
- **Fila/Jobs (opcional, recomendado):** BullMQ + Redis — para processar leituras de sensores e verificação de alertas de forma assíncrona
- **Armazenamento de imagens:** **armazenamento local em disco** no próprio home server (ex: pasta `storage/uploads/plants/:plantId/`), servida via rota estática do Express (`/static/...`); o banco guarda apenas o caminho relativo/URL local
- **Integração Tuya:** Tuya IoT Cloud API (via OpenAPI + webhooks, ou polling)
- **Autenticação:** JWT (access + refresh token)
- **Ambiente:** projeto pensado para rodar em `localhost` / rede local (home server) — não depende de serviços cloud além da API da Tuya

> Como não haverá ORM, cada tabela terá sua migration escrita em Knex (`knex migrate:make`), e o acesso a dados ficará organizado em uma camada de "repositórios" (`plantsRepository.ts`, `spacesRepository.ts` etc.) para manter o código organizado apesar de não usar um ORM completo.

### 1.3 Fases sugeridas de desenvolvimento

1. **Fase 1 — Núcleo:** Auth, Espaços, Plantas (CRUD básico + movimentação entre espaços)
2. **Fase 2 — Histórico:** Medições manuais, fotos, comentários
3. **Fase 3 — Monitorização:** Página de gráficos, agregações, filtros
4. **Fase 4 — Alertas:** Configuração e disparo de alertas, notificações no dashboard
5. **Fase 5 — Sensores/Tuya:** Cadastro de sensores, associação planta/espaço, ingestão automática de leituras
6. **Fase 6 — Polimento:** Dashboard final, configurações gerais, refinamentos de UX

---

## 2. Modelagem do Banco de Dados

### 2.1 `users`

|Campo|Tipo|Observação|
|---|---|---|
|id|uuid (PK)||
|name|string||
|email|string|unique|
|password_hash|string||
|created_at|timestamp||
|updated_at|timestamp||

### 2.2 `spaces` (espaços físicos)

|Campo|Tipo|Observação|
|---|---|---|
|id|uuid (PK)||
|user_id|uuid (FK → users)||
|name|string||
|description|text|opcional|
|created_at|timestamp||
|updated_at|timestamp||

### 2.3 `plants`

|Campo|Tipo|Observação|
|---|---|---|
|id|uuid (PK)||
|user_id|uuid (FK → users)||
|space_id|uuid (FK → spaces)|espaço atual da planta|
|title|string|obrigatório|
|description|text|obrigatório|
|main_photo_url|string|foto principal|
|species|string|opcional|
|created_at|timestamp||
|updated_at|timestamp||

### 2.4 `plant_space_history` (rastreia por onde a planta passou — essencial para associar leituras de sensores de espaço corretamente)

|Campo|Tipo|Observação|
|---|---|---|
|id|uuid (PK)||
|plant_id|uuid (FK → plants)||
|space_id|uuid (FK → spaces)||
|moved_in_at|timestamp|quando entrou nesse espaço|
|moved_out_at|timestamp \| null|null = espaço atual|

> Toda vez que uma planta é movida, fecha-se o registro atual (`moved_out_at = now()`) e cria-se um novo. Isso permite, ao processar uma leitura de sensor de espaço, buscar exatamente quais plantas estavam lá naquele instante.

### 2.5 `measurement_types` (tipos de medida — sistema + customizados pelo usuário)

|Campo|Tipo|Observação|
|---|---|---|
|id|uuid (PK)||
|user_id|uuid (FK → users)|null se for tipo do sistema|
|key|string|ex: `watering`, `weight`, `height`, `soil_humidity`, `air_humidity`, `light`|
|label|string|nome exibido|
|unit|string|ex: `%`, `cm`, `g`, `lux`|
|data_type|enum|`numeric`, `boolean`, `event`|
|is_system|boolean|tipos padrão pré-cadastrados|

### 2.6 `plant_measurements` (histórico de medições da planta — manual ou via sensor)

|Campo|Tipo|Observação|
|---|---|---|
|id|uuid (PK)||
|plant_id|uuid (FK → plants)||
|measurement_type_id|uuid (FK → measurement_types)||
|value|numeric \| boolean|conforme `data_type`|
|source|enum|`manual`, `sensor`|
|sensor_reading_id|uuid \| null (FK → sensor_readings)|preenchido quando `source = sensor`|
|recorded_at|timestamp|quando a medição ocorreu|
|created_at|timestamp|quando foi registrada no sistema|

### 2.7 `plant_photos`

|Campo|Tipo|Observação|
|---|---|---|
|id|uuid (PK)||
|plant_id|uuid (FK → plants)||
|url|string|caminho relativo local, ex: `/uploads/plants/:plantId/foto1.jpg`|
|caption|string|opcional|
|taken_at|timestamp||
|created_at|timestamp||

> Armazenamento local em disco (sem cloud) — arquivos organizados em pastas por planta dentro de `storage/uploads/`, servidos como estáticos pelo Express.

### 2.8 `plant_comments`

|Campo|Tipo|Observação|
|---|---|---|
|id|uuid (PK)||
|plant_id|uuid (FK → plants)||
|content|text||
|created_at|timestamp||
|updated_at|timestamp||

### 2.9 `sensors`

|Campo|Tipo|Observação|
|---|---|---|
|id|uuid (PK)||
|user_id|uuid (FK → users)||
|name|string|apelido dado pelo usuário|
|provider|enum|`tuya` (extensível no futuro)|
|external_id|string|ID do dispositivo na Tuya|
|measurement_type_id|uuid (FK → measurement_types)|o que esse sensor mede|
|target_type|enum|`plant`, `space`|
|target_id|uuid|id da planta ou do espaço, conforme `target_type`|
|is_active|boolean||
|created_at|timestamp||
|updated_at|timestamp||

### 2.10 `sensor_readings` (dados brutos recebidos do sensor)

|Campo|Tipo|Observação|
|---|---|---|
|id|uuid (PK)||
|sensor_id|uuid (FK → sensors)||
|value|numeric||
|raw_payload|jsonb|payload original da Tuya (auditoria/debug)|
|recorded_at|timestamp||

> Fluxo: leitura chega → grava em `sensor_readings` → se `target_type = plant`, cria 1 registro em `plant_measurements`; se `target_type = space`, busca em `plant_space_history` todas as plantas com `moved_out_at IS NULL AND space_id = X` naquele momento e cria 1 `plant_measurement` para cada uma.

### 2.11 `integrations` (credenciais Tuya do usuário)

|Campo|Tipo|Observação|
|---|---|---|
|id|uuid (PK)||
|user_id|uuid (FK → users)||
|provider|enum|`tuya`|
|access_token|string (criptografado)||
|refresh_token|string (criptografado)||
|client_id / client_secret|string (criptografado)|conforme modelo de auth da Tuya|
|region|string|datacenter Tuya (ex: `eu`, `us`)|
|connected_at|timestamp||
|updated_at|timestamp||

### 2.12 `alerts` (configuração)

|Campo|Tipo|Observação|
|---|---|---|
|id|uuid (PK)||
|user_id|uuid (FK → users)||
|name|string||
|measurement_type_id|uuid (FK → measurement_types)||
|target_type|enum|`plant`, `space`|
|target_id|uuid||
|condition|enum|`lt`, `lte`, `gt`, `gte`, `eq`|
|threshold_value|numeric||
|is_active|boolean||
|created_at|timestamp||
|updated_at|timestamp||

### 2.13 `alert_events` (histórico de disparos)

|Campo|Tipo|Observação|
|---|---|---|
|id|uuid (PK)||
|alert_id|uuid (FK → alerts)||
|plant_id|uuid \| null (FK → plants)|plantas específicas afetadas, se aplicável|
|triggered_value|numeric|valor que disparou o alerta|
|status|enum|`active`, `resolved`|
|triggered_at|timestamp||
|resolved_at|timestamp \| null||

### 2.14 `settings` (configurações gerais do dashboard)

|Campo|Tipo|Observação|
|---|---|---|
|id|uuid (PK)||
|user_id|uuid (FK → users)||
|key|string||
|value|jsonb||

### 2.15 Diagrama de relacionamento (resumo)

```
users 1—N spaces
users 1—N plants
spaces 1—N plants (space_id atual)
plants 1—N plant_space_history
spaces 1—N plant_space_history
plants 1—N plant_measurements
plants 1—N plant_photos
plants 1—N plant_comments
users 1—N sensors
sensors 1—N sensor_readings
sensor_readings 1—1 plant_measurements (quando origem = sensor)
users 1—N alerts
alerts 1—N alert_events
users 1—1 integrations (tuya)
measurement_types 1—N plant_measurements / sensors / alerts
```

---

## 3. Estrutura de Páginas (Frontend)

> Todas as páginas devem ser desenhadas **mobile-first**: layout de coluna única, navegação por menu inferior ou hambúrguer, cards e gráficos que se adaptam à largura da tela, e apenas depois adaptadas (com breakpoints) para telas maiores. Como o uso principal tende a ser "checar as plantas rapidamente pelo telemóvel", isso deve guiar as decisões de UI ao longo de todo o frontend Angular (Angular CDK Layout / Angular Flex Layout ou simplesmente CSS Grid/Flexbox com media queries).

|Página|Rota sugerida|Conteúdo|
|---|---|---|
|**Login / Registro**|`/login`, `/register`|Autenticação básica|
|**Dashboard (Home)**|`/`|Alertas ativos em destaque, resumo geral (nº de plantas, espaços), links rápidos para as demais páginas, atividade recente|
|**Monitorização**|`/monitoring`|Gráficos (umidade do solo, temperatura, luz etc.), filtros por planta/espaço/período, listagem e criação de alertas|
|**Espaços**|`/spaces`|Lista de espaços, criar/editar/excluir espaço|
|**Detalhe do Espaço**|`/spaces/:id`|Dados do espaço + lista de plantas dentro dele|
|**Detalhe da Planta**|`/plants/:id`|Título, descrição, foto principal, histórico de medições, fotos, comentários, botão "mover de espaço"|
|**Configurações**|`/settings`|Configurações gerais do dashboard|
|**Configurações → Sensores**|`/settings/sensors`|Conexão com Tuya, cadastro de sensores, associação sensor → planta/espaço|

---

## 4. Rotas HTTP (Backend API REST)

### 4.1 Autenticação

|Método|Rota|Descrição|
|---|---|---|
|POST|`/auth/register`|Cria usuário|
|POST|`/auth/login`|Login, retorna access + refresh token|
|POST|`/auth/refresh`|Renova access token|
|POST|`/auth/logout`|Invalida refresh token|
|GET|`/users/me`|Dados do usuário logado|
|PATCH|`/users/me`|Atualiza dados do usuário|

### 4.2 Espaços

|Método|Rota|Descrição|
|---|---|---|
|GET|`/spaces`|Lista espaços do usuário|
|POST|`/spaces`|Cria espaço|
|GET|`/spaces/:id`|Detalhe do espaço|
|PATCH|`/spaces/:id`|Edita espaço|
|DELETE|`/spaces/:id`|Remove espaço|
|GET|`/spaces/:id/plants`|Lista plantas atualmente no espaço|

### 4.3 Plantas

|Método|Rota|Descrição|
|---|---|---|
|GET|`/plants`|Lista todas as plantas do usuário (com filtros: `space_id`)|
|POST|`/plants`|Cria planta|
|GET|`/plants/:id`|Detalhe da planta|
|PATCH|`/plants/:id`|Edita dados da planta (título, descrição, foto principal etc.)|
|DELETE|`/plants/:id`|Remove planta|
|POST|`/plants/:id/move`|Move planta para outro espaço — body: `{ space_id }`. Fecha registro atual em `plant_space_history` e cria um novo|
|GET|`/plants/:id/space-history`|Histórico de espaços por onde a planta passou|

### 4.4 Medições

|Método|Rota|Descrição|
|---|---|---|
|GET|`/plants/:id/measurements`|Lista medições — filtros: `type`, `from`, `to`|
|POST|`/plants/:id/measurements`|Registra medição manual — body: `{ measurement_type_id, value, recorded_at }`|
|DELETE|`/plants/:id/measurements/:measurementId`|Remove medição|
|GET|`/measurement-types`|Lista tipos de medida (sistema + do usuário)|
|POST|`/measurement-types`|Cria tipo de medida customizado|

### 4.5 Fotos

|Método|Rota|Descrição|
|---|---|---|
|GET|`/plants/:id/photos`|Lista fotos da planta|
|POST|`/plants/:id/photos`|Upload de foto — `multipart/form-data` (via `multer`), arquivo salvo em disco local (`storage/uploads/plants/:plantId/`); body adicional: `{ caption?, taken_at? }`|
|DELETE|`/plants/:id/photos/:photoId`|Remove foto (registro no banco + arquivo em disco)|
|GET|`/static/uploads/...`|Rota estática do Express que serve as imagens salvas localmente|

### 4.6 Comentários

|Método|Rota|Descrição|
|---|---|---|
|GET|`/plants/:id/comments`|Lista comentários|
|POST|`/plants/:id/comments`|Cria comentário|
|PATCH|`/plants/:id/comments/:commentId`|Edita comentário|
|DELETE|`/plants/:id/comments/:commentId`|Remove comentário|

### 4.7 Sensores

|Método|Rota|Descrição|
|---|---|---|
|GET|`/sensors`|Lista sensores cadastrados|
|POST|`/sensors`|Cadastra sensor — body: `{ name, external_id, measurement_type_id, target_type, target_id }`|
|GET|`/sensors/:id`|Detalhe do sensor|
|PATCH|`/sensors/:id`|Edita sensor (ex: mudar associação, ativar/desativar)|
|DELETE|`/sensors/:id`|Remove sensor|
|GET|`/sensors/:id/readings`|Histórico bruto de leituras do sensor|

### 4.8 Integração Tuya

|Método|Rota|Descrição|
|---|---|---|
|GET|`/integrations/tuya`|Status da conexão do usuário com a Tuya|
|POST|`/integrations/tuya/connect`|Salva credenciais/autoriza conta Tuya|
|DELETE|`/integrations/tuya/disconnect`|Remove integração|
|GET|`/integrations/tuya/devices`|Lista dispositivos disponíveis na conta Tuya (para o usuário escolher ao cadastrar um sensor)|
|POST|`/integrations/tuya/webhook`|Endpoint que recebe eventos/leituras da Tuya em tempo real|

### 4.9 Alertas

|Método|Rota|Descrição|
|---|---|---|
|GET|`/alerts`|Lista configurações de alerta|
|POST|`/alerts`|Cria alerta — body: `{ name, measurement_type_id, target_type, target_id, condition, threshold_value }`|
|GET|`/alerts/:id`|Detalhe|
|PATCH|`/alerts/:id`|Edita alerta|
|DELETE|`/alerts/:id`|Remove alerta|
|GET|`/alerts/events`|Histórico/lista de disparos — filtro `status=active` para o dashboard|
|PATCH|`/alerts/events/:id/resolve`|Marca alerta disparado como resolvido|

### 4.10 Monitorização (dados agregados para gráficos)

|Método|Rota|Descrição|
|---|---|---|
|GET|`/monitoring/charts`|Dados agregados para gráficos — filtros: `measurement_type`, `space_id` ou `plant_id`, `from`, `to`, `granularity` (hora/dia)|

### 4.11 Dashboard

|Método|Rota|Descrição|
|---|---|---|
|GET|`/dashboard/summary`|Resumo geral: nº de plantas, espaços, alertas ativos, atividade recente|

### 4.12 Configurações gerais

|Método|Rota|Descrição|
|---|---|---|
|GET|`/settings`|Retorna configurações do usuário|
|PATCH|`/settings`|Atualiza configurações|

---

## 5. Regras de Negócio Importantes

1. **Propagação de leitura de sensor de espaço:** ao chegar uma leitura de um sensor com `target_type = space`, o backend deve consultar `plant_space_history` filtrando `space_id` e `moved_out_at IS NULL` (ou, para maior precisão histórica, `moved_in_at <= recorded_at AND (moved_out_at IS NULL OR moved_out_at > recorded_at)`) e criar uma `plant_measurement` para cada planta encontrada.
2. **Movimentação de planta:** ao mover uma planta, o registro atual em `plant_space_history` deve ser fechado (`moved_out_at = now()`) e um novo criado, além de atualizar `plants.space_id`.
3. **Avaliação de alertas:** recomenda-se processar a verificação de alertas de forma assíncrona (fila) toda vez que uma nova `plant_measurement` é criada — comparando o valor com os alertas ativos daquele `target_type`/`target_id`/`measurement_type_id`.
4. **Idempotência de alertas:** um alerta já `active` para o mesmo `alert_id` + `plant_id` não deve gerar um novo evento duplicado — apenas quando resolvido (`resolved`) é que pode disparar novamente.
