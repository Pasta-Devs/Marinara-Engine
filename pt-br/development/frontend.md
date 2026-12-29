# Arquitetura do frontend (desenvolvedores)

Este material é para quem desenvolve, não um guia de uso. Aqui você vê como o cliente do Marinara Engine é construído: a estrutura do aplicativo React, as stores Zustand, os hooks do React Query, os principais componentes e o mapa da API do servidor. Se a sua intenção é só usar o aplicativo, comece pelos guias de usuário.

## Visão geral

Marinara Engine é um aplicativo de chat com IA que tem os modos Conversation, Roleplay e Game. O cliente é um aplicativo React 19 de página única servido pelo Vite, estilizado com Tailwind CSS v4 e empacotado como Progressive Web App (PWA), ou seja, um site que se instala como aplicativo.

O cliente fica em `packages/client`. Ele conversa com um servidor de API Fastify (`packages/server`) por REST e Server-Sent Events (SSE). Os contratos de dados compartilhados (tipos, schemas Zod, constantes) ficam em `packages/shared` e são importados pelos dois lados.

## Arquitetura do aplicativo

### Layout da estrutura do aplicativo

`components/layout/AppShell.tsx` organiza a barra superior, o painel central e uma barra lateral. A barra lateral mostra Chats ou um painel, nunca os dois. Ela fica acoplada à direita por padrão, ou à esquerda quando `sidebarSide` é `"left"`:

```
+-----------------------------------+----------------+
|  Center                           |  Sidebar       |
|                                   |                |
|  Chat area or Editor              |  Chats         |
|  (lazy-loaded)                    |  (chat list,   |
|                                   |  folders,      |
|  ChatConversationSurface          |  mode tabs)    |
|  ChatRoleplaySurface              |                |
|  GameSurface                      |  or a panel:   |
|  CardEditorScreen                 |  Characters    |
|  LorebookEditor                   |  Personas      |
|  PresetEditor                     |  Lorebooks     |
|  ...other editors                 |  Presets, ...  |
+-----------------------------------+----------------+
```

- Barra lateral (`[data-component="SidebarSlot"]` em `AppShell.tsx`): um único espaço no desktop. Dentro do contêiner deslizante (`SidebarSlotPanel`) há duas camadas empilhadas. `ChatSidebarPanel` renderiza `components/layout/ChatSidebar.tsx`, a lista de chats com pastas e as abas de modo (Conversation, Roleplay, Game). Ele fica sempre montado no desktop, porque as contagens de mensagens não lidas e os balões de notificação são carregados a partir dele. `RightPanelDesktop` renderiza `components/layout/RightPanel.tsx` e é montado na primeira vez que um painel abre. A camada oculta fica `invisible`, `inert` e `aria-hidden`. A troca entre Chats e um painel é instantânea, e a abertura ou o fechamento da barra lateral usa uma animação de deslizamento.
- Largura: um separador na borda interna da barra lateral (aria-label "Resize sidebar") define a largura compartilhada, de `SHARED_SIDEBAR_WIDTH_MIN` (280) a `SHARED_SIDEBAR_WIDTH_MAX` (480). Leia o valor com `selectSharedSidebarWidth`; a store mantém `sidebarWidth` e `rightPanelWidth` iguais.
- Lado: com `sidebarSide: "left"`, o espaço recebe o CSS `order: -1`. Ele mantém sua posição na árvore React, então trocar de lado nunca remonta um painel. `--mari-chat-ui-inset-left` / `--mari-chat-ui-inset-right`, o deslocamento do Tracker Panel acoplado e os recuos de `Modal` não modal acompanham o lado.
- Celulares e tablets: quando `isMobileShellViewport()` é verdadeiro (`MOBILE_SHELL_MEDIA_QUERY`, ou uma janela estreita demais para o layout acoplado), a barra lateral é um painel de tela cheia que vem da direita, renderizado como `ChatSidebarPanel` ou `RightPanelMobile`. Nesse caso, `sidebarSide` só afeta a barra superior, espelhando-a.
- Painel central: a superfície do chat ativo ou um editor de tela cheia (personagem, lorebook, preset e assim por diante). Os editores substituem a área do chat. No computador, um editor de seção também pode flutuar em sua própria janela sobre o chat (`components/layout/EditorFloatHost.tsx`).
- Painéis (`components/layout/RightPanel.tsx`): encaminha `rightPanel` para um componente de painel e mantém os painéis visitados montados. Veja [Sistema de painéis](#panel-system-componentspanels).
- Barra superior (`components/layout/TopBar.tsx`): Início e as informações do chat de um lado. No lado da barra lateral, `[data-tour="panel-buttons"]` contém primeiro o botão Chats (`[data-tour="sidebar-toggle"]`), seguido por um botão para cada painel. Com `sidebarSide: "left"`, a barra fica espelhada em todos os dispositivos (`flex-row-reverse`): os botões dos painéis, ou **Mais** e o menu dele, ficam à esquerda, e Início na ponta direita. Chats fica junto dos botões dos painéis em todos os dispositivos e, em um celular na vertical, Chats e os botões dos painéis passam para o menu **Mais**. Início não tem aba na faixa de abas do navegador de Início: o botão Início da barra superior volta para a página principal de Início a partir de qualquer aba, e o logo de macarrão da faixa é movido para ficar centralizado embaixo dele.

### Navegação

A navegação é guiada por estado. Não existe roteador de URL. A store Zustand `stores/ui.store.ts` controla o que é renderizado:

| Destino da navegação      | Campo da store       | Função que aciona                                 |
| ---------------------- | -------------------- | ------------------------------------------------- |
| Abrir o editor de personagem  | `characterDetailId`  | `openCharacterDetail(id)`                          |
| Abrir o editor de lorebook   | `lorebookDetailId`   | `openLorebookDetail(id)`                           |
| Abrir o editor de preset     | `presetDetailId`     | `openPresetDetail(id)`                             |
| Abrir o editor de conexão | `connectionDetailId` | `openConnectionDetail(id)`                         |
| Abrir o editor de agente      | `agentDetailId`      | `openAgentDetail(agentType)`                        |
| Abrir o editor de persona    | `personaDetailId`    | `openPersonaDetail(id)`                            |
| Mostrar um painel     | `rightPanel`         | `openRightPanel(name)` / `toggleRightPanel(name)` |
| Mostrar Chats | `sidebarOpen` | `toggleSidebar()` / `setSidebarOpen(open)` |
| Abrir uma janela             | `modal`              | `openModal(type, props?)`                          |

Chats e os painéis compartilham a barra lateral, então são mutuamente exclusivos em qualquer tamanho de tela. `openRightPanel` e `toggleRightPanel` fecham Chats, e `toggleSidebar` e `setSidebarOpen(true)` fecham o painel. `setSidebarOpen(false)` não interfere em um painel aberto. No computador, Chats ou um painel que o usuário deixou flutuante abre e fecha a própria janela (`panelFloats`, `panelFloatOpen`), e a barra lateral mantém o que está mostrando. `selectSidebarShown` é falso enquanto um painel está aberto, então um par desatualizado com os dois sinalizadores verdadeiros renderiza o painel, e o estado persistido transforma um par salvo assim em apenas o painel.

### Divisão de código

Os editores principais e os componentes pesados são carregados sob demanda em `AppShell.tsx`, com `React.lazy()`, ou com `preloadedLazy` de `lib/preloaded-lazy.tsx` quando o código pode carregar antes, junto com `Suspense`. Assim o pacote inicial fica pequeno (veja o orçamento de bundle mais adiante).

## Gerenciamento de estado

### Stores Zustand (estado do cliente)

O cliente usa um conjunto de stores Zustand em `packages/client/src/stores/` para o estado da interface e de execução. A `ui.store.ts` é a store persistida; a `modal-sizes.store.ts` guarda só o tamanho das janelas redimensionáveis, com uma chave de armazenamento própria, para que redimensionar nunca reescreva o snapshot da interface. As outras guardam o estado de execução de chats, agentes, jogos, runtime de modelo local, tradução, janelas e backfill. Algumas também salvam um valor próprio no localStorage, como os rascunhos de mensagens (`chat.store.ts`) e as imagens fixadas (`gallery.store.ts`).

Os arquivos de store atuais são: `agent.store.ts`, `backfill.store.ts`, `chat-tools-menu.store.ts`, `chat.store.ts`, `combat-screen.store.ts`, `conversation-games.store.ts`, `dialog.store.ts`, `encounter.store.ts`, `floating-window.store.ts`, `gallery.store.ts`, `game-asset.store.ts`, `game-mode.store.ts`, `game-state.store.ts`, `greeting-filter.store.ts`, `impersonate-draft.store.ts`, `modal-sizes.store.ts`, `provider-permission.store.ts`, `roleplay-sheet.store.ts`, `sidecar.store.ts`, `translation.store.ts` e `ui.store.ts`. As stores dos jogos de mesa foram para os pacotes para download deles; `conversation-games.store.ts` só acompanha o seletor e a configuração de jogos do Conversation. A `combat-screen.store.ts` acompanha a tela de combate exibida e sua rodada, para a barra superior só mostrar os controles de combate nesse momento. A `roleplay-sheet.store.ts` indica de qual integrante é a ficha do conjunto de regras aberta em um chat de Roleplay. `impersonate-draft.store.ts` guarda o rascunho de cada chat que o Impersonate escreve na caixa de mensagem antes de o usuário enviá-lo. `greeting-filter.store.ts` guarda o filtro de tags de uma saudação que ainda está sendo escolhida. `provider-permission.store.ts` guarda o provedor de IA sobre o qual a janela de permissão do app de celular pergunta.

#### `ui.store.ts`: configurações e elementos de interface

A store persistida (em localStorage, pelo middleware `persist` do Zustand); toda configuração persistida fica aqui, exceto o tamanho das janelas (`modal-sizes.store.ts`). Ela guarda:

- Tema: `visualTheme` ("default" ou "sillytavern"), o valor de `data-theme` (dark ou light) e as cores personalizadas.
- Aparência: `fontSize`, `chatFontSize`, `fontFamily`, fontes personalizadas e estilo do cursor.
- Exibição do chat: `boldDialogue`, `showTimestamps`, `showModelName` e `messagesPerPage`.
- Estilo do texto: cor do texto do chat, opacidade do fundo das mensagens de roleplay e contorno do texto.
- Streaming (o texto aparece conforme é escrito): `enableStreaming` e `streamingSpeed`.
- Tema do Conversation: cores de gradiente dos balões de mensagem.
- Som: `convoNotificationSound` e `rpNotificationSound`.
- Comportamento: `confirmBeforeDelete`, `enterToSendRP`, `enterToSendConvo`, `weatherEffects` e `guideGenerations`.
- Navegação: `rightPanel`, `rightPanelOpen`, `sidebarOpen`, `settingsTab`, todos os campos `*DetailId` e `modal`.
- Layout da barra lateral: `sidebarSide` (`"right"` ou `"left"`, padrão `"right"`, sincronizado entre dispositivos e redefinido para `"right"` por `resetAppearanceSettings`) e `sidebarWidth` / `rightPanelWidth` (mantidos iguais; leia os valores com `selectSharedSidebarWidth`).

Os temas personalizados sincronizados não ficam em `ui.store.ts`. Marinara busca esses temas no servidor pelo React Query e os espelha entre os dispositivos ligados à mesma instância.

#### `chat.store.ts`: execução do chat

Acompanha a sessão de chat ativa. Só o chat ativo, os rascunhos e os movimentos escolhidos no mapa ficam no localStorage:

- `activeChatId`: qual chat está sendo exibido.
- `isStreaming`, `streamingChatId`, `streamBuffer` / `streamBuffers`: geração em andamento.
- `inputDrafts`: rascunhos de mensagem por chat.
- `perChatTyping`: estado do indicador de digitação.
- `unreadCounts`, `chatNotifications`: selos de notificação.
- `abortControllers`: cancelam as gerações em andamento.

As mensagens não ficam nesta store: elas ficam no cache do React Query (`useChatMessages`). O valor atual da entrada é um snapshot no nível do módulo em `chat.store.ts`, com acessores próprios, não um campo da store, para que a digitação não renderize novamente os assinantes da store.

#### `agent.store.ts`: execução dos agentes

Acompanha o estado do pipeline de agentes durante e depois da geração:

- `activeAgents`: agentes em execução no momento.
- `thoughtBubbles`: o raciocínio do agente, exibido em tempo real.
- `echoMessages`: a câmara de eco (chat simulado de espectadores).
- `cyoaChoices`: a interface de escolhas ramificadas.
- `lastResults`, `taskProgress`: o resultado mais recente por agente e as entradas de progresso em tempo real.
- `failedAgentTypes`, `failedAgentFailures`: agentes que deram erro (para a interface de nova tentativa).

#### `game-state.store.ts`: companheiro de RPG

Guarda o contexto de cena e de mundo do Roleplay Mode:

- `current` (GameState): data, hora, local, clima, personagens presentes, eventos, atributos do jogador, missões e inventário.
- `isVisible`, `expandedSections`: estado de exibição do HUD (a faixa de informações no topo do chat).

#### `encounter.store.ts`: sistema de combate

Estado do combate por turnos:

- `active`: indica se há um encontro em andamento.
- `party`, `enemies`: combatentes com HP, ataques e status.
- `environment`: detalhes da arena.
- `playerActions`, `encounterLog`: a fila de ações e o histórico.
- `combatResult`: vitória, derrota, fuga ou interrupção.

#### `gallery.store.ts`: sobreposições de imagem

- `pinnedImages`: imagens e vídeos fixados na área do chat como sobreposição, salvos no localStorage.

### React Query (dados do servidor)

O TanStack React Query busca e armazena em cache todos os dados do servidor. Ele está configurado em `lib/query-client.ts`:

- Tempo de validade: 30 segundos (padrão global).
- Nova tentativa: 1 tentativa.
- Nova busca ao focar a janela: desativada.
- Cache: só em memória, sem persistência.

Cada entidade tem um arquivo de hooks próprio, que exporta os hooks de consulta e de mutação.

## Referência de hooks

Todos os hooks ficam em `src/hooks/` e seguem o padrão `use-{entity}.ts`. As tabelas abaixo mostram os principais hooks. A lista completa fica em `packages/client/src/hooks/`.

### Hooks de chat (`use-chats.ts`)

| Hook                               | Tipo           | Descrição                                  |
| ---------------------------------- | -------------- | -------------------------------------------- |
| `useChats()`                       | Query          | Todos os chats                                    |
| `useChat(id)`                      | Query          | Um chat pelo ID                            |
| `useChatMessages(chatId, pageSize)` | Infinite Query | Mensagens paginadas de um chat                |
| `useChatGroup(groupId)`            | Query          | Grupo de chats                                   |
| `useCreateChat()`                  | Mutation       | Cria um chat                            |
| `useDeleteChat()`                  | Mutation       | Exclui um chat                            |
| `useUpdateChatMetadata()`          | Mutation       | Atualiza os metadados do chat (agentes, sprites e mais) |
| `useBranchChat()`                  | Mutation       | Cria uma ramificação do chat a partir de uma mensagem        |
| `useUpdateMessage()`               | Mutation       | Edita o conteúdo da mensagem (atualização otimista)     |
| `useDeleteMessage()`               | Mutation       | Exclui uma mensagem                 |
| `useDeleteMessages()`              | Mutation       | Exclui várias mensagens                    |
| `useSetActiveSwipe()`              | Mutation       | Troca para outro swipe da geração       |
| `usePeekPrompt()`                  | Mutation       | Prévia do prompt montado                    |
| `useClearAllData()`                | Mutation       | Exclui tudo (ação destrutiva)              |

### Hooks de personagem (`use-characters.ts`)

| Hook                   | Tipo     | Descrição                            |
| ---------------------- | -------- | -------------------------------------- |
| `useCharacters()`      | Query    | Todos os personagens                         |
| `useCharacter(id)`     | Query    | Um personagem com os dados do card já interpretados |
| `useCreateCharacter()` | Mutation | Cria um personagem                       |
| `useUpdateCharacter()` | Mutation | Atualiza os dados do card de personagem            |
| `useDeleteCharacter()` | Mutation | Exclui um personagem                       |
| `useUploadAvatar()`    | Mutation | Faz upload da imagem de avatar                    |
| `usePersonas()`        | Query    | Todas as personas                         |
| `usePersona(id)`       | Query    | Uma persona                         |
| `useCreatePersona()`   | Mutation | Cria uma persona                       |
| `useUpdatePersona()`   | Mutation | Atualiza uma persona                       |
| `useDeletePersona()`   | Mutation | Exclui uma persona                       |
| `useCharacterGroups()` | Query    | Grupos de personagens                       |
| `usePersonaGroups()`   | Query    | Grupos de personas                         |

### Hooks de preset (`use-presets.ts`)

| Hook                           | Tipo     | Descrição                                                 |
| ------------------------------ | -------- | ---------------------------------------------------------- |
| `usePresets()`                 | Query    | Todos os presets                                                |
| `usePresetFull(id)` | Query | Um preset com suas seções, grupos e variáveis |
| `useDefaultPreset()`           | Query    | O preset padrão                                         |
| `useUpdatePreset()`            | Mutation | Atualiza um preset                                              |
| `useDeletePreset()`            | Mutation | Exclui um preset                                              |
| `useDuplicatePreset()` | Mutation | Duplica um preset |
| `useSetDefaultPreset()` | Mutation | Define um preset como padrão |
| `useCreateSection()` | Mutation | Cria uma seção de prompt (os hooks de atualização, exclusão e reordenação ficam no mesmo arquivo) |
| `useCreateGroup()` | Mutation | Cria um grupo de seções (os hooks de atualização e exclusão ficam no mesmo arquivo) |
| `useCreateVariable()` | Mutation | Cria uma variável do preset, antes chamada de bloco de escolha (os hooks de atualização, exclusão e reordenação ficam no mesmo arquivo) |

### Hooks de agente (`use-agents.ts`)

| Hook                 | Tipo     | Descrição                     |
| -------------------- | -------- | ------------------------------- |
| `useAgentConfigs()`  | Query    | Todas as configurações de agente        |
| `useCreateAgent()`   | Mutation | Cria um agente personalizado             |
| `useUpdateAgent()`   | Mutation | Atualiza a configuração de um agente               |
| `useDeleteAgent()`   | Mutation | Exclui um agente                    |

### Hook de geração (`use-generate.ts`)

O hook mais complexo. Ele devolve `{ generate, retryAgents }`.

A função `generate(params)` recebe um único objeto de opções, com campos como `chatId`, `connectionId`, `userMessage`, `regenerateMessageId`, `continueMessageId`, `impersonate` e `attachments`. Ela devolve `false` quando já existe uma geração em andamento naquele chat. O fluxo é este:

1. Definir o estado de streaming em `chat.store.ts`.
2. Enviar a requisição de geração para `/api/generate`.
3. Interpretar eventos SSE como `token`, `agent_start`, `agent_result`, `agent_error`, `thinking`, `tool_call`, `game_state`, `game_state_patch`, `text_rewrite`, `scene_created`, `done` e `error`.
4. Atualizar o cache do React Query com as novas mensagens.
5. Preencher a store de agentes com as bolhas de pensamento e as informações de depuração.
6. Tratar os erros com notificações do tipo toast.

### Outros hooks

A pasta `src/hooks/` também tem muitos hooks específicos de cada recurso. Uma amostra representativa:

| Arquivo                           | Finalidade                                   |
| ------------------------------ | ----------------------------------------- |
| `use-connections.ts`           | CRUD de conexões de API, mais o teste             |
| `use-lorebooks.ts`             | CRUD de lorebooks e entradas                    |
| `use-scene.ts`                 | Planejamento, criação e conclusão de cena       |
| `use-encounter.ts`             | Início, ação e resumo de encontros de combate     |
| `use-autonomous-messaging.ts`  | Verificação e agendamento de mensagens autônomas  |
| `use-idle-detection.ts`        | Detector de 10 minutos de inatividade  |
| `use-background-autonomous.ts` | Verificação em segundo plano para chats inativos      |
| `use-translate.ts`             | Tradução de texto                          |
| `use-apply-regex.ts`           | Execução de scripts de regex nas mensagens         |
| `use-custom-tools.ts` | CRUD de ferramentas personalizadas, reordenação e ativação ou desativação em lote |
| `use-knowledge-sources.ts`     | Gerenciamento das fontes de conhecimento                |
| `use-gallery.ts`               | Imagens da galeria do chat                           |
| `use-chat-folders.ts`          | CRUD de pastas de chat, mais a reordenação                |
| `use-regex-scripts.ts` | CRUD de scripts de regex, reordenação e ativação ou desativação em lote |
| `use-haptic.ts`                | Conexão e comandos de dispositivos hápticos      |

## Guia de componentes

### Sistema de chat (`components/chat/`)

O sistema de chat é a maior área de recursos. O arquivo `ChatArea.tsx` carrega sob demanda três superfícies de renderização: Conversation, Roleplay e Game Mode.

#### Modo Conversation (`ChatConversationSurface.tsx`)

Chat no estilo mensageiro. O estilo de mensagem clássico, que é o padrão, mostra todas as mensagens à esquerda com o avatar. O estilo de balões coloca as mensagens do usuário à direita e as do assistente à esquerda. Recursos:

- Paginação com rolagem infinita (as mensagens antigas carregam quando você rola para cima).
- Ações por mensagem: editar, copiar, regenerar, excluir, criar ramificação, espiar o prompt.
- Suporte a anexos (imagens e arquivos).
- Seletores de emoji e de GIF.
- Comandos de barra.
- Sons de notificação em mensagens novas.
- Rascunhos preservados por chat.

#### Modo Roleplay (`ChatRoleplaySurface.tsx`)

Uma interface escura e imersiva, com tema de RPG. Tem tudo o que o Conversation tem, e ainda:

- Sprites de personagem (a imagem do personagem no palco) com troca de expressão comandada pelo agente de expressão.
- O HUD do Roleplay, que mostra o estado do jogo (hora, local, clima, personagens presentes).
- Efeitos de clima (sobreposições de partículas combinando com o clima da cena).
- O painel da câmara de eco (reações simuladas de espectadores).
- Encontros de combate com um sistema de ações por turnos.
- Um painel de World Info com as entradas de lorebook ativas.
- Um sistema de cenas para mini-roleplays ramificados.
- Imagens de plano de fundo com transição em crossfade.

#### Game Mode (`GameSurface.tsx`)

A superfície do Game Master (o mestre do jogo) por IA. Ela fica fora da pasta do chat, em `components/game/GameSurface.tsx`. O arquivo `ChatArea.tsx` a renderiza quando o modo do chat é `game`. Ela lê as stores dedicadas ao jogo (`game-mode.store.ts`, `game-asset.store.ts`, `game-state.store.ts`) e comanda sessões, rolagens de dados, testes de perícia, mapas e storyboards de turno pelos hooks de `use-game.ts` e `use-game-storyboards.ts`.

#### Componentes principais

- `ChatArea.tsx`: o orquestrador central. Busca todos os dados (mensagens, personagens, personas), monta o mapa de personagens, determina o modo do chat e renderiza a superfície certa.
- `ChatMessage.tsx`: renderiza uma mensagem com markdown, navegação entre swipes (respostas alternativas), edição e menus de ação. Usa o subcomponente não controlado `EditTextarea` para evitar re-renderizações durante a edição.
- `ChatInput.tsx`: a entrada do usuário, com redimensionamento automático, rascunhos preservados, autocompletar de comandos de barra, tratamento de anexos e inserção de emoji ou GIF.

### Componentes de editor

Cada tipo de recurso tem um editor de tela cheia que substitui a área do chat:

| Editor            | Arquivo                                          | O que gerencia                                                                         |
| ----------------- | --------------------------------------------- | ------------------------------------------------------------------------------- |
| Editor de card | `components/cards/CardEditorScreen.tsx` | Cards de personagem e de persona: campos, avatar, imagens, stats, versões, metadados |
| Editor de lorebook   | `components/lorebooks/LorebookEditor.tsx`     | Metadados do lorebook e entradas com chaves, regras de ativação, configurações de inserção   |
| Editor de preset     | `components/presets/PresetEditor.tsx`         | Seções de prompt, grupos, marcadores, parâmetros de geração, blocos de escolha          |
| Editor de conexão | `components/connections/ConnectionEditor.tsx` | Provedor de API, URL base, modelo, janela de contexto, flags                            |
| Editor de agente      | `components/agents/AgentEditor.tsx`           | Modelo de prompt do agente, fase, conexão, ferramentas, configurações                       |

**Um único editor de card para personagens e personas.** `AppShell` monta `CardEditorScreen` com uma `library` (`character` ou `persona`) e o id do card, com a chave `${library}:${id}`, para que abrir outro card monte uma tela nova. A tela é a parte que as duas bibliotecas compartilham: a leitura única do card (`useCharacter`), a sessão de rascunho (`useCardEditorSession`), a trava de gravação (`useCardWriteLock`), o estado de mudanças não salvas e o aviso ao descarregar a página, o salvamento ao sair, o estado de salvamento e a revisão de campos da Prof. Mari. O que uma biblioteca faz de diferente (regras de salvamento, avatar, exclusão, menu, janelas e seções que mostra) vem do hook de ações de card dela, `characters/use-character-card-actions.tsx` ou `personas/use-persona-card-actions.tsx`, pelo contrato em `cards/card-editor-actions.ts`. A tela chama os dois hooks a cada renderização, e o da biblioteca que não está aberta recebe `id: null` e fica inativo. As próprias seções são componentes compartilhados `components/cards/Card*Section.tsx` que recebem `library` e `cardId` como props. Uma regra que deve valer para as duas bibliotecas fica na tela ou em uma seção compartilhada, não em um dos hooks.

### Sistema de janelas (`components/modals/`)

As janelas são renderizadas por `components/layout/ModalRenderer.tsx`. Ele lê `ui.store.modal` e renderiza o componente correspondente dentro de `Suspense`. Os componentes de janela ficam em `components/modals/`.

Os tipos de janela atuais incluem (a lista é ilustrativa, não completa):

| Tipo                       | Componente                     | Finalidade                                    |
| -------------------------- | ----------------------------- | ------------------------------------------ |
| `create-character`         | `CreateCharacterModal`        | Criação rápida de personagem (nome e avatar) |
| `create-connection`        | `CreateConnectionModal`       | Criação rápida de conexão                   |
| `create-persona`           | `CreatePersonaModal`          | Criação rápida de persona                      |
| `create-lorebook`          | `CreateLorebookModal`         | Criação rápida de lorebook                     |
| `create-preset`            | `CreatePresetModal`           | Criação rápida de preset                       |
| `import-character`         | `ImportCharacterModal`        | Importação de JSON, PNG, CharX, Marinara ou ZIP             |
| `import-connection`        | `ImportConnectionModal`       | Importação de um pacote de conexão              |
| `import-lorebook`          | `ImportLorebookModal`         | Importação a partir de arquivo                            |
| `import-preset`            | `ImportPresetModal`           | Importação a partir de arquivo                            |
| `import-persona`           | `ImportPersonaModal`          | Importação a partir de arquivo                            |
| `character-card-update`    | `CharacterCardUpdateModal`    | Revisão da evolução de card proposta pelo agente       |
| `agent-write-approval`     | `AgentWriteApprovalModal`     | Consentimento e revisão de escrita do agente            |
| `docs-viewer`              | `DocsViewerModal`             | Navegador de documentação dentro do aplicativo              |
| `st-bulk-import`           | `STBulkImportModal`           | Importação em massa de dados do SillyTavern           |
| `about-me-viewer`          | `AboutMeViewerModal`          | Visualização de um About Me do Conversation Mode          |
| `scene-prompt-preferences` | `ScenePromptPreferencesModal` | Preferências de prompt de cena          |

Padrão das janelas: todas aceitam `{ open, onClose }`, envolvem o conteúdo no componente base `Modal`, usam mutações para as chamadas de API e mostram o estado de carregamento a partir de `mutation.isPending`.

<a id="panel-system-componentspanels"></a>

### Sistema de painéis (`components/panels/`)

Os painéis abrem na barra lateral no lugar de Chats e mostram listas de recursos com busca, ordenação e filtros. Ao clicar em um recurso, o editor completo dele abre no painel central.

Os painéis são registrados em dois lugares:

1. `PANEL_CONFIG` (em `panel-config.tsx`): título, ícone, cor do gradiente e texto de ajuda.
2. `RIGHT_PANELS` (em `right-panel-panels.ts`): o mapa de componentes.

Os painéis preservam o estado por meio de um Set `mountedPanels` mantido em um `useState` dentro de `RightPanel`. Ele registra os painéis já visitados. Depois de montado, um painel permanece no DOM (oculto com `display: none` ou `aria-hidden`) para preservar o estado. O Set pertence a uma montagem de `RightPanel`, então uma remontagem, como a reabertura do painel no celular, começa apenas com o painel atual. Um painel que pode flutuar (`FLOAT_PANEL_IDS` em `ui.store.ts`) mantém o estado também nesse caso: `PanelHome.tsx` o renderiza uma única vez, e só o nó do DOM dele passa da barra lateral para a janela e vice-versa.

### Primitivos de interface (`components/ui/`)

| Componente          | Descrição                                                            |
| ------------------ | --------------------------------------------------------------------- |
| `Modal`            | Janela base, com clique no fundo, tecla Esc e animações de entrada e saída. `resizeKey` a torna redimensionável no computador (bordas e cantos, continua centralizada) e lembra o tamanho por chave numa store própria, a `modal-sizes.store.ts` |
| `ColorPicker`      | Seletor de cor sólida ou gradiente, com amostras prontas                   |
| `ExpandedTextarea` | Sobreposição em portal e tela cheia para editar blocos grandes de texto              |
| `EmojiPicker`      | Popover de emojis com busca (renderizado em portal)                            |
| `GifPicker`        | Busca de GIFs pela API do Giphy                                          |
| `HelpTooltip`      | Ícone que, ao passar o mouse, mostra uma dica posicionada em portal                     |
| `LibraryToolbar` | Barra de ferramentas compartilhada por todos os painéis da biblioteca (veja abaixo) |
| `EditorHeader` | O cabeçalho compartilhado pelos editores de página inteira (veja abaixo) |

Todos os componentes de interface usam props controladas (value mais onChange) e renderização em portal para as sobreposições.

**Os painéis de biblioteca usam `LibraryToolbar`.** Os painéis Characters, Personas, Lorebooks, Agents e Connections e as abas do painel Presets renderizam por ele os controles do topo: uma linha opcional de biblioteca (um botão de largura total ou o par Download / Open Library), **Add** (Adicionar) ao lado de **Import** (Importar) ou **Import / Export** (Importar / Exportar), a busca com o menu de ordenação compartilhado e um menu `⋯` (Selecionar e `moreActions`), New Folder e os filtros do painel como `children`. As linhas são props tipadas, e não slots, para que os painéis de biblioteca usem a mesma marcação. Adicione uma prop ali em vez de montar uma barra de ferramentas à mão em um painel.

`LibraryToolbar.tsx` também exporta `SegmentedButtons`, um botão longo `.mari-chrome-segmented` dividido por `|`. Ele desenha o par Baixar / Abrir a biblioteca e as abas **Prompts** / **Regexes** / **Ferramentas** / **Perfis** do painel Presets, para que a linha superior de todos os painéis tenha a mesma altura. Ele também desenha as abas do painel de conexões. Passar `groupLabel` transforma a linha em um `role="group"`, e `pressed` define o `aria-pressed` de cada botão. Com `mode="tabs"`, a linha é um `role="tablist"` com teclas de seta, e `pressed` define `aria-selected`. `.mari-chrome-segmented` tem `flex-shrink: 0`, então o contêiner de rolagem flex de altura fixa de um painel (como em Personagens) não consegue comprimir a linha.

**Os editores de página inteira usam `EditorHeader`.** Ele desenha Voltar, o bloco do ícone, o nome, as ações e Fechar, em um de dois layouts. Um editor com seções usa `EditorShell` (`EditorShell.tsx`), que passa `shell` para o cabeçalho e lista as seções em um painel ao lado, ou em uma gaveta nos editores estreitos. Fora de um shell, as ações ganham uma linha própria nos celulares. Nos celulares, Salvar mostra só o ícone. O nome, o conteúdo do bloco e os botões são slots, então cada editor mantém seu próprio campo de nome e seus controles. Monte os botões do cabeçalho com `EditorSaveButton` e `EditorHeaderAction`: o rótulo deles é sempre tanto a dica quanto o nome acessível. Acrescente um slot ou uma parte ali em vez de montar um cabeçalho à mão em um editor.

### Qual elemento compartilhado usar

Use estes antes de escrever um controle ou ajudante próprio: uma cópia particular fica sem as correções feitas no compartilhado. Os caminhos ficam em `packages/client/src/`.

| Para | Use | De |
| --- | --- | --- |
| Uma janela de diálogo, ou um painel inferior nos celulares | `Modal`, com `footer` para os botões | `components/ui/Modal.tsx` |
| Uma confirmação, uma entrada de texto, um aviso ou uma escolha curta | `showConfirmDialog`, `showPromptDialog`, `showAlertDialog`, `showChoiceDialog` | `lib/app-dialogs.ts` |
| Um menu ou um pequeno painel ao lado de um botão ou campo | `Popover`, com `MenuItems` para as linhas de menu | `components/ui/Popover.tsx` |
| Escape, toques e cliques fora e Voltar para uma camada | `useDismiss` | `hooks/use-dismiss.ts` |
| Um valor de uma lista fixa | `Select` (veja [Seletores e listas suspensas](#pickers-and-dropdowns)) | `components/ui/Select.tsx` |
| Uma caixa de busca | `SearchInput` | `components/ui/SearchInput.tsx` |
| Um painel de campos com título em um editor | `FieldGroup` | `components/ui/FieldGroup.tsx` |
| Uma escolha entre poucas, como uma linha de botões | `AgentSettingsSegmentedControl` (`variant="joined"` para uma única linha com borda) | `components/chat/AgentSettingsControls.tsx` |
| Uma lista vazia da barra lateral | `EmptyState` | `components/ui/EmptyState.tsx` |
| A linha de cabeçalho de uma pasta da biblioteca | `LibraryFolderHeader` | `components/ui/LibraryFolderHeader.tsx` |
| Um campo numérico | `DraftNumberInput`: mantém o texto digitado e confirma ao sair do campo ou com Enter | `components/ui/DraftNumberInput.tsx` |
| Um indicador de carregamento | `Spinner` | `components/ui/Spinner.tsx` |
| Um botão da barra lateral, do painel ou da barra de ferramentas | `Button`, ou `IconButton` para um ícone sozinho, com `variant` (`primary`, `danger`, `card`, `chip`) e `size` (`compact`, `small`, `icon`) | `components/ui/Button.tsx` |
| Um campo de texto na mesma moldura | `Input` (`compact` para a altura pequena) e `Textarea` | `components/ui/Input.tsx` |
| Botões no rodapé de um `Modal` ou em um painel inferior de celular | `SHEET_BUTTON_PRIMARY`, `SHEET_BUTTON_SECONDARY`, `SHEET_BUTTON_DESTRUCTIVE`, `SHEET_BUTTON_QUIET` | `components/ui/neutral-surface-styles.ts` |
| Um toast para uma ação que falhou | `toastError(error, fallback)` | `lib/error-text.ts` |
| Uma media query em um componente | `useMatchMedia`, com uma consulta nomeada como `PHONE_LAYOUT_QUERY` | `hooks/use-match-media.ts` |
| Ler um arquivo escolhido ou arrastado | `readBlobAsDataUrl` | `lib/read-file.ts` |

Antes de excluir, peça confirmação com `showConfirmDialog({ ..., tone: "destructive" })`, nunca com o `confirm()` do navegador.

## Cliente de API (`lib/api-client.ts`)

Toda a comunicação com o servidor passa pelo objeto `api`:

```typescript
import { api, ApiError } from "@/lib/api-client";
```

| Método                         | Assinatura           | Descrição                           |
| ------------------------------ | ------------------- | ------------------------------------- |
| `api.get<T>(path)`             | `GET /api{path}`    | Busca JSON                            |
| `api.post<T>(path, body)`      | `POST /api{path}`   | Envia JSON e recebe JSON               |
| `api.put<T>(path, body)`       | `PUT /api{path}`    | Atualização completa                            |
| `api.patch<T>(path, body)`     | `PATCH /api{path}`  | Atualização parcial                        |
| `api.delete(path)`             | `DELETE /api{path}` | Exclui um recurso                       |
| `api.upload(path, FormData)`   | `POST /api{path}`   | Upload de arquivo multipart                 |
| `api.download(path, filename)` | `GET /api{path}`    | Download com janela de salvar como          |
| `api.streamEvents(path, body)` | `POST /api{path}`   | Gerador assíncrono de SSE (todos os tipos de evento) |

Os erros lançam `ApiError`, que carrega as propriedades `status` e `message`.

<a id="pickers-and-dropdowns"></a>

## Seletores e listas suspensas

Todo controle para escolher um valor abre a mesma janela de seleção. Altere a aparência, o estilo das linhas ou a largura apenas nos componentes compartilhados abaixo. Não use o `<select>` nativo nem crie uma lista em uma janela flutuante própria.

| Camada | Arquivo | Responsabilidade |
| --- | --- | --- |
| Janela | `components/ui/PickerWindow.tsx` | No computador, a janela flutua ao lado do campo e se ajusta às linhas. A largura mínima é a do campo, e a máxima é 352 px ou a do campo, se for maior. No celular, ela abre em um painel inferior (`Modal`). Dentro de outro `Modal`, continua flutuante para evitar dois painéis sobrepostos. Escape, Voltar, clique fora da janela e rolagem do campo para fora da tela a fecham. |
| Linhas | `components/ui/PickerParts.tsx` | `PickRow` (imagem, título, texto secundário que pode ocupar duas linhas, selo, marca ou caixa de seleção), `PickerSearch`, cabeçalhos de pastas e `usePickerKeyboard` (setas e Enter). |
| Lista | `components/ui/PickerFolderList.tsx` | Conteúdo: busca, linhas agrupadas por pasta da biblioteca ou `group`, seleção única ou múltipla e "Add all" por pasta. |
| Campos | `components/ui/Select.tsx` | `Select` escolhe um valor de uma lista fixa e substitui o `<select>` nativo. Abre por um controle combobox, tem busca a partir de `SELECT_SEARCH_MIN` opções e aceita setas e digitação para localizar opções com o campo fechado. |
|  | `components/ui/PickerField.tsx` | `PickerField` (um item, com opção None e pastas), `PickerListField` / `PickerListWindow` (vários itens, listados abaixo do campo com botões de remoção) e `useFieldWindow` (estado de abertura e foco de volta no campo ao fechar). |
|  | `components/ui/LibraryPickers.tsx`, `components/characters/CharacterSelect.tsx` | Campos de preset, lorebook, personagem e persona construídos com os componentes acima. |

Como adicionar um seletor:

- **Um valor de uma lista:** `Select`. Passe um `label` para nomear o campo e dar título à janela.
- **Um item da biblioteca** (com pastas, imagens e a opção None): `PickerField` ou o campo correspondente em `LibraryPickers.tsx`.
- **Vários itens:** `PickerListField`. Escape e cliques fora fecham a janela. Escolher um item a mantém aberta.
- **Um controle que não é campo** (por exemplo, um botão que abre poucas opções, como "Link to Conversation"): use `useFieldWindow` para o estado de abertura e o foco, `PickerWindow` ancorado ao botão e `PickerFolderList` ou linhas `PickRow` dentro da janela.

Ainda não está no seletor compartilhado: o seletor de conexão e modelo (`ConnectionSelect` / `ModelPicker`, com janela própria) e o menu de status da entrada do lorebook (`LorebookEntryRow.tsx`, um menu que ele mesmo posiciona). Os demais controles com interfaces próprias não são seletores: galerias de ícones (`StatIconPicker`), preenchimento automático de tags e menus de contexto e ação.

**Testes.** O botão de `Select` tem `role="combobox"`, o valor escolhido em `data-value` e uma janela `dialog` nomeada pelo rótulo do campo. Linhas têm `data-pick-row`. Em seleção única, a linha escolhida tem `aria-current="true"`. Em seleção múltipla, as linhas têm `aria-pressed`. Em `e2e/select-field.ts`, `chooseOption` e `pickerLabels` substituem o `selectOption` que o Playwright usava nos seletores nativos antigos.

## Sistema de estilos

### Tailwind CSS v4

O projeto usa Tailwind CSS v4 com o plugin `@tailwindcss/vite` (sem precisar de configuração de PostCSS). Os tokens de tema vêm das propriedades CSS personalizadas de `globals.css`:

```css
@theme {
  --color-primary: var(--primary);
  --color-background: var(--background);
  --color-border: var(--border);
  /* ... */
}
```

### Arquitetura de temas

O arquivo `globals.css` está dividido em seções nomeadas. Entre elas estão o mapeamento `@theme` do Tailwind, as variáveis do tema escuro, os ajustes do tema claro, o reset base, os cursores personalizados, as barras de rolagem, os painéis de vidro, os utilitários de brilho, os componentes de interface e as animações de keyframe. Outras seções cuidam da Professor Mari, das janelas flutuantes e gavetas, dos menus, dos elementos comuns de painéis e editores, das animações do chat, do estilo de chat por modo, das regras responsivas, do tema importado do SillyTavern, das regras de acessibilidade, das dicas de desempenho, do tamanho de exibição e do Game Mode.

### Temas personalizados

Os usuários podem criar temas próprios. As definições de tema ficam no servidor Marinara e sincronizam entre os dispositivos conectados. O tema personalizado ativo também é compartilhado. O componente `CustomThemeInjector.tsx` insere o CSS em uma tag `style`.

O CSS de um tema sincronizado pode pedir o motor nativo Accent Pulse com `--marinara-theme-accent-pulse: enabled`. Acrescente `--marinara-theme-accent-pulse-source: #a78bfa` (ou um gradiente) quando o pulso precisar usar uma cor de destaque específica do tema em vez da cor de destaque atual de Appearance.

### Personal Extensions

As Personal Extensions são código em sandbox, guardado no servidor e aprovado por hash exato. A interface de Addons usa `use-personal-extensions.ts`; `PersonalExtensionInjector.tsx` hospeda o código de Browser aprovado em um Worker dedicado, dentro de um iframe em sandbox de origem opaca, e intermedeia instantâneos imutáveis do contexto do chat ativo. Os campos de contexto estão sempre presentes; fora de um chat ativo, `chatId` e `characterId` ficam como `null` e `characterIds` fica vazio. Os campos limitados do card de personagem ativo e da persona selecionada exigem permissões declaradas separadamente e vinculadas ao hash. As extensões de servidor rodam em um processo Node separado, dentro do Seatbelt do macOS ou do Bubblewrap do Linux, e falham de forma fechada quando nenhum dos dois está disponível. Fontes externas exigem a liberação pelo arquivo `.env` e a ativação em Danger Zone nas fronteiras de listagem, aprovação e execução.

Leia [Arquitetura das Personal Extensions](https://github.com/Pasta-Devs/Marinara-Engine/blob/main/docs/development/personal-extensions.md) antes de mexer nesse recurso.

## Pacote compartilhado (`packages/shared`)

O frontend importa tipos, schemas e constantes de `@marinara-engine/shared`.

### Constantes

Arquivos importantes em `packages/shared/src/constants/`:

- `defaults.ts`: exporta itens como `APP_VERSION`, `PROFESSOR_MARI_ID`, `DEFAULT_CONNECTION_ID`, `DEFAULT_GENERATION_PARAMS`, `MAX_FILE_SIZES` e `LIMITS`. É a fonte da versão e guarda as configurações de geração padrão.
- `providers.ts`: exporta `PROVIDERS`, as configurações dos provedores de API (OpenAI, Anthropic, Google e outros) com URLs e autenticação.
- `model-lists.ts`: catálogos estáticos de modelos por provedor, mais `IMAGE_GENERATION_SOURCES` para os provedores de geração de imagens.
- `agent-prompts.ts`: prompts de resumo e de secret plot só do pacote base, mais a busca em tempo de execução dos prompts fornecidos pelos pacotes de agente instalados.

### Schemas (Zod)

Toda validação de entrada usa schemas Zod de `packages/shared/src/schemas/`. Arquivos representativos:

| Arquivo de schema             | Entidades                                                           |
| ----------------------- | ------------------------------------------------------------------ |
| `agent.schema.ts`       | Criação e atualização de AgentConfig, fases do agente, tipos de resultado          |
| `character.schema.ts`   | Cards de personagem, metadados de compatibilidade, character books, grupos   |
| `chat.schema.ts`        | Criação de chat, criação de mensagem, requisição de geração                   |
| `connection.schema.ts`  | Criação e atualização de conexões de API                                   |
| `custom-tool.schema.ts` | Definições de ferramentas personalizadas                                            |
| `lorebook.schema.ts`    | Criação e atualização de lorebook e entradas, condições de ativação, agendas |
| `prompt.schema.ts`      | Preset, seção, grupo, bloco de escolha, parâmetros de geração          |
| `regex.schema.ts`       | Criação e atualização de scripts de regex                                   |
| `personal-extension.schema.ts` | Rascunhos de Personal Extension, aprovação por hash exato, reversão e armazenamento privado |

A pasta também guarda os schemas das configurações do aplicativo, dos perfis de configurações de chat, das chamadas do Conversation, dos emojis e stickers personalizados, do Noodle e dos temas.

### Tipos

As definições de tipo das entidades ficam em `packages/shared/src/types/`. Uma amostra dos arquivos principais:

| Arquivo de tipos             | Interfaces principais                                                                                              |
| --------------------- | ---------------------------------------------------------------------------------------------------------- |
| `agent.ts`            | `AgentConfig`, `AgentResult`, `AgentContext`, `BUILT_IN_AGENTS` (os tipos de ferramentas ficam em `features/function-calls/tool-definitions.ts`) |
| `character.ts`        | `Character`, `CharacterCardV2`, `CharacterData`, `RPGStatsConfig`                                           |
| `chat.ts`             | `Chat`, `ChatMetadata`, `Message`, `MessageExtra`, `GenerationInfo`, `StreamEvent`                          |
| `connection.ts`       | `APIConnection`, `ModelInfo`, `ModelCapabilities`, `ConnectionTestResult`                                   |
| `combat-encounter.ts` | `CombatPartyMember`, `CombatEnemy`, `CombatActionResult`, `EncounterSettings`                               |
| `game-state.ts`       | `GameState`, `PresentCharacter`, `PlayerStats`, `QuestProgress`, `InventoryItem`                            |
| `lorebook.ts`         | `Lorebook`, `LorebookEntry`, `ActivationCondition`, `LorebookSchedule`, `QuestData`                         |
| `persona.ts`          | `Persona`, `PersonaStatsConfig`                                                                             |
| `personal-extension.ts` | `PersonalExtension`, metadados de execução, revisões, origem e estado de execução no servidor                         |
| `prompt.ts`           | `PromptPreset`, `PromptSection`, `PromptGroup`, `ChoiceBlock`, `GenerationParameters`                       |
| `scene.ts`            | `SceneMeta`, `SceneFullPlan`                                                                                |
| `haptic.ts`           | `HapticDevice`, `HapticStatus`, `HapticDeviceCommand`                                                       |

### Utilitários

| Arquivo              | Finalidade                                                                                                                                    |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| `macro-engine.ts` | `resolveMacros(template, context)`: substitui macros como `{{date}}`, `{{char}}`, `{{random}}`, `{{roll:2d6}}` e `{{getvar::name}}`     |
| `xml-wrapper.ts`  | `nameToXmlTag()`: converte um nome de exibição em um slug de marcação XML ("World Info (Before)" vira "world_info_before")                     |

## Endpoints da API

O servidor (`packages/server`) expõe APIs REST sob `/api`. Este é um mapa geral, não a lista completa. A fonte da verdade é o arquivo `packages/server/src/routes/index.ts` junto com os arquivos de rota individuais. Os prefixos registrados ali, mas não descritos abaixo, incluem `/api/access`, `/api/admin`, `/api/android-auth`, `/api/audio`, `/api/builtin-embedding`, `/api/builtin-tts`, `/api/chat-insights`, `/api/connection-accounts`, `/api/csrf`, `/api/custom-agent-repositories`, `/api/decision`, `/api/desktop-channel`, `/api/docs`, `/api/gallery-descriptions`, `/api/library-folders`, `/api/local-models`, `/api/multiplayer`, `/api/notices`, `/api/notification-sound`, `/api/source-mode`, `/api/ui-languages` e `/api/utility-sidecar`.

### Recursos principais

| Prefixo               | Métodos                  | Descrição                                                                                |
| -------------------- | ------------------------ | ----------------------------------------------------------------------------------------- |
| `/api/characters`    | GET, POST, PATCH, DELETE | CRUD de personagens, grupos, exportação (JSON ou PNG)                                               |
| `/api/chats`         | GET, POST, PATCH, DELETE | CRUD de chats, mensagens, metadados, conectar e desconectar                                     |
| `/api/prompts`       | GET, POST, PATCH, DELETE | CRUD de presets, seções, grupos, variáveis, exportação                                      |
| `/api/connections`   | GET, POST, PATCH, DELETE | CRUD de conexões de API, duplicar, testar                                                      |
| `/api/agents`        | GET, POST, PATCH, DELETE | CRUD de agentes, mensagens de eco, execuções; os agentes nativos são ativados por `PUT /api/agents/toggle/:agentType` |
| `/api/lorebooks`     | GET, POST, PATCH, DELETE | CRUD de lorebooks, entradas, exportação                                                            |
| `/api/custom-tools` | GET, POST, PUT, PATCH, DELETE | CRUD de ferramentas personalizadas, `PUT /reorder` e `PUT /enabled` |
| `/api/regex-scripts` | GET, POST, PUT, PATCH, DELETE | CRUD de scripts de regex, `PUT /reorder` e `PUT /enabled` |
| `/api/library-folders/regex` | GET, POST, PATCH, DELETE | CRUD de pastas de regex, estado de pausa e `POST /move` |
| `/api/library-folders/functions` | GET, POST, PATCH, DELETE | CRUD de pastas de ferramentas personalizadas, estado de pausa e `POST /move` |

`PUT /api/regex-scripts/enabled` aceita `scriptIds` e `enabled`. Se faltar um ID, retorna 404 sem atualizar nenhum script. A lista de scripts de regex inclui `pausedByFolder` separadamente do estado salvo em `enabled`. `PUT /api/custom-tools/enabled` funciona da mesma forma com `toolIds`, e a lista de ferramentas personalizadas também inclui `pausedByFolder`. Uma ferramenta em uma pasta pausada nunca é oferecida ao modelo.

As ferramentas de memória dos agentes usam `/api/agents/memory/:agentType/:chatId`, onde `agentType` é a string do tipo do agente e `chatId` é o id do chat de destino.

### Geração

| Endpoint                     | Método | Descrição                                          |
| ---------------------------- | ------ | ---------------------------------------------------- |
| `/api/generate`              | POST   | Geração principal por SSE, com o pipeline de agentes          |
| `/api/generate/retry-agents` | POST   | Nova tentativa por SSE para os tipos de agente informados por quem chama |

### Recursos do chat

| Prefixo                    | Endpoints                        | Descrição                  |
| ------------------------- | -------------------------------- | ---------------------------- |
| `/api/chat-folders`       | CRUD e reordenação                | Gerenciamento das pastas de chat       |
| `/api/conversation`       | schedule, status, activity, autonomous | Sistema de mensagens autônomas  |
| `/api/scene`              | create, plan, conclude           | Ramificação de cenas             |
| `/api/encounter`          | init, action, summary            | Encontros de combate            |
| `/api/translate`          | POST                             | Tradução de texto             |
| `/api/game`               | CRUD e ações                 | Sessões e estado do Game Mode |
| `/api/game-assets`        | CRUD e upload                 | Recursos de jogo                  |
| `/api/game-rulesets` | import, schema, source, remove | Conjuntos de regras do Game Mode importados |
| `/api/game-worlds` | CRUD da biblioteca e edição de mundos | Biblioteca de mundos para jogos novos e pacotes de mapa |
| `/api/game-tile-packs` | pacotes de tiles, mais `/creatures` e `/boards` | Pacotes de arte de mapa, de criaturas e de tabuleiros de luta |
| `/api/turn-games` | catalog, state, start, move, resign | Jogos de mesa do Conversation (os jogos vêm de pacotes) |
| `/api/conversation-calls` | Rotas de chamada e de sessão (rotas registradas pelo pacote de chamadas do Conversation) | Chamadas de áudio do Conversation      |

### Mídia e recursos

| Prefixo                        | Descrição                  |
| ----------------------------- | ---------------------------- |
| `/api/avatars/file/:filename` | Entrega das imagens de avatar         |
| `/api/backgrounds`            | CRUD de planos de fundo, mais o upload  |
| `/api/sprites/:characterId`   | Gerenciamento das expressões dos sprites |
| `/api/fonts`                  | Gerenciamento de fontes personalizadas       |
| `/api/gallery/:chatId`        | Imagens da galeria de cada chat      |
| `/api/global-gallery`         | Imagens da galeria global        |
| `/api/tts`                    | Rotas de Text to Speech (conversão de texto em voz)        |
| `/api/speech-to-text` | Configurações e teste do servidor de Speech to Text |
| `/api/avatar-models` | Modelos de avatar 2D e 3D dos agentes de avatar |
| `/api/avatar-generation` | Rascunhos de avatar a partir de sprites |
| `/api/avatar-classify` | Classificador de emoções dos avatares e o modelo local dele |
| `/api/youtube`                | Rotas do YouTube DJ           |
| `/api/custom-emojis`          | Recursos de emojis personalizados          |
| `/api/custom-stickers`        | Recursos de stickers personalizados        |
| `/api/gifs/search`            | Busca de GIFs (proxy do Giphy)     |

### Integrações externas

| Prefixo                          | Descrição                  |
| ------------------------------- | ---------------------------- |
| `/api/bot-browser/chub/*`       | Busca de personagens no Chub        |
| `/api/bot-browser/janny/*`      | Busca no JannyAI                  |
| `/api/bot-browser/pygmalion/*`  | Busca no Pygmalion               |
| `/api/bot-browser/wyvern/*`     | Busca no Wyvern                  |
| `/api/bot-browser/datacat/*`    | Busca no DataCat                 |
| `/api/haptic/*`                 | Controle de dispositivos hápticos        |
| `/api/spotify/*`                | Autenticação e reprodução do Spotify                 |
| `/api/knowledge-sources`        | Base de conhecimento para recuperação |

### Sistema

| Endpoint                        | Descrição                             |
| ------------------------------- | --------------------------------------- |
| `/api/updates/check` | Verifica a versão em relação aos releases do GitHub e, em instalações via Git, quanto a cópia do repositório está atrás do seu canal de atualização |
| `/api/updates/channel` | Canal de atualização, branch atual e lista de canais |
| `/api/updates/apply` | Aplica uma atualização |
| `/api/backup`                   | Backup completo, exportação e importação             |
| `/api/import/*`                 | Importação de perfis do SillyTavern e do Marinara |
| `/api/admin/clear-all`          | Limpeza total dos dados                     |
| `/api/themes`                   | Temas personalizados sincronizados                  |
| `/api/personal-extensions`      | Política, rascunhos, aprovação, execução e armazenamento privado das extensões em sandbox |
| `/api/app-settings`             | Configurações do aplicativo no servidor                |
| `/api/sidecar`                  | Runtime de modelo local                     |
| `/api/chat-presets`             | Perfis de configurações de chat (nome de endpoint legado) |
| `/api/connection-folders`       | Pastas de conexões                      |
| `/api/prompt-overrides`         | Sobrescritas dos prompts nativos               |
| `/api/achievements`             | Desbloqueio de conquistas                     |
| `/api/capability-packages` | Catálogo de agentes, instalações, atualizações, notas de versão e recursos dos pacotes |
| `/api/noodle`                   | Linha do tempo social do Noodle (registrada pelo pacote Noodle) |
| `/api/professor-mari/workspace` | Operações do espaço de trabalho da Professor Mari     |
| `/api/professor-mari/quick` | Respostas rápidas da Professor Mari e aplicação das propostas de edição delas |

## Suporte a PWA

O aplicativo é um Progressive Web App:

- Manifest: `public/manifest.json`, com o nome de aplicativo "Marinara Engine", modo de exibição standalone e tema escuro.
- Ícones: um favicon de 64px, ícones maskable de 192px e 512px e um logo de splash.
- Service worker: `public/sw.js`, escrito à mão e registrado em `main.tsx`. Ele mostra as notificações de mensagens onde uma página não pode fazer isso (Chrome no Android, um aplicativo instalado no iPhone) e abre o aplicativo quando alguém clica em uma delas. Ele não armazena arquivos em cache e não tem um tratador de `fetch`. Uma nova versão assume sem perguntar e remove os caches do worker do Workbox que as versões até a 2.5.4 tinham no mesmo endereço.
- Cache: o do próprio navegador, que segue os cabeçalhos de `platform/client-static-config.ts` no servidor. Os arquivos em `assets/` levam uma impressão digital no nome e os pacotes de sprites da Professor Mari levam uma versão no endereço, então ambos ficam por um ano. As outras imagens ficam por um dia: uma imagem substituída aparece em até um dia depois de uma atualização. O navegador pede o `index.html` toda vez.
- Onde não há worker: os aplicativos de celular não incluem o arquivo, o cliente não o registra no servidor de desenvolvimento do Vite e a janela do aplicativo para computador não tem service workers (`desktop/preload.cjs`).
- Keep-alive: `lib/keep-alive.ts` usa a Web Locks API mais pings por BroadcastChannel para a aba não hibernar.

### Detecção de divergência de versão

O arquivo `App.tsx` consulta `/api/health` a cada 5 minutos. Se a versão do servidor for diferente da versão em cache no cliente, o cliente se atualiza usando `forceRefreshSpa` em `lib/browser-runtime.ts`, que cancela o registro do service worker e limpa os caches.

Uma aba que ficou aberta durante uma atualização pode precisar de um script que o novo build não tem mais, e nenhum script carrega enquanto o servidor está inacessível. O Vite avisa dos dois casos com `vite:preloadError`. `registerPreloadErrorRecovery`, no mesmo arquivo, consulta então `/api/health`:

- Qualquer resposta, até mesmo um erro, significa que o script não existe mais. A página recarrega uma vez com o novo build.
- Se a requisição falhar ou não houver resposta em 5 segundos, o servidor está inacessível. Nesse caso a página não recarrega, porque a página de erro do navegador tomaria o lugar do Marinara. `AppRecoveryBoundary`, em `App.tsx`, avisa que o servidor está inacessível. A página consulta de novo a cada poucos segundos e recarrega assim que o servidor responde.

## Sistema de agentes

O sistema de agentes processa as respostas da IA por pipelines configuráveis. Os agentes rodam em três fases:

1. Pré-geração: antes da chamada principal ao LLM (por exemplo, inserção de contexto ou recuperação de conhecimento).
2. Paralela: junto com a geração principal (por exemplo, a câmara de eco ou o combate).
3. Pós-processamento: depois da resposta principal (por exemplo, reescrita da prosa ou atualização de lorebooks).

As novas tentativas passam por `/api/generate/retry-agents` com uma lista explícita em `agentTypes`. Uma ação ampla da interface, como o botão **Re-run Trackers** (rodar os trackers de novo), envia todos os tipos de tracker ativos. Um controle de widget individual envia só o tracker que ele acompanha.

As ferramentas de memória dos agentes, como o painel Secret Plot do Narrative Director, usam `/api/agents/memory/:agentType/:chatId`. A rota vale para os agentes configurados que guardam memória por chat. A memória de Secret Plot fica sob `director` nas configurações atuais, e `secret-plot-driver` continua aceito para os chats antigos.

### Agentes oficiais para download

A Engine, na versão leve, vem com o registro de agentes em tempo de execução vazio. Os pacotes instalados a partir do catálogo público [Pasta-Devs/Marinara-Agents](https://github.com/Pasta-Devs/Marinara-Agents) acrescentam manifestos de agente validados, pontos de entrada de recursos de cliente e servidor e slots de interface em tempo de execução. As definições ativas continuam expostas em `BUILT_IN_AGENTS` por compatibilidade, mas vêm dos pacotes instalados, e não de implementações embutidas. O catálogo oficial tem estes pacotes:

| Agente                    | Fase           | O que faz                                                      |
| ------------------------ | --------------- | ----------------------------------------------------------------- |
| `prose-guardian`         | post_processing | Cuida da qualidade da escrita (evita repetição, mostra em vez de contar)       |
| `continuity`             | post_processing | Detecta problemas de continuidade e pode gerar orientações de reescrita        |
| `director`               | pre_generation  | Insere direções narrativas e, opcionalmente, o estado do Secret Plot       |
| `echo-chamber`           | parallel        | Simula as reações da plateia                                      |
| `world-state`            | post_processing | Extrai data, hora, local e clima a partir da narrativa     |
| `expression`             | post_processing | Escolhe as expressões dos sprites dos personagens                                |
| `quest`                  | post_processing | Acompanha a criação, a atualização e a conclusão de missões                    |
| `background`             | post_processing | Escolhe imagens de plano de fundo adequadas                                |
| `character-tracker`      | post_processing | Acompanha as mudanças de estado dos personagens                                    |
| `persona-stats`          | post_processing | Acompanha as mudanças de atributos da persona do jogador                                |
| `custom-tracker`         | post_processing | Acompanha o estado estruturado definido pelo usuário                                |
| `inventory-tracker`      | post_processing | Acompanha moedas, equipamentos em uso e itens carregados                            |
| `quartermaster` | post_processing | Mantém a ficha de personagem do Roleplay, o equipamento em uso e as roupas |
| `beholder` | post_processing | Acompanha o que cada personagem veste e carrega, e os ferimentos dele |
| `relationship-tracker` | post_processing | Acompanha o que os personagens e a persona sentem uns pelos outros |
| `memory-nag` | post_processing | Lembra pontas soltas, como promessas, e as recorda ao modelo |
| `illustrator`            | post_processing | Gera prompts de imagem de cena e pedidos de mídia                  |
| `lorebook-keeper`        | post_processing | Cria e atualiza entradas de lorebook automaticamente                    |
| `card-evolution-auditor` | post_processing | Audita os cards de personagem e sugere evoluções                    |
| `combat`                 | parallel        | Acompanha os turnos de combate, o HP, a iniciativa e os resultados                |
| `html`                   | post_processing | Reescreve as respostas prontas do Roleplay para acrescentar recursos visuais em HTML dentro da ficção |
| `spotify`                | post_processing | Controla a reprodução do Music DJ (Spotify, YouTube ou música local)         |
| `knowledge-retrieval`    | pre_generation  | Recupera contexto das fontes de conhecimento                                  |
| `knowledge-router`       | pre_generation  | Encaminha as entradas de lorebook e de conhecimento relevantes                       |
| `long-term-memory` | feature | Armazena memórias duradouras e recupera contexto relevante |
| `haptic`                 | post_processing | Envia comandos para dispositivos hápticos                                 |
| `cyoa`                   | post_processing | Gera prompts de escolha                                          |
| `storyboard` | post_processing | Planeja storyboards estáticos ou animados de Game e Roleplay |
| `2d-avatars` | feature | Renderiza avatares animados 2D de personagem, com sprites ou malhas |
| `3d-avatars` | feature | Renderiza avatares 3D animados em VRM, MMD PMX, GLB e FBX |
| `conversation-calls`     | feature         | Acrescenta chamadas de áudio e vídeo ao Conversation, além das configurações relacionadas          |
| `hierarchical-maps`      | feature         | Acrescenta mapas, contexto espacial e movimentação ao Roleplay e ao Game Mode             |
| `noodle` | feature | Adiciona o feed social local do Noodle à Home |
| `otome-forge` | feature | Adiciona à Home o Otome Hearth, um jogo otome feito a partir de personagens |
| `saucelings` | feature | Adiciona à Home o Saucelings, um bichinho virtual criado por personagens |
| `slurp2` | feature | Adiciona à Home o Slurp, um aplicativo privado de criadores para personagens |
| `story-writer` | feature | Adiciona à Home o Story Writer, um espaço para escrever um livro em parceria |
| `gacha-forge` | feature | Adiciona à Home um modo de jogo gacha |
| `blackjack` | feature | Acrescenta a mesa de Blackjack ao Conversation |
| `uno`                    | feature         | Acrescenta a mesa de Last Card ao Conversation                          |
| `chess`                  | feature         | Acrescenta o tabuleiro de Chess ao Conversation                             |
| `poker`                  | feature         | Acrescenta a mesa de Texas Hold'em ao Conversation                         |
| `eightball`              | feature         | Acrescenta a mesa de 8-Ball Pool ao Conversation                         |
| `tic-tac-toe`            | feature         | Acrescenta o tabuleiro de Tic-Tac-Toe ao Conversation                     |
| `rock-paper-scissors`    | feature         | Acrescenta as partidas de Rock-Paper-Scissors ao Conversation                     |
| `wordle` | feature | Acrescenta a corrida diária de Five Letters ao Conversation |

O catálogo também tem `procedural-music` (post_processing), que compõe a própria trilha sonora. O Music DJ e o Game Mode definem o clima.

### Tipos de resultado dos agentes

Os agentes produzem resultados tipados que o frontend sabe tratar. A união `AgentResultType`, em `packages/shared/src/types/agent.ts`, inclui:

`game_state_update`, `text_rewrite`, `sprite_change`, `echo_message`, `quest_update`, `image_prompt`, `context_injection`, `continuity_check`, `director_event`, `lorebook_update`, `character_card_update`, `character_card_create`, `background_change`, `character_tracker_update`, `persona_stats_update`, `custom_tracker_update`, `inventory_tracker_update`, `spotify_control`, `youtube_control`, `local_music_control`, `haptic_command`, `cyoa_choices`, `secret_plot`, `game_master_narration`, `party_action`, `game_map_update`, `game_state_transition`, `prompt_patch`, `character_activity_update`, `frontend_theme_update`, `about_me_update` e `memory_nag`.

## Modos de chat

### Modo Conversation

Diálogo simples com um ou mais personagens de IA. Os personagens podem ter status diferentes (online, ausente, não perturbe, offline), o que muda o tempo e o estilo das respostas. Os agentes nativos são adicionados por chat, não ativados de forma global.

### Modo Roleplay

Uma experiência narrativa imersiva com acompanhamento do estado do jogo: contexto de cena (local, hora, clima), presença e humor dos personagens, atributos do jogador, inventário e missões, encontros de combate, World Info vinda dos lorebooks e expressões dos sprites.

### Game Mode

Sessões com um Game Master por IA, com membros de equipe, dados, estado do jogo, recursos, storyboards, um diário e um ciclo de sessão estruturado. O Game Mode usa stores e rotas dedicadas para o estado do jogo, os recursos, os vídeos de cena e os storyboards. Veja [Game Mode: primeiros passos](../game/getting-started.md) para o fluxo do ponto de vista de quem joga.

## Desenvolvimento

### Comandos

Instalar as dependências:

```bash
pnpm install
```

Iniciar o servidor e o cliente com hot reload:

```bash
pnpm dev
```

Rodar só o servidor de desenvolvimento do cliente:

```bash
pnpm dev:client
```

Rodar só o servidor de API:

```bash
pnpm dev:server
```

Execute a validação de base (Prettier, ESLint, verificações de tipos e builds de produção; defina `MARINARA_CHECK_JOBS=1` em uma máquina com pouca memória):

```bash
pnpm check
```

Gerar a build de produção:

```bash
pnpm build
```

### Orçamento de bundle

- Entrada principal: no máximo 1 MB.
- Por chunk: no máximo 500 KiB. Passar de qualquer um dos dois limites faz o build falhar (`bundleBudget` em `vite.config.ts`).
- Divisões de vendor: react, tanstack, motion, zustand, icons, zod, as bibliotecas de avatares 3D, ui e misc.

### Alias de caminho

`@/*` resolve para `./src/*` nas configurações do TypeScript e do Vite.

## Guias relacionados

- [Mapa da arquitetura (desenvolvedores)](architecture-map.md)
- [Armazenamento nativo em arquivos](file-storage.md)
