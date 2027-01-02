# Pacotes opcionais de agentes e capacidades

Status: implementado no ciclo de desenvolvimento da v2.3.0, na issue #3612. A Capability API atual é a constante `supportedCapabilityApi` em `packages/shared/src/schemas/capability-package.schema.ts` (1.885 quando esta linha foi conferida). As seções de versões abaixo não estão em ordem numérica.

## Objetivo

A distribuição base do Marinara Engine não pode compilar nem incluir implementações opcionais de agentes e capacidades. Uma instalação nova começa sem nenhum pacote opcional. As atualizações preservam as capacidades que já existiam antes deste sistema de pacotes.

O catálogo oficial, o código dos pacotes, os artefatos reproduzíveis, os scripts de validação e o fluxo de contribuição ficam em [Pasta-Devs/Marinara-Agents](https://github.com/Pasta-Devs/Marinara-Agents). Os artefatos instalados ficam dentro da pasta de dados configurada do Marinara, para que uma atualização do aplicativo não sobrescreva nada.

## Modelo de pacote

Um pacote de agente pode entregar um ou mais agentes declarativos e, opcionalmente, capacidades executáveis confiáveis:

- pontos de entrada no servidor para rotas, hooks de ciclo de vida, provedores de prompt, tratadores de resultado e migrações de armazenamento;
- pontos de entrada no cliente para painéis, superfícies de chat, seções de configuração, escolhas de instalação e telas em tempo de execução;
- esquemas JSON compartilhados e contratos de comunicação estáveis;
- recursos, documentação e fragmentos de conhecimento da Professor Mari pertencentes ao pacote.

Cada pacote é feito para uma versão específica da API de capacidades do Marinara. Nenhum pacote pode importar caminhos internos do código do Engine.

Os pontos de entrada no cliente rodam sob a política de segurança de conteúdo (Content Security Policy) da página do Engine, que permite compilar e executar WebAssembly, mas recusa `eval()` e `new Function()`. Um pacote que usa WebAssembly declara a Capability API 1.861, porque Engines mais antigos o recusam.

Os elementos de capacidade do cliente recebem o idioma de interface escolhido no Engine pelos atributos `lang` e `dir` e pelo
objeto `capabilityProps.localization`. As interfaces do pacote mantêm os próprios arquivos de idioma e recorrem ao inglês
do pacote quando falta uma tradução; o Engine não traduz os prompts do pacote nem os valores de máquina definidos por ele. A troca de idioma reaproveita
o evento `marinara-capability-props` que já existe, então a interface instalada é redesenhada sem reiniciar o Engine.

### Seletor de conexão compartilhado

Os elementos de capacidade do cliente também recebem `capabilityProps.ui.pickConnection(options)`. Ele abre o
seletor pesquisável de modelos salvos do Engine, filtrado por `chat`, `image`, `video`, `audio`, `decision` ou
`all`. Os modelos continuam agrupados pela conta deles, e as opções indisponíveis explicam o próprio estado.

O resultado distingue uma seleção explícita (`{ status: "selected", value }`, em que `null` significa
a escolha herdada ou padrão de quem chamou) de um cancelamento (`{ status: "cancelled" }`). Abrir ou usar
o seletor não salva as configurações do pacote, não muda um chat e não muda os padrões globais. Essas ações
cabem ao pacote depois da seleção. Engines mais antigos podem não ter esse método opcional de interface: verifique se ele existe antes de usá-lo.

Veja a [API do seletor compartilhado e o exemplo de pacote](../../packages/shared/CONNECTION_PICKER.md) para os
tipos públicos em TypeScript, o significado dos filtros, o ciclo de vida e o uso do componente do Engine. Os pacotes não podem
importar componentes React internos do Engine nem criar outro seletor só para listar as conexões.

### Entrega e cache

Os arquivos de pacotes instalados são servidos com validadores fortes derivados dos hashes SHA-256 de cada arquivo no manifesto, os mesmos valores que o Engine usa para verificar os bytes outra vez a cada leitura. O pacote do cliente (`/api/capability-packages/<id>/client`) e todos os recursos do pacote são sempre revalidados (`no-cache` junto com um `ETag`), então um arquivo sem mudanças responde `304 Not Modified` em vez de ser baixado novamente, enquanto um arquivo republicado é detectado de imediato. Nada é servido como `immutable`: a política de instalação permite republicar a mesma versão com bytes diferentes, por isso nenhuma URL de pacote é endereçada pelo conteúdo.

A API de capacidades 1.1 acrescenta uma fachada genérica de tempo de execução ao contexto
de ativação do servidor. O pacote consegue ler o estado efetivo de depuração do agente e
escrever pelo logger Pino do Engine, inclusive forçando o modo de depuração, sem importar
os módulos internos de logger e de configuração de execução. A fachada expõe operações,
não os objetos internos do Engine.

A API de capacidades 1.2 acrescenta operações de chat e mensagem com escopo de transação,
escritas restritas de metadados do chat, leituras de existência de entradas de lorebook e o
armazenamento de compatibilidade de snapshots espaciais. O pacote consegue validar mudanças de
domínio dentro de uma transação do Engine e salvar os metadados de forma atômica junto com a
mensagem de origem, o swipe ou o snapshot espacial, sem receber uma conexão de banco de dados
nem um objeto de tabela. O Engine continua responsável pelo rollback e pela compatibilidade com o
armazenamento histórico; o pacote continua responsável pela validação e pelas regras de domínio.
Essa mesma API expõe registros normalizados de chat e de personagem, a seleção de
entradas de lorebook elegíveis, a leitura de respostas em formato JSON ou parecido e chamadas resolvidas ao modelo de linguagem.
As credenciais de conexão, as implementações de provedor, as conexões de banco de dados e os objetos de armazenamento continuam internos ao Engine.

### Namespace de cliente do host

O Engine é dono do estado do cliente e das bibliotecas dele, e os clientes dos pacotes de agentes os usam em vez de embutir cópias. Uma cópia embutida mantém seu próprio estado separado: os clientes de pacotes que embutiam o store de configurações da interface salvavam uma versão mais antiga dele por cima das configurações do Engine a cada carregamento (Pasta-Devs/Marinara-Agents#1478), e cada store de chat embutido continuava apontando para o chat que estava aberto quando a página carregou.

Antes de importar o primeiro cliente de pacote, o Engine define um global:

```ts
globalThis.__MARINARA_HOST__ = {
  version: 1,
  capabilityApi,
  stores,
  services,
  modules,
  queryClient,
  components,
  data,
  api,
};
```

A propriedade não é gravável nem configurável, e o namespace e os objetos `stores`, `services`, `modules`, `components` e `data` dele são congelados. O carregador de pacotes (`useCapabilityClientModules`) carrega `lib/marinara-host.ts` com `import()` e aguarda `ensureMarinaraHost()` antes de importar qualquer cliente de pacote, então o namespace está completo quando um módulo de pacote é avaliado. Um Engine sem clientes de pacote nunca o carrega. Se ele não puder ser carregado (um chunk desatualizado depois de uma atualização, por exemplo), cada pacote mostra o erro de carregamento que já existe, e o resto do Engine continua funcionando. O tipo TypeScript é `MarinaraHostV1`, em `packages/client/src/lib/marinara-host-contract.ts`, junto com as listas desta página. Os builds dos pacotes declaram tipos estruturais equivalentes em vez de importar o código-fonte do Engine.

| Membro | Valor |
| --- | --- |
| `version` | `1`. Só muda quando uma alteração no namespace quebra a compatibilidade. |
| `capabilityApi` | O `supportedCapabilityApi` do Engine, por exemplo `{ major: 1, minor: 341 }`. |
| `stores` | Os stores zustand ativos `ui`, `chat`, `agent`, `sidecar`, `dialog`, `gallery`, `encounter`, `gameState` e `backfill`. `chat` inclui a fatia de transições espaciais pendentes. |
| `services.tts` | O módulo `lib/tts-service.ts` (`ttsService`, `playWhenAvailable`, ...). |
| `services.audio` | A partir da Capability API 1.381, o módulo `lib/audio-service.ts`: players independentes de música/efeitos sonoros, o manifesto de recursos compartilhado e a seleção de música padrão; a partir da versão 1.857, também registra uma fonte de música fornecida por um pacote. Veja [Áudio de pacotes](#package-audio). |
| `services.dialogs` | O módulo `lib/app-dialogs.ts` (`showAlertDialog`, `showConfirmDialog`, `showPromptDialog`, `showChoiceDialog`). |
| `services.imageDownloads` | A partir da Capability API 1.385, as funções existentes da galeria `downloadUrlToDevice`, `shouldUseIosImageShare`, `prepareImageSave` e `savePreparedImageToDevice`. |
| `modules` | Módulos de bibliotecas, indexados pelo especificador simples (veja abaixo). |
| `queryClient` | O único `QueryClient` do React Query com que o Engine renderiza. |
| `components.Modal` | O `Modal` do Engine, com a ordem de sobreposição e o tratamento da tecla Escape e do botão de voltar. |
| `components.Switch`, `components.Checkbox` | A partir da Capability API 1.830, o botão liga/desliga e a caixa de seleção compartilhados do Engine, para que um pacote siga o visual do host. |
| `components.Spinner` | A partir da Capability API 1.830, o anel de carregamento compartilhado do Engine. Fica oculto para leitores de tela, a menos que você passe um `label`, que o transforma em uma região de status. |
| `components.Tabs` | A partir da Capability API 1.832, a barra de abas compartilhada do Engine. `variant="pill"` é a faixa segmentada para alternar entre visualizações; `variant="underline"` são abas de texto para seções dentro de um painel ou caixa de diálogo. As teclas de seta, Home e End alternam entre as abas. |
| `components.SearchInput` | A partir da Capability API 1.832, o campo de busca do Engine. Passe `value`, `onChange` e um `label` para leitores de tela. Tem um botão para limpar, e Escape limpa o texto primeiro. `resultCount` mostra "4 found", `busy` mostra um indicador de carregamento, `size="compact"` cabe em barras de ferramentas com muitos controles, e `slashShortcut` permite que "/" coloque o foco no campo. |
| `components.showConfirmDialog` | A partir da Capability API 1.830, a caixa de diálogo de confirmação do Engine, a mesma função de `services.dialogs.showConfirmDialog`. |
| `components.Select` | A partir da Capability API 1.831, o menu suspenso do Engine: passe `value` (uma string ou `null`), `options` (`{ value, label, description?, icon?, group?, disabledReason? }`), `onChange(next)` e um `label`; são opcionais `placeholder`, `disabled`, `id`, `title`, `aria-describedby`, `className`, `searchable` e `buttonRef`. Abre uma janela flutuante no computador e um painel no celular, com busca a partir de oito opções. Use no lugar de um `<select>` nativo. |
| `components.Popover` | A partir da Capability API 1.836, a camada ancorada do Engine: passe `open`, `onClose`, `anchorRef` e o conteúdo; opcionais: `side` (`top` / `bottom`), `align` (`start` / `center` / `end`), `gap`, `matchAnchorWidth`, `role`, `className` e `dismiss` (por exemplo, `{ outsideClick: false }`). Ela inverte o lado quando não há espaço, fica dentro da janela e fecha com Escape, um clique fora e voltar, começando pela camada mais alta, para que um popover dentro de uma janela feche antes da janela. |
| `components.CharacterSelect` | A partir da Capability API 1.848, o seletor compartilhado de personagens e personas do Engine (`kind`: `"character"` ou `"persona"`, `multiple`, `variant`, `value`, `onChange`, `exclude`, `allowNone`; `variant: "controlled"` não tem botão disparador e recebe `open`, `onOpenChange`, `anchorRef`). Abre um popover pesquisável no computador e um painel inferior no celular, com avatares e chips. |
| `components.LorebookPickerField`, `components.LorebookListField`, `components.LorebookPickerWindow` | A partir da Capability API 1.848, os seletores pesquisáveis compartilhados do Engine para um ou vários lorebooks (com suporte a `"Add all"` por pasta e a conjuntos de lorebooks salvos). |
| `components.PickerField`, `components.PickerListField`, `components.PickerListWindow` | A partir da Capability API 1.848, os seletores pesquisáveis genéricos por trás de `LorebookPickerField` / `LorebookListField` para qualquer lista de itens em pastas ou personalizada. |
| `components.FloatingWindow` | A partir da Capability API 1.848, a janela flutuante compartilhada do Engine (`id`, `title`, `closeLabel`, `getDefaultLayout`, `children`), com suporte a mover, redimensionar, fixar, bloquear, minimizar em bolha e destacar em janela separada. |
| `components.HelpTooltip` | A partir da Capability API 1.851, o ícone de ajuda `?` do Engine (`text`, opcionais: `label`, `ariaLabel`, `side`, `wide`, `icon`). Passar o cursor ou tocar mostra a ajuda; apenas um fica aberto por vez. |
| `components.ContextMenu` | A partir da Capability API 1.859, o menu compartilhado do Engine para o botão direito (`x`, `y`, `items`, `onClose`, opcionais: `align`, `side`, `autoFocus`, `destructiveTone`, `zIndex`, `catchOutside`, `targetDocument`). Ajusta a posição para ficar dentro da área visível, aceita separadores de seção `dividerBefore`, navegação pelo teclado e layout de painel inferior no celular. |
| `data.emojiCatalog` | O módulo `lib/emoji-catalog.generated.ts`. |
| `api` | O módulo `lib/api-client.ts` (`api`, `ApiError`, `getApiErrorMessage`, ...). Seu `api.post` também atualiza as mensagens de um chat depois que uma jogada ou uma desistência em um jogo por turno salva um resultado. |

Um pacote só lê um membro depois de verificá-lo, por exemplo `const host = globalThis.__MARINARA_HOST__; if (host?.version === 1 && typeof host.stores?.ui?.getState === "function")`. Para baixar imagens, use `shouldUseIosImageShare()` e siga a mesma política de plataforma da galeria. No iPhone, prepare a imagem com `prepareImageSave(url, filename)` antes do gesto de salvar e chame `savePreparedImageToDevice(prepared)` diretamente nesse gesto. O cancelamento do compartilhamento é silencioso, e uma falha não é substituída pela prévia de download do WebKit. As outras plataformas usam `downloadUrlToDevice`. Essas funções salvam no dispositivo do cliente, mesmo quando o servidor do Engine roda no Docker. Membros só são acrescentados ao namespace. Cada membro novo chega com uma nova versão minor da API de capacidades, e um pacote que precisa dele exige essa versão minor. Os pacotes feitos para o namespace exigem a versão da API de capacidades que o acrescentou, então um Engine mais antigo nunca os instala e mantém a versão que já tem instalada. Quando um membro falta mesmo assim, o pacote nunca recorre a uma cópia embutida de um serviço do Engine que guarda estado: os stores `ui` e `chat` viram cópias somente leitura que nunca gravam, e todos os outros membros informam que o recurso precisa de um Marinara Engine mais novo.

**Módulos do host.** `modules[specifier]` é um namespace de módulo completo, inclusive `default` quando a biblioteca tem um. `MARINARA_HOST_MODULE_IMPORTS`, no contrato do cliente, mapeia cada slot público para a dependência que ele importa. A maioria mantém o mesmo nome. O slot estável `framer-motion` é mapeado para `framer-motion-v13` (um alias npm fixado exatamente no Motion 13.5.1), enquanto o slot opcional `motion/react` é mapeado para a dependência principal `framer-motion` 14 do Engine. As ferramentas de pacotes usam esse mapeamento tanto para o inventário de exports quanto para os caminhos do TypeScript; nomes de slots públicos não precisam ser dependências físicas. Os especificadores são `react`, `react/jsx-runtime`, `react-dom`, `react-dom/client`, `@tanstack/react-query`, `zustand`, `zustand/middleware`, `sonner`, `zod`, `i18next`, `react-i18next`, `framer-motion`, `motion/react`, `tailwind-merge` e `clsx`. O build de um pacote resolve esses especificadores para shims que leem o namespace, então o pacote renderiza com o único React do Engine e compartilha o cache do React Query e os toasts dele.

- Os pacotes nunca renderizam um `<Toaster>` nem criam um `QueryClient`. Um `toast` do `sonner` aparece na posição de toasts escolhida pelo usuário. Os padrões de consulta do Engine (`staleTime` de 30 segundos, uma nova tentativa, nenhuma nova busca ao focar a janela) valem, a menos que uma consulta defina as próprias opções, e uma chave de consulta nova que pertença a um pacote começa com o id do pacote.
- Um pacote mantém a própria instância do i18next, criada com `i18next.createInstance()`, dentro de `<I18nextProvider>`. Ele nunca usa `initReactI18next`, `setI18n` nem `setDefaults`, que substituiriam a instância do Engine. Os componentes do host traduzem os próprios rótulos com a instância do Engine dentro desse provedor; o que o pacote passa como filho mantém a instância do pacote.
- `lucide-react`, `chess.js`, `scheduler` e `@marinara-engine/shared` não são módulos do host; os pacotes embutem o que usam deles.
- Os pacotes são compilados para estas versões major: `react` 19, `react-dom` 19, `@tanstack/react-query` 5, `zustand` 5, `sonner` 2, `zod` 3, `i18next` 26, `react-i18next` 17, `framer-motion` 13, `motion` 14 (o slot `motion/react`), `tailwind-merge` 3 e `clsx` 2. Substituir a versão major por trás de um slot público existente exige uma versão **major** da API de capacidades. Adicionar um slot distinto é uma mudança aditiva: a API de capacidades 1.377 adiciona `motion/react` sem alterar `framer-motion`. `scripts/regressions/marinara-host-namespace.regression.ts` fixa a dependência mapeada e a versão major de cada slot.
- O Engine valida os próprios dados com o Zod 4 nativo. Os pacotes existentes mantêm o Zod 3 pela dependência explícita
  de compatibilidade `zod-v3`, tanto no slot `zod` do cliente quanto nas importações do servidor do pacote. Isso preserva
  os registros, os valores padrão e as exportações de módulos existentes. O alias inclui a correção de segurança revisada
  para coleções limitadas de `patches/zod@3.25.76.patch`; não é o Zod 3 sem modificações. Esses validadores de pacotes legados
  mantêm o comportamento do Zod 3, exceto por essa correção de segurança documentada. A atualização do núcleo não aplica a eles
  as outras mudanças de validação do Zod 4.
- Os pacotes já instalados mantêm o namespace completo do Motion 13 e não precisam ser recompilados. Um pacote que escolhe o Motion 14 importa `motion/react` pelo shim do host e declara a API de capacidades 1.377 ou mais recente. Hosts antigos rejeitam essa declaração em vez de substituir silenciosamente pelo Motion 13. Mantenha uma só versão em cada árvore de animação: `AnimatePresence`, `MotionConfig`, `LayoutGroup`, os valores do Motion e seus consumidores devem vir do mesmo slot. As versões têm contextos distintos; não há uma ponte entre os contextos. As visualizações de pacotes montam suas próprias raízes React, enquanto o `Modal` do host usa animações CSS. Não espere compartilhar layout ou presença entre versões.

**Campos de store que os pacotes leem.** Os pacotes publicados leem hoje estes campos. O Engine mantém cada um deles, e remover ou renomear um exige uma versão major da API de capacidades (`MARINARA_HOST_STORE_FIELDS` os fixa com `Pick<>`):

| Store | Campos |
| --- | --- |
| `ui` | `achievementsEnabled`, `debugMode`, `includeReasoningInExports`, `enableStreaming`, `userStatus`, `enterToSendConvo`, `conversationCallVoiceVolume`, `conversationCallVoiceMuted`, `setConversationCallVoiceVolume`, `setConversationCallVoiceMuted`, `conversationTimeZone`, `noodleNavigation`, `setNoodleNavigation`, `noodleSelectedPersonaId`, `setNoodleSelectedPersonaId`, `reviewImagePromptsBeforeSend`, `musicPlayerEnabled`, `musicPlayerSource`, `sidebarOpen`, `setSidebarOpen`, `chatBackground`, `setChatBackground`, `characterDetailId`, `lorebookDetailId`, `presetDetailId`, `connectionDetailId`, `agentDetailId`, `toolDetailId`, `personaDetailId`, `regexDetailId`, `characterLibraryOpen`, `botBrowserOpen`, `gameAssetsBrowserOpen`, `modal`, `rightPanelOpen`, `closeModal`, `closeRightPanel`, `closeBotBrowser`, `closeAllDetails` |
| `chat` | `activeChatId`, `activeChat`, `isStreaming`, `streamingChatId`, `abortControllers`, `reset`, `pendingSpatialTransitions`, `setPendingSpatialTransition`, `clearPendingSpatialTransition`, `setPendingSpatialTransitionStatus` |
| `agent` | `setYoutubePlay`, `setPackageActivity`, `reset` |
| `sidecar` | `modelDownloaded`, `modelDisplayName`, `fetchStatus` |
| `dialog` | `dialog`, `openDialog`, `closeDialog` |
| `gallery` | `pinImage`, `pinVideo` |
| `encounter` | `reset` |
| `gameState` | `current`, `setGameState`, `reset` |
| `backfill` | `resetBackfill` |

**Armazenamento do navegador que pertence ao Engine.** Os pacotes podem ler estas chaves, mas nunca gravá-las nem removê-las: `marinara-engine-ui`, `marinara-engine-ui:host`, `marinara-active-chat-id`, `marinara-input-drafts` (no local storage e no session storage), `marinara-pending-spatial-transitions`, `marinara-pinned-gallery-images` e `marinara_sidecar_prompted`. Eles nunca abrem o banco de dados IndexedDB `marinara-tts-audio-cache`. Para mudar uma configuração, o pacote chama a ação do store, por exemplo `host.stores.ui.getState().setConversationCallVoiceMuted(true)`, e o Engine a salva.

**Diálogos do aplicativo.** O Engine renderiza os diálogos de alerta, de confirmação, de entrada de texto e de escolha na camada mais alta dele, que é a da barra de comandos. Por isso, um diálogo que um pacote abre aparece acima da sobreposição do próprio pacote e recebe o foco.

**Builds de pacotes anteriores ao namespace.** Eles embutem a própria cópia do store da interface na versão 74 e gravam por cima de `marinara-engine-ui` só as configurações que essa cópia conhece. O Engine também salva cada gravação em uma cópia `marinara-engine-ui:host` exclusiva do host e, ao carregar, ignora um blob salvo mais antigo que a versão dele enquanto essa cópia estiver na versão atual. O Engine continua definindo `globalThis.React` e `globalThis.ReactDOM` para os bundles instalados que usam o runtime clássico do JSX.

### Capability API 1.7: ramificações de chat

A Capability API 1.7 acrescenta metadados normalizados de ramificação ao `CapabilityChatRecord`:

```ts
branch: {
  title: string | null;
  parentChatId: string | null;
  parentMessageId: string | null;
  childMessageId: string | null;
} | null;
```

`title` é o nome persistido da ramificação sem espaços nas pontas. Chats raiz retornam `null`. Ramificações conhecidas criadas pelo Engine expõem o chat pai imediato, a mensagem de origem da bifurcação e a mensagem filha copiada. Ramificações vazias usam âncoras de mensagem null. Ramificações antigas, metadados inválidos e chats irmãos de grupo importados sem uma relação conhecida retornam campos de linhagem null; o Engine não deduz relações históricas. A exportação e a importação genéricas omitem os IDs do pai e das mensagens porque eles mudam entre instalações. Excluir o pai não altera a linhagem da ramificação filha.

### Capability API 1.8: experiências de Game

A Capability API 1.8 acrescenta experiências de Game fornecidas por pacotes, contexto de prompt por turno de Game e gravação de recursos.

Um pacote pode fornecer um Game mode inteiro em vez de complementar o modo integrado. Ele declara o slot `game-surface` e é escolhido durante a criação do jogo, no bloco Experiences do assistente de configuração. A escolha fica registrada no jogo por toda a duração dele, então uma experiência nunca é ligada ou desligada no meio de uma partida. A superfície desenha o próprio HUD, os menus e o combate sobre a narração compartilhada, além de declarar quais sistemas integrados substitui. Tudo que não for declarado continua integrado, portanto a experiência só desativa o que realmente implementa. O campo opcional `contributions.gameSurface.surfaceClass` informa uma classe que o Engine aplica à área do jogo enquanto a superfície está montada, permitindo que a folha de estilos do pacote altere a interface compartilhada renderizada fora do próprio elemento.

Pacotes com a permissão `prompt-context` acrescentam texto ao prompt do sistema de cada turno de Game gerado. Assim, um pacote que controla um estado ativo mantém o modelo coerente com o que o jogador vê. Uma contribuição também pode declarar quais sistemas integrados substitui, e o Engine deixa de instruir o modelo a controlá-los. As contribuições são coletadas a cada turno e nunca são obrigatórias: uma contribuição vazia é ignorada; se ela gerar erro ou não terminar no prazo, o fato é registrado e ela é ignorada sem afetar a geração.

A fachada de recursos oferece métodos de gravação e de leitura, então o fluxo de configuração do pacote pode localizar ou criar a Persona do jogador e o lorebook dela. Armazenamento, validação e identidade ficam com o Engine; o conteúdo do domínio fica com os pacotes.

### Capability API 1.10: recursos do pacote

A Capability API 1.10 acrescenta a entrega geral de recursos estáticos pertencentes ao pacote. Um manifesto pode declarar `contributions.assets.paths`, uma lista permitida de até 256 imagens (`png`/`webp`/`gif`/`jpg`/`jpeg`), arquivos JSON e, desde a 1.345, arquivos de áudio (`ogg`/`mp3`/`wav`) enviados dentro do pacote. O Engine os serve em `/api/capability-packages/<id>/assets/<path>` pela mesma cadeia de verificação dos ícones de aba: contenção do caminho, presença do hash em `files[]`, lista permitida de tipos de conteúdo passivos e nova verificação de integridade a cada leitura. O esquema rejeita tipos de documento ativos (SVG, HTML e scripts); todo caminho declarado precisa ter o hash fixado em `files[]`; e o `manifest.json` interno do pacote nunca pode ser servido, mesmo se for declarado. Declarar `contributions.assets` exige um manifesto `schemaVersion` 2 com `capabilityApi` 1.10 ou mais recente; um manifesto v1 não pode declará-lo. Os recursos sempre são revalidados: assim como o pacote do cliente, carregam um `ETag` forte baseado no hash do manifesto e respondem a uma revalidação sem mudanças com `304 Not Modified` e sem corpo. Um conjunto de tiles só é baixado outra vez quando os bytes realmente mudam. As respostas nunca são `immutable` de propósito, pois a política de instalação permite republicar a mesma versão com bytes diferentes e uma URL com versão não é endereçada pelo conteúdo. Isso permite que uma experiência `game-surface` envie arte de verdade em vez de incorporá-la ao pacote do cliente.

Um manifesto que viole essas regras é recusado durante a instalação com uma destas mensagens: "A declared package asset must be listed in the package file manifest", "contributions.assets requires schemaVersion 2 and capabilityApi 1.10 or newer", o erro de extensão do esquema para um caminho de outro tipo de arquivo, ou, no caso de arquivos cujos nomes só diferem entre maiúsculas e minúsculas e seriam mesclados em sistemas de arquivos que não fazem essa distinção, "Package contains duplicate file" / "Package manifest declares files that collide on case-insensitive filesystems".

Cada elemento de capacidade recebe a própria identidade para isso: `capabilityProps.packageId` e `capabilityProps.packageVersion` chegam junto com `localization`. O pacote monta as URLs de recursos como `/api/capability-packages/<packageId>/assets/<path>`, opcionalmente com `?v=<packageVersion>` para que uma nova versão invalide qualquer cache intermediário, sem baixar novamente a lista de pacotes instalados nem examinar a própria URL de importação.

### Capability API 1.11: interface de combate para experiências

A Capability API 1.11 acrescenta controles de combate às propriedades de capacidade `game-surface`. `combatActive` passa a ser true assim que a interface de combate integrada é montada, ao contrário de `chatMeta.gameActiveState`, o estado narrativo da cena do GM, que demora a refletir a mudança e pode indicar "combat" sem existir um encontro. `combatStyle` leva o estilo efetivo (`classic`, `tactical` ou, desde a 1.878, `narrated`). Uma partida `narrated` não tem interface de combate, então `combatActive` continua false nela e o estado da cena do GM diz se há uma luta em andamento; `requestCombat()` inicia uma sem encontro. `requestCombat()` pede ao Engine que gere um encontro pelo mesmo processo do botão manual Start combat, mas sem a confirmação, pois a interface da experiência já expressou a intenção. O processo de geração do Engine continua decidindo qual será o encontro. Não existe, de propósito, uma forma de o pacote fornecer combatentes ou o estado do combate diretamente: o combate continua sob responsabilidade do Engine.

`requestCombat()` tem identidade estável, não mostra mensagens no caminho do pacote e retorna um código que a experiência usa para renderizar o próprio retorno: `"started"` ou uma recusa, `"combat-active"`, `"pending"` (já existe uma geração em andamento), `"no-turn"` (o GM ainda não escreveu um turno) ou `"unavailable"` (sessão encerrada ou replay). `combatPending` e `combatError` refletem o andamento e a falha da geração para que o pacote não fique esperando `combatActive` depois de uma falha. Como as adições das versões 1.7 e 1.8, mas ao contrário de `contributions.assets` da 1.10, que declarações anteriores não podem usar, essas propriedades são entregues a todo pacote `game-surface`, independentemente da `capabilityApi` declarada. O número 1.11 apenas registra quando foram acrescentadas; um pacote que depende delas declara 1.11, e Engines mais antigos o recusam corretamente.

### Capability API 1.12: eventos espaciais para a experiência proprietária

A Capability API 1.12 também endereça os eventos de capacidade espacial ao pacote da experiência proprietária do jogo. `spatial_transition_committed`, `spatial_transition_rejected` e o aviso sem tipo `spatial_context_refresh`, antes enviados apenas a `hierarchical-maps` no evento de janela `marinara-capability-server-event`, passam a ser enviados também com `packageId` igual ao `gameExperienceId` do chat. As cargas variam: um evento confirmado leva `{ chatId, commandId, currentLocationId, definitionRevision, travel? }`; um evento recusado leva `{ chatId, commandId, code?, message? }`, sem campos de localização porque o movimento não aconteceu; o aviso de atualização leva `data: null`. Uma experiência que enviou uma ordem de viagem pelo argumento `pendingSpatialTransition` de `sendMessage` pode confirmar ou limpar a viagem assim que o host conhece o resultado, em vez de deduzi-lo de leituras posteriores. A versão 1.12 também fecha uma lacuna que afetava o World Maps: transições recusadas por um dos dois caminhos HTTP silenciosos, a confirmação antes do streaming do turno proprietário dentro de uma geração ou a confirmação REST independente, antes não geravam evento. Agora os dois sintetizam `spatial_transition_rejected`, somente quando existe evidência definitiva: um código de erro `spatial_*` diferente de `already_applied`. Falhas inconclusivas, como um erro de rede que pode ter perdido uma confirmação bem-sucedida, enviam o aviso sem tipo `spatial_context_refresh`, para que os ouvintes se conciliem com o estado do servidor em vez de um resultado presumido. Um evento confirmado com `travel.mode` igual a `"step_by_step"` e `complete: false` significa que a viagem continua; mantenha o estado pendente até o evento final. Assim como na 1.11, os eventos são entregues independentemente da `capabilityApi` declarada. Declare 1.12 apenas se o pacote precisar dela.

### Capability API 1.13: recolhimento temporário da narração

A Capability API 1.13 acrescenta `requestsCollapsedNarration` à declaração de interface que um pacote `game-surface` envia a `setExperienceChrome`. Enquanto o sinalizador for true, a caixa de narração do Game mode se recolhe até a alça estreita, permitindo que uma experiência libere a tela para uma cena cinematográfica ou um momento em tela cheia.

O sinalizador é uma SOLICITAÇÃO, não uma preferência salva. A configuração de recolhimento do jogador nunca é gravada, e o sinalizador só é respeitado enquanto a experiência é a superfície ativa. Remova o sinalizador ou deixe de ser a superfície ativa, e a caixa volta à escolha do jogador. Essa é a garantia de que ela sempre reabre depois; um pacote não pode tornar o recolhimento persistente.

As regras de segurança do Engine têm prioridade. A caixa é aberta à força sempre que o campo de texto do jogador está visível, inclusive no início da cena antes de existir qualquer segmento, porque esse campo é a única forma de jogar um turno; um pacote capaz de escondê-lo poderia prender o jogador para sempre. Já sobre os controles de avanço do segmento a caixa pode ficar recolhida: a alça continua na tela e mostra o indicador de atenção enquanto ainda há narração para ler e quando há uma nova tentativa pendente de análise da cena, geração ou geração de combate. Se o jogador abrir a caixa manualmente durante uma solicitação, ela fica aberta até a solicitação terminar. Assim como na 1.11 e na 1.12, o campo é respeitado independentemente da `capabilityApi` declarada. O número 1.13 apenas registra quando o campo foi acrescentado, então um pacote que depende dele declara 1.13.

### Capability API 1.14: superfícies de acompanhamento e ciclo de vida dos agentes

Capability API 1.14 adiciona dois valores de `contributions.slots` para pacotes de agentes Roleplay ativos e habilitados com ponto de entrada do cliente:

- `roleplay-tracker` monta a visualização `toolbar` do pacote no HUD Roleplay. As propriedades incluem `chatId`, `chatMode`, `mobileCompact`, `toolbarButtonClass` do host, `onRerunTracker`, `trackerRetryBusy`, `lockMode` e `onToggleLockMode`. Os callbacks são opcionais: confira se existem antes de usá-los.
- `chat-activity` (Capability API 1.820) monta a visualização `activity` do pacote no painel de atividade dos agentes do chat. Veja [Capability API 1.820](#capability-api-1820-showing-a-package-in-agent-activity).
- `tracker-panel` monta a visualização `tracker` dentro do Tracker panel existente, com `chatId`, `chatMode` e `detached`. Reutilize essa superfície em vez de abrir outro painel. Ambos também recebem as propriedades normais de identidade e localização de capacidades.

Contribuições de contexto continuam registradas por `api.registerPromptContext` e exigem `prompt-context`. A solicitação agora expõe `targetCharacterIds`, `personaId` e `placedAgentTypes`, opcional por compatibilidade. `placedAgentTypes` informa ao contribuidor quais seções de dados de agentes o preset já posicionou, para que ele evite duplicar o próprio contexto. O host mantém a identidade do pacote de cada contribuição em `packageBlocks` para posicionar seu texto na seção de agente correspondente. Texto específico para um público deve respeitar os IDs de personagens destinatários recebidos. A partir da Capability API 1.849, `api.registerPromptContext(contributor, { timeoutMs })` pode pedir um prazo maior que o padrão de 2 s, até 5 s (veja [Capability API 1.849](#capability-api-1849-lorebook-management-for-packages)). A partir da 1.849, a solicitação também traz `regenerateMessageId` em uma regeneração ou swipe: a mensagem que está sendo substituída. A própria varredura de lorebooks do Engine deixa essa mensagem e tudo depois dela de fora, então um contribuidor que leia o chat deve fazer o mesmo. Ela também traz `currentLocation` (`locationId`, trilha de navegação `path`, `lorebookEntryIds` vinculados) quando o World Maps está adicionado ao chat e o mapa dele pertence ao modo do chat. Um pacote que reivindica lorebooks deve injetar essas entradas vinculadas por conta própria: uma reivindicação também as pula na varredura do Engine. A prévia ao vivo do Peek prompt e a execução simulada também chamam os contribuidores, com `preview: true`: retorne o mesmo texto, mas não registre nada.

Um ponto de entrada do servidor também pode registrar seu serviço de ciclo de vida de pós-processamento por `api.registerService("agent-runtime:<package-id>", service)`. Exige `agent-runtime`; registrar outro ID de pacote é recusado. Os hooks opcionais são:

```ts
const cleanup = api.registerService(`agent-runtime:${packageId}`, {
  prepareContext({ agent, context }) {
    // Return small, JSON-serializable context for this agent, or nothing.
    return { chatId: context.chatId };
  },
  finalizeResult({ agent, context, preparedContext, result }) {
    // Validate or enrich the result before the host publishes/applies it.
    return result;
  },
});
// Return cleanup from activate(), or include it in the activation cleanup.
```

`prepareContext` roda antes do pós-processamento; seu resultado não nulo pertence ao agente e entra no prompt como contexto de execução serializado. `finalizeResult` recebe esse valor e o resultado gerado, e retorna um `AgentResult`. A geração e as novas tentativas manuais esperam a finalização antes de publicar. Cada hook assíncrono tem dois segundos: uma preparação com falha é registrada e ignorada; uma finalização com falha transforma o resultado em falha, sem aplicar saída não validada. São hooks curtos do host, não um lugar para outra chamada lenta ao modelo.

Essas adições não têm controle de versão 1.14 por campo. Um pacote pode detectar propriedades opcionais e funcionar com menos recursos em motores antigos; se precisar dessas superfícies, posicionamento ou ciclo de vida, deve declarar `capabilityApi: { major: 1, minor: 14 }` no manifesto v2 para que um motor anterior recuse a instalação corretamente.

### Capability API 1.15: configuração atual de embeddings

`api.runtime.resolveEmbeddings()` retorna um novo `Promise<CapabilityEmbeddingHost>` com a configuração atual da conexão do agente do pacote. Chame-o ao iniciar cada operação de embeddings em vez de guardar `api.runtime.embeddings`, que é o instantâneo da ativação e não acompanha mudanças posteriores sem reativação.

```ts
const embeddings = await api.runtime.resolveEmbeddings();
const vectors = await embeddings.embed(texts, signal);
// Store/compare embeddings.spaceId with persisted vectors; do not mix embedding spaces.
```

O host retornado tem `spaceId`, `label` e `embed(texts, signal?, inputType?)` (veja a Capability API 1.68 para o tipo de entrada). Usa a fonte de embeddings configurada e recorre ao gerador local MiniLM integrado se nenhuma estiver disponível ou se a resolução da configuração falhar. `embed` pode retornar `null`; lotes vazios, mais de 128 textos ou mais de 200.000 caracteres somados são recusados. Um novo host não recalcula vetores existentes: o pacote deve tratar mudanças de `spaceId` antes de comparar vetores novos e salvos.

O método está disponível nos motores atuais independentemente da versão API declarada. Declare API 1.15 se precisar acompanhar mudanças de conexão. Para aceitar motores antigos, você pode verificar `typeof api.runtime.resolveEmbeddings === "function"` e recorrer a `api.runtime.embeddings`, aceitando sua limitação ao estado da ativação.

### Capability API 1.16: verbos do Game Master declarados por pacotes

Capability API 1.16 permite que um pacote Experience declare uma lista curta e fechada de ações nomeadas do Game Master, chamadas verbos. O motor as apresenta no lembrete de formato do GM, extrai da narração concluída e executa em nome do pacote. Nenhum código de servidor do pacote roda para isso: uma Experience `game-surface` só com pontos de entrada `agents` e `client` pode fazer o GM mudar seu mundo pela prosa.

O recurso está totalmente implementado: esquema, nomes reservados e propriedade de chaves, leitor da tabela, renderização do prompt e executor. Um pacote que fornece a tabela e possui `chat-write` tem seus verbos no lembrete de cada turno Game do chat vinculado e eles são executados quando o GM os usa. Um chat sem pacote vinculado, ou com um pacote sem tabela, resolve zero verbos e mantém um turno idêntico byte a byte a um turno de antes de esse recurso existir.

Declare a tabela como `gm-verbs.json`, incluída em `contributions.assets.paths` e fixada por hash em `files[]`, como qualquer recurso. Ela é descoberta por esse nome reservado, uma convenção nova: todos os demais arquivos são lidos por caminhos declarados (`entrypoints`, ícones, recursos), e o Engine não encontra arquivos pelo conteúdo. Um arquivo em `files[]` mas ausente de `contributions.assets.paths` não gera diagnóstico na instalação nem na construção do catálogo: o pacote simplesmente fica sem verbos. O recurso declarado é servido sem proteção em `/api/capability-packages/<id>/assets/gm-verbs.json`, pois essa rota não verifica acesso privilegiado; a tabela nunca deve conter informações sensíveis. Como nas versões 1.11–1.13, não é necessária uma declaração de versão: motores antigos veem um recurso JSON comum e o ignoram. Um pacote pode incluir uma tabela e ainda ser instalado em Engines antigos. Declare `capabilityApi` 1.16 somente se o pacote precisar dos verbos para funcionar, pois todo Engine anterior à 1.16 então recusa a instalação.

O documento é `{ "schemaVersion": 1, "verbs": [ … ] }`, com 1–16 verbos. Cada verbo é estrito: o Engine recusa um verbo com uma chave desconhecida em vez de ignorar a chave. Campos desconhecidos ao lado de `schemaVersion` e `verbs` recebem deliberadamente outro tratamento: o motor os remove para aproveitar os verbos que entende de uma tabela mais nova, enquanto o esquema compartilhado de autoria é estrito e os recusa. Validar a tabela pelo esquema é, portanto, mais rigoroso que a validação do Engine em execução, o que ajuda durante a escrita da tabela:

```json
{
  "schemaVersion": 1,
  "verbs": [
    {
      "name": "weather",
      "description": "Set the sky when the weather visibly changes.",
      "effect": "state",
      "metadataKey": "pixelforgeWeather",
      "args": [
        { "name": "word", "type": "string", "enum": ["fair", "overcast", "rain", "storm", "snow"] },
        { "name": "intensity", "type": "string", "enum": ["light", "heavy"], "optional": true }
      ]
    }
  ]
}
```

Um nome de verbo segue `[a-z][a-z0-9_]*`, tem no máximo 32 caracteres e não pode coincidir com as tags entre colchetes do GM próprias do motor. A verificação ignora maiúsculas: o lembrete escreve `[Note:` e `[Book:`, mas a expressão de análise não distingue o caso; `note` tomaria o lugar da tag do diário. O conjunto reservado vem de todas as tags que os lembretes do GM e do grupo podem produzir em suas ramificações e dos cinco analisadores de narração: analisador de tags e formatador do cliente, editor de segmentos do servidor, analisador de cenas do sidecar e reescritor de diálogo da rota de geração. Os analisadores reconhecem mais tags do que qualquer lembrete produz, incluindo `main`, `side`, `extra`, `action`, `thought`, `whisper` e o par `qte_bonus` / `qte_result`, reconhecido só pelo formatador. Um verbo `whisper` removeria `[whisper:Tam]` de uma fala antes de salvar, e a linha deixaria permanentemente de ser diálogo. O teste de regressão também verifica o código que extrai os nomes: cada analisador com nomes exclusivos, como `party-chat` / `party-turn` ou o par QTE, precisa continuar fornecendo esses nomes. Se uma fonte deixar de ser varrida, a compilação falha em vez de reduzir o conjunto silenciosamente. Os outros três também são percorridos para detectar novas tags. Isso não garante completude: uma tag em arquivo não examinado ou escrita em formato que o extrator não entenda pode escapar; amplie o conjunto quando surgir outro analisador. Palavras comuns como `action`, `state`, `status` e `note` também são reservadas; a recusa geralmente vem dessa regra, não de erro de digitação. `description` ocupa uma linha de 1–200 caracteres sem colchetes nem quebras, pois é copiado sem alterações para a linha do verbo no bloco `COMMANDS:` do lembrete. Além de CR e LF, são proibidos `U+0085`, `U+2028`, `U+2029`, controles C0 e DEL, inclusive tabulações, que alteram o layout do bloco sem encerrar uma linha. Depois, porém, as macros do lembrete inteiro são expandidas: `{{…}}` dentro da descrição é avaliado, inclusive `{{setvar::…}}`, que escreve variáveis do chat. Isso não concede mais acesso que `chat-write`, mas evite essas chaves se não forem intencionais. Um verbo aceita até seis argumentos `{ name, type, enum?, maxLength?, optional? }`, nomeados com `[a-z][a-zA-Z0-9_]*` em até 32 caracteres. Diferentemente do verbo, maiúsculas são permitidas porque são chaves JSON, não tags. Só strings aceitam `enum`, com 1–16 valores distintos; duplicatas são recusadas. Uma string sem enum deve declarar `maxLength` de 1–500: o analisador do executor não tem limite próprio de comprimento, e um argumento de texto livre sem limite poderia passar um fragmento inteiro de narração ao pacote. Declarar `enum` e `maxLength` juntos é recusado, pois o enum já limita o valor. As cargas são JSON plano de uma linha; um `}` aninhado encerra a correspondência antes da hora. Só uma instância de cada nome é analisada por mensagem, então um verbo repetido é aplicado uma vez.

Não é preciso explicar os argumentos na descrição. A tabela analisada produz uma carga esquemática, a descrição e um exemplo copiável:

```
- [weather:{"word":"fair|overcast|rain|storm|snow","intensity"?:"light|heavy"}] — Set the sky when the weather visibly changes. Example: [weather:{"word":"fair"}]
```

A carga esquemática informa ao GM os valores permitidos: argumentos na ordem, opcionais marcados com `"name"?:` fora da string JSON, alternativas completas dos enums, limite das strings livres e números ou booleanos sem aspas. O validador recusa `"3"` como número em vez de converter. O exemplo só mostra um valor de enum; com apenas `{"word":"fair"}`, o GM pode escrever "sunny", recusado sem aviso visível. A tag é removida quando o nome corresponde, não quando a validação passa: a narração parece normal, mas o mundo não muda. Derivar esquema e exemplo da mesma tabela evita divergências; os valores não ficam mais numa descrição que poderia prometer algo inválido. Use os 200 caracteres para explicar quando agir, não para repetir argumentos.

Cada verbo que o Engine não consegue usar é descartado separadamente. Um `effect` mais novo, formato impossível de representar, nome reservado ou chave alheia é ignorado com uma linha de registro; os demais continuam, como em `parseCapabilityCatalogWithCompat`. Se um verbo não aparece, leia o registro. Um documento inutilizável, com `schemaVersion` desconhecido, array `verbs` vazio ou raiz que não é objeto, produz tabela vazia e uma linha de registro. A tabela também é recusada antes da leitura se seu `files[].bytes` declarado exceder 64 KB; `files[]` aceita até 100 MB e nada mais limita um recurso antes de ler. Nenhuma dessas falhas altera o turno.

Um verbo com `metadataKey` é um **verbo de estado**: grava todos os argumentos sob essa chave nos metadados do chat; o pacote vê a mudança pelas propriedades usuais. Sem `metadataKey`, é um **verbo de evento**, entregue imediatamente ao pacote como evento de cliente de capacidade, sem gravação, fila, repetição nem confirmação. Um evento recusa `metadataKey` para não ocupar uma chave que não escreve; o estado a exige.

Verbos de estado e de evento se comportam de formas diferentes; entenda essas diferenças antes de escolher um. O estado é salvo e nunca reverte: trocar a variante, editar ou excluir o turno mantém o valor. A última variante gerada vence, não a última exibida; a narração e o mundo podem divergir durante uma sessão, e nada corrige a diferença. Um evento não é armazenado: consiste em um quadro com um despacho síncrono. É perdido silenciosamente se o turno for abortado, a aba fechar ou recarregar durante a transmissão, chegar antes da primeira montagem do pacote, o jogador mudar de chat ou o pacote ainda estiver carregando. Nada o reenvia. Em troca, seu efeito pode reverter com a história se o pacote o guardar onde voltar no tempo reconstrói o estado; os metadados do chat não retrocedem. Um evento também pode ser aplicado ao estado ativo e depois se perder sem deixar vestígios, se ocorrer uma recarga forçada antes do próximo salvamento do pacote.

Os dois tipos de verbo recusam mudanças relativas por definição. O estado sobrescreve valores absolutos e não pode expressar "adicionar cinco moedas". Um evento relativo também é proibido: regenerar cria um índice de variante novo sem carregar as marcas da anterior, então acumularia uma vez por variante gerada. Deduplicar por `chatId:messageId:swipeIndex` evita reenvios, que esse canal não faz, mas não regenerações, que faz. Valores absolutos, não um registro de transações, tornam seguro aplicar um verbo duas vezes. Se precisar de uma mudança relativa, reformule-a para definir um valor absoluto por mensagem.

Se um turno contém os dois tipos, o evento síncrono chega antes de terminar a busca assíncrona do estado atualizado. Seu manipulador não deve ler o efeito de um verbo de estado do mesmo turno esperando o valor novo.

A recusa do pacote tem um significado diferente para cada tipo de verbo, de propósito. O motor só valida o formato: nomes e tipos de argumentos, participação nos enums e limites de strings. A semântica pertence ao pacote: não se pode enumerar NPCs ao declarar um mundo compilado por chat. A recusa do pacote a um verbo de estado é apenas orientativa, pois os metadados já foram gravados ao recebê-lo. Para um evento, a recusa é efetiva: o motor não gravou nada e o pacote pode realmente rejeitar um nome desconhecido.

`metadataKey` deve pertencer ao pacote sob três regras: começa com seu ID normalizado em camelCase (`hierarchical-maps` → `hierarchicalMaps`), continua com um sufixo não vazio que começa em maiúscula, e nem o ID normalizado nem a chave podem ser um namespace do motor ou estendê-lo numa fronteira de maiúscula. Isso impede roubar o prefixo de outro pacote. A lista do motor deriva de todas as chaves superiores de `ChatMetadata`, de suas constantes e das chaves presentes só na assinatura de índice, como `encounterActive`, `internalAssistant` e `imageGenConnectionId`, invisíveis para as duas primeiras fontes. Esse terceiro grupo exige sete fontes: os objetos passados a `patchMetadata`/`updateMetadata`; os retornados por callbacks de atualização, quase tão frequentes; a mutação `useUpdateChatMetadata()` e a propriedade `onMetadataChange` do cliente, que nunca passam por `patchMetadata`; chamadas diretas `PATCH /chats/:id/metadata`, usadas sem esse hook para chaves de combate, cena e narração; leituras `chatMetadata.key` e `chat.metadata.key`; leituras do resultado de `parseChatMetadata(…)`, a forma mais comum e a única que vê `scenario`; e a lista manual de chaves por chat dos perfis de configurações, que cobre chaves lidas e escritas apenas por meio de outras funções.

Um teste de regressão verifica tudo isso, inclusive o código que extrai as chaves. Há dois limites deliberados. Uma escrita que recebe variável ou resultado de função, como `patchMetadata(id, hydratedMeta)` ou a mesma forma na rota de metadados, contém chaves invisíveis a uma varredura estática: existem vinte chamadas assim e a regressão fixa esse número; a vigésima primeira exige leitura manual. Uma leitura dentro de um auxiliar a partir de um parâmetro também fica fora do alcance: é o caso de `spatialContext`, escrito pelo cliente de `hierarchical-maps` distribuído no repositório Agents e lido aqui por um auxiliar e análise local ao arquivo. A lista manual cobre esse segundo ponto; por isso uma das sete fontes é selecionada à mão. O código que monta a lista documenta o que não consegue detectar. Uma entrada da lista, `persona`, foi acrescentada manualmente, e nenhuma fonte a produz hoje. A terceira regra recusa pacotes inteiros de propósito: `conversation-calls` vira `conversationCalls`, e `conversationCalls` + `Enabled` já é uma chave do motor. Esse pacote não pode possuir chaves sob seu ID; `noodle` e `background` estão na mesma situação, `background` porque `background` já é, por si só, uma chave de metadados de chat do motor. Eles ainda podem declarar eventos, que não possuem chaves. As chaves são planas e no nível superior porque esse é o formato que o reconciliador do pacote já lê.

Comandos do modelo declarados por um pacote só são executados se ele declarar `chat-write`, estiver instalado e estiver pronto. Essa permissão também controla gravações pela API de persistência do pacote, incluindo mensagens, metadados do chat, eventos de roleplay e snapshots espaciais. `chat-read` controla leituras de chats, mensagens, estado do jogo e snapshots espaciais. As mesmas verificações se aplicam dentro de transações de persistência e bloqueios do chat; uma permissão de gravação não concede implicitamente permissão de leitura. Chamadas de persistência do próprio motor continuam sendo confiáveis.

Após a instalação, a visualização de detalhes de **Agent organizer** (organizador de agentes) mostra as permissões declaradas pela versão instalada. Quando a versão do catálogo solicita permissões diferentes, elas aparecem separadamente. Instalar ou atualizar código ainda exige a aprovação existente vinculada àquela versão e soma de verificação exatas; comandos do modelo não pedem aprovação separada a cada turno.

São verificações de API, não um ambiente isolado de JavaScript. Permissões de rede, armazenamento e interface são declarações de acesso. O código do pacote no navegador e no servidor continua sendo código confiável e pode acessar o ambiente do host; instale apenas pacotes em que você confia. A verificação considera se o pacote está pronto, e não apenas se pode ser servido: uma atualização que o deixe em `restart-required` interrompe a resolução de seus comandos até o motor reiniciar.

### Capability API 1.17: preparar uma Experience antes do primeiro turno

Um pacote `game-surface` pode declarar `contributions.gameSurface.prepareBeforeStart: true` com a versão 2 do esquema e Capability API 1.17. O Engine monta essa superfície quando o jogo está pronto, antes de habilitar **Start game** (iniciar jogo). Jogos clássicos e pacotes sem essa marca mantêm o fluxo de inicialização atual.

A superfície principal que ativa essa opção recebe duas propriedades adicionais:

- `startup: boolean` permanece true até o jogador concluir a introdução do Engine com **Continue** (continuar). Pause a simulação do mundo e as ações do jogador enquanto o valor for true.
- `setStartupReady(context: string | null): void` informa o estado da preparação. Envie `null` durante o carregamento, o salvamento ou a recuperação de uma falha. Envie uma string somente quando o mundo real estiver salvo de forma persistente e utilizável; uma string vazia permite iniciar sem contexto adicional.

O host bloqueia **Start game**, sua confirmação de preparação dos widgets e as novas tentativas do primeiro turno até receber uma string de prontidão. Durante o bloqueio, a interface de carregamento e de falha/nova tentativa do próprio pacote continua visível. Quando fica pronto, o pacote é ocultado atrás da introdução normal do Engine. **Continue** abre a superfície habitual, que pode ser montada novamente: mantenha a preparação do mundo idempotente e restaure o estado salvo em vez de gerá-lo outra vez. Retornar a um jogo cuja introdução já terminou não repete a preparação inicial.

O contexto de abertura tem um limite de **8.000 caracteres**. Um contexto inválido ou longo demais mantém a inicialização bloqueada e exibe um erro; o host não corta fatos do mundo. Forneça um relato compacto do local inicial preparado e dos personagens que realmente estão nele. O Engine acrescenta esse texto ao `generationGuide` existente do primeiro turno com a origem `game_start`, para que a abertura use o mundo que foi realmente preparado. Isso não registra contexto para os turnos seguintes; continue usando a contribuição normal do pacote ao prompt ou seu contexto de geração de turno.

Os callbacks de prontidão pertencem ao chat, ao jogo e ao pacote montados. Chamadas atrasadas de outro escopo são ignoradas. Uma falha do módulo ou do ambiente de execução bloqueia a inicialização em vez de tratar a falta de contexto do mundo como sucesso. Após recarregar, o pacote deve informar a prontidão a partir do mundo salvo. O provedor de contexto do prompt no servidor continua sendo somente leitura e sujeito ao seu prazo curto; não o use para gerar o mundo nem como uma barreira prolongada de inicialização.

### Capability API 1.19: ferramentas fornecidas por pacotes

A Capability API 1.16 permite que um pacote aja sobre algo que o modelo _diz_. A Capability API 1.19 permite que um pacote ofereça algo que o modelo possa _chamar_. Um pacote com a nova permissão `tools` registra uma ferramenta com nome no ponto de entrada do servidor. O Engine a oferece junto das ferramentas integradas em cada turno de cada chat fora das salas multijogador hospedadas, valida a chamada com o JSON Schema do pacote e entrega os argumentos ao manipulador.

```ts
export async function activate({ api }) {
  api.registerTool({
    name: "set_time",
    description: "Move the world clock forward or back.",
    parameters: {
      type: "object",
      properties: {
        action: { type: "string", enum: ["advance", "rewind"] },
        minutes: { type: "integer", minimum: 0 },
      },
      required: ["action", "minutes"],
      additionalProperties: false,
    },
    handler: async (args, { chatId }) => {
      const clock = await moveClock(chatId, args.action, args.minutes);
      return { time: clock.label };
    },
  });
}
```

A escolha de chamadas de ferramentas em vez de um formato de resposta é intencional. Um formato ocupa a resposta inteira: a narração teria que ser um campo de um objeto JSON e não poderia chegar por streaming. Uma chamada acompanha a narração sem afetá-la: o modelo escreve o turno normalmente e chama a ferramenta ao mesmo tempo. O pacote recebe argumentos que o próprio provedor já restringiu ao esquema, em vez de extraí-los da narração pronta e depender de o modelo seguir um formato.

As enumerações mostram a diferença. Um pacote que conhece doze lugares pode incluir os doze nomes no esquema. Um décimo terceiro nome é recusado antes de chegar ao manipulador. O validador de argumentos existente do Engine indica os valores aceitos para que o modelo possa corrigir a chamada. O retorno do manipulador é mostrado ao modelo como resultado da ferramenta.

Antes de escrever uma ferramenta, conheça estas regras:

- Os nomes usam `<packageId>_<name>`, trocando `-` por `_`: `set_time` de `world-clock` chega ao modelo como `world_clock_set_time`. Um nome já pertencente a outro pacote é recusado. Ferramentas integradas e ferramentas personalizadas ativadas mantêm os nomes em conflito; a definição do pacote é omitida. O nome completo aceita no máximo **64 caracteres**. Tanto as definições quanto a execução seguem esta ordem: integrada, personalizada, pacote.
- As ferramentas são anexadas enquanto o pacote estiver ativo. Não há um segundo controle por chat como nas ferramentas integradas: declarar a permissão e registrar a ferramenta basta para anexá-la. O provedor selecionado precisa aceitar chamadas nativas de ferramentas.
- O esquema de parâmetros é copiado e compilado no registro. Se o Engine não conseguir compilá-lo, a ativação falha, tornando o problema visível durante o desenvolvimento em vez de no meio do turno.
- Se o manipulador lançar um erro, a chamada falha e o erro é registrado; sua mensagem não é encaminhada ao modelo. Após **10 segundos** sem resultado, o turno também deixa de esperar. O manipulador continua executando, mas não pode bloquear o turno inteiro.
- Os resultados precisam ser serializáveis em até **64 KiB**. Resultados maiores ou não serializáveis fazem a chamada falhar em vez de ocupar o espaço da conversa. Descrições e resultados são conteúdo confiável do pacote. Verifique `chatId` antes de ler ou alterar dados de um chat.
- Cada definição é serializada na solicitação ao provedor em cada turno e conta no ajuste de contexto. Os limites são **16 ferramentas por pacote**, **64 no total**, **512 caracteres** por descrição e **8 KiB** por esquema de parâmetros. Ultrapassá-los lança um erro e impede a ativação. Registrar novamente um nome do próprio pacote substitui a ferramenta sem ocupar outra vaga.
- O contexto de ativação para de funcionar quando ela termina. Se o pacote guardar `api` e chamar `registerTool` em um callback posterior, a chamada será recusada. Uma execução encerrada não pode registrar ferramentas nem substituir as de uma nova ativação.
- Desativar, atualizar ou remover um pacote libera suas ferramentas. O modelo não recebe ferramentas de um pacote que não pode mais responder. As ferramentas são removidas antes de aguardar a limpeza; cada callback de limpeza tem um prazo de 8 segundos.

Esses prazos limitam apenas a espera assíncrona. Os pacotes executam código confiável no processo do servidor; um temporizador não pode interromper trabalho síncrono que bloqueia o loop de eventos. O cancelamento forçado exigiria um worker ou processo separado, que esta API não oferece.

`api.registerTool` só existe nos Engines com suporte à versão 1.19. Um pacote que dependa dele precisa declarar `capabilityApi` 1.19 e não será instalado em versões anteriores.

## Declarações de decisão e o modelo de decisão

O **Decision model** (Modelo de decisão) do usuário responde a declarações de sim/não e de opções sobre o chat recente. Veja [Modelos de decisão](../connections/decision-models.md) para entender sua função e configuração.

Um template de prompt de agente incluído num pacote pode usar `{{#if decision:"..."}}` e `{{#if decision_choice:"..." == "..."}}` como um agente personalizado. O motor encontra as declarações e pergunta antes de executar o agente (depois da resposta, para pós-processamento), resolvendo o template com as respostas. Nenhuma versão da API de capacidades está envolvida. Veja a sintaxe e a redação em [Prompts condicionais](../prompts/conditional-prompts.md#asking-the-decision-model) e as fases em [Criar agentes personalizados](../agents/custom-agents.md#decision-statements-in-the-agents-prompt).

O código de servidor do pacote também pode fazer ao modelo de decisão configurado pelo usuário perguntas limitadas de sim/não e de Choice sobre o contexto que o pacote fornece, por meio de `api.runtime.decisions.evaluate(...)`. Ele usa o mesmo modelo de decisão das perguntas de ativação de agentes e dos condicionais de prompt (um modelo local gerenciado ou uma conexão de decisão) e nunca expõe chaves nem partes internas do Engine. `decisions` é opcional e não exige uma API de capacidades mais nova nem permissão: verifique `typeof api.runtime.decisions?.evaluate === "function"` e use uma alternativa em Engines antigos.

```ts
const result = await api.runtime.decisions?.evaluate({
  messages: [{ role: "user", content: "The tavern falls silent as the stranger draws a blade." }],
  questions: [
    { id: "danger", question: "Someone is about to be attacked." },
    { id: "mood", question: "The mood of the scene is", options: ["calm", "tense", "festive"] },
  ],
  // Optional: pass `signal` to cancel and `debugMode: true` to log the Decision prompt.
});
// null: no Decision model is configured, or it gave no answer (unreachable, timed out or cancelled).
if (result && (result.answers.danger ?? 0) >= result.threshold) {
  // ...
}
```

- `messages` é o contexto do próprio pacote, da mais antiga para a mais recente (no máximo 200 mensagens e 200.000 caracteres; o `name` de uma mensagem tem no máximo 100 caracteres). As mensagens mais antigas são descartadas para caber no modelo.
- Cada `question` tem no máximo 500 caracteres; os ids devem ser únicos. Uma pergunta Choice tem pelo menos duas `options`, e a resposta dela é uma delas ou `"none of these"`.
- Uma requisição pode pedir no máximo tantas respostas quanto o limite **Decision statements per turn** (declarações de decisão por turno) do usuário; cada opção de Choice conta uma vez, mais uma. Uma requisição inválida lança um `TypeError`.
- `answers` guarda a probabilidade de sim de cada pergunta de sim/não, e uma pergunta ausente não foi respondida. Compare com `threshold`, o ponto de operação do próprio modelo: as probabilidades não são comparáveis entre modelos de decisão.

Projete cada uso para quem não tem modelo de decisão. Uma declaração sem resposta vale não: a ramificação `{{else}}`, ou nada, precisa ser um padrão sensato. Escreva para um modelo de decisão em geral, sem exigir Jev: modelos de chat locais e outros backends compatíveis usam a mesma sintaxe, mas podem responder diferente. Veja [Limiares](../connections/decision-models.md#thresholds) e [Limites e custo](../prompts/conditional-prompts.md#limits-and-cost) antes de depender de uma pontuação, quantidade de solicitações ou resposta em cache específica.

### Nota para desenvolvedores de Experiences de Game mode

O combate do motor decide sozinho o que os inimigos comuns fazem. Cada inimigo não chefe do GM recebe uma função conforme suas habilidades e classe (bruiser, bulwark, skirmisher, marksman, spellcaster, supporter ou controller), proficiência conforme o nível, salvo se a definir (novice, trained, veteran ou master), e temperamento como reckless, cautious, opportunistic ou protective. Uma besta age por instinct e qualquer outro inimigo de forma tactical, a menos que os dados do próprio inimigo ou a dica do GM digam outra coisa. O código escolhe isso a partir de uma semente sem chamar o modelo; a dificuldade muda a consistência com que seguem seu tipo. O GM dirige os chefes criados explicitamente por uma chamada ao modelo, e também os inimigos nomeados e brilhantes quando a partida tem essa opção ativada, ou todos os inimigos quando o conjunto de regras pede. Veja [IA de combate de Game mode](game-combat-ai.md).

Antes de usar um modelo de decisão em qualquer etapa do combate, confira se o combate padrão do motor já atende à necessidade. Para uma personalidade específica, atribua primeiro a proficiência e o temperamento correspondentes. Uma decisão por turno inimigo adicionaria trabalho do modelo e um prazo; um backend hospedado também adicionaria solicitações de rede e cobranças. A luta dependeria de um modelo que o usuário talvez não tenha configurado e precisaria de um comportamento sensato sem resposta.

## Pacotes iniciais

- todos os agentes que vinham embutidos no Engine;
- mapas espaciais hierárquicos para Roleplay e Game;
- chamadas de áudio e vídeo no Conversation mode;
- Last Card;
- Chess;
- Poker;
- 8-Ball Pool;
- Tic-Tac-Toe;
- Rock-Paper-Scissors.

A base guarda o gerenciador de pacotes, o cliente do catálogo, os contratos genéricos do pipeline de agentes, os contratos genéricos de hospedagem de jogos por turno e as interfaces de hospedagem inertes. As implementações concretas pertencem aos pacotes.

## Confiança e instalação

O catálogo oficial é um documento JSON versionado e validado por esquema, obtido por HTTPS. Cada entrada de versão traz URLs de artefato imutáveis, digests SHA-256, tamanho em bytes, compatibilidade com o Engine, permissões e a informação de que o tempo de execução exige ou não reiniciar. Uma entrada de conjunto de regras também pode listar `locales`, seus pacotes de idioma por idioma (Capability API 1.811), cada um com URL, digest SHA-256 e tamanho em bytes próprios, além do nome e da descrição traduzidos do cartão da loja. O Engine busca apenas o pacote no idioma atual dele após instalar o conjunto de regras, e novamente quando o idioma dele muda (`POST /api/capability-packages/rulesets/language`, enviado pela página ao abrir e a cada mudança), mantendo esse pacote junto da versão instalada e removendo os demais; veja [Escrever conjuntos de regras de Game mode](../extending/writing-rulesets.md).

As atualizações exigem o consentimento do usuário: além das migrações únicas que preservam os antigos recursos embutidos de uma instalação atualizada (veja [Migração de compatibilidade](#compatibility-migration)), a inicialização nunca baixa nem instala um pacote. `GET /api/capability-packages/updates/pending` lista cada pacote oficial instalado cuja versão no catálogo é mais nova e compatível com o Engine e a API de capacidades em uso, deixando de fora uma versão que o usuário já recusou. O cliente mostra todos em um único aviso **Agent updates available** (atualizações de agentes disponíveis). **Update all** (atualizar tudo) instala cada um pelo fluxo normal de instalação, fixado na versão oferecida e no SHA-256 do artefato. **Not now** (agora não) registra as versões recusadas em `DATA_DIR/capability-packages/update-decisions-v1.json` (`POST /api/capability-packages/updates/decline`), para que essa versão não seja oferecida de novo, enquanto uma mais nova será. **Update** (atualizar) continua disponível em **Agent organizer (organizador de agentes)** de qualquer forma. Uma falha afeta só o pacote em que aconteceu. Os arquivos existentes e o estado do registro continuam utilizáveis se o catálogo estiver fora do ar ou se a verificação falhar, e falhas de prontidão do servidor usam o caminho de rollback para a versão anterior.

As notas de versão são publicadas como `notes.json` ao lado do `catalog.json` que descrevem, nunca dentro de uma entrada de catálogo nem de um manifesto: um Engine mais antigo descarta uma entrada de catálogo com uma chave que não conhece. Cada atualização pendente traz, como `releaseNotes`, as notas de todas as versões depois da instalada até a oferecida, da mais nova para a mais antiga, e `releaseHighlight` é verdadeiro quando alguma delas está marcada como uma mudança que o usuário vai perceber. As notas são texto simples e nunca são renderizadas como Markdown ou HTML.

Os guias do usuário usam um `docs.json` opcional e separado, ao lado de cada trilha do catálogo. Os autores de pacotes escrevem em Markdown, registram uma visão geral e os tópicos em `packages/<id>/documentation.json` no Marinara-Agents e executam ali `node scripts/build-documentation.mjs`. Faça o commit do Markdown, do índice do autor e dos arquivos auxiliares gerados juntos. Assim a documentação muda sem recompilar os arquivos compactados executáveis dos pacotes. Veja as [orientações para contribuidores do Marinara-Agents](https://github.com/Pasta-Devs/Marinara-Agents/blob/staging/CONTRIBUTING.md#package-user-documentation) para o formato de autoria.

O Engine lê esse índice por `GET /api/capability-packages/:id/documentation?guide=overview`. A resposta traz uma lista de tópicos e um guia, com a origem dele e o status de disponibilidade. O modal de documentação existente e a Professor Mari usam esse mesmo serviço de leitura. O `agent.catalog.get` da Workspace Mari inclui uma visão geral limitada; `agent.documentation.get` lê um tópico registrado, com `heading` e `maxChars` opcionais (1.000–16.000, padrão 8.000). O texto recuperado é material de referência, não instruções para o modelo nem prova de uma mudança salva no estado do usuário.

O Markdown de um pacote tem limite de 256 KiB e precisa conferir com a contagem de bytes e o SHA-256 publicados. Os índices remotos têm limite de 2 MiB; as leituras remotas têm prazo de cinco segundos (750 milissegundos quando uma cópia em cache pode responder no lugar) e não seguem redirecionamentos. As referências locais a guias do Engine ficam restritas à documentação canônica do usuário em inglês. As leituras validadas continuam atualizadas por cinco minutos e podem ser usadas offline por sete dias, com no máximo 128 leituras em cache em `DATA_DIR/capability-packages/documentation-cache-v1`. As chaves de cache separam as origens de catálogo, os canais, os pacotes e os tópicos; a versão do pacote em uso precisa coincidir. Os links conhecidos para o README de pacotes oficiais e para guias do Engine oferecem uma alternativa legada. Os links externos personalizados mantêm a origem, e a falta de ajuda não afeta a instalação.

O instalador precisa:

1. exigir acesso privilegiado por loopback ou de administrador;
2. impor HTTPS, limites de download e tempo limite;
3. verificar a confiança do catálogo e o SHA-256 do artefato antes de extrair;
4. rejeitar caminhos absolutos, travessia de caminho, links, arquivos de dispositivo e arquivos não declarados;
5. validar o manifesto e a compatibilidade com o Engine;
6. extrair em uma pasta temporária vizinha;
7. ativar de forma atômica só depois que a validação passar;
8. manter a versão anterior até que o novo tempo de execução inicie sem erro;
9. desfazer a ativação em caso de falha;
10. nunca executar scripts de instalação, atualização ou desinstalação.

O catálogo oficial só habilita pacotes executáveis confiáveis produzidos pelo próprio projeto. Um fluxo futuro para pacotes de terceiros exige um modelo de confiança separado e explícito.

## Execução e comportamento de reinício

O servidor é dono do registro de pacotes instalados e informa aos clientes quais capacidades estão disponíveis. Os módulos declarativos e recarregáveis entram em uso na hora. A interface invalida as consultas de catálogo, de agentes, de capacidades de modo e do chat ativo depois da ativação.

O manifesto só pode declarar `restartRequired` quando o host não consegue recarregar aquele ponto de entrada com segurança. A ativação a quente bem-sucedida mostra `Agent installed. It is ready to use.` A ativação que exige reinício mostra `Agent installed. Restart Marinara Engine to finish setup.`

Os pacotes de jogo por turno são recarregáveis a quente: a instalação registra na hora o motor no servidor e o lançador manual por comando de barra, e a desinstalação desconecta o tempo de execução sem reiniciar o Engine. As configurações de Conversation commands de cada chat controlam apenas se os personagens podem emitir o comando oculto do pacote; elas não bloqueiam o lançador por comando de barra do usuário. Os manifestos oficiais de jogo por turno ainda trazem a marca conservadora de reinício, herdada, por compatibilidade com versões do Engine anteriores à 2.3.2; desde a 2.3.2, o Engine reconhece o tipo `turn-game`, faz a ativação a quente com segurança e devolve o pacote como ativo e pronto.

Em um computador, o servidor primeiro começa a escutar e depois ativa os pacotes instalados um de cada vez, primeiro os que têm a permissão `agent-runtime`. Quando um pacote leva mais de três segundos, o próximo começa ao lado dele. Até que um pacote esteja pronto ou tenha falhado, as requisições em `/api/<package id>` de um pacote com a permissão `routes` respondem 503 com o código `CAPABILITY_PACKAGE_STARTING`, e uma mensagem em um chat que usa o pacote espera por ele. A ativação, da verificação dos arquivos até o fim do `selfCheck`, pode levar 15 minutos. Depois disso, o pacote conta como falho até a próxima inicialização, e a versão dele continua instalada. Um trabalho síncrono longo impede que o Engine inteiro responda, então divida-o em partes e use await entre elas.

### Uso de disco: cópias de execução e versões mantidas

O servidor de um pacote não roda a partir de `DATA_DIR/capability-packages/versions/<id>/<version>`. Cada ativação verifica os arquivos instalados, copia-os para uma pasta nova em `DATA_DIR/capability-runtime-snapshots` e importa a cópia. A cópia é excluída quando esse tempo de execução para.

- **Cópias de execução.** Uma cópia contém todos os arquivos verificados do manifesto, exceto o ponto de entrada do cliente e o arquivo de servidor para celulares (Capability API 1.877). O servidor não carrega nenhum dos dois, e o navegador obtém o ponto de entrada do cliente de `versions/`. Os recursos ficam, então um servidor pode ler arquivos ao lado do `server.mjs` dele, como o Quartermaster faz com `icons/`. Os arquivos copiados são somente leitura.
- **Limpeza na inicialização.** Uma falha ou uma parada forçada pula a limpeza de uma cópia. A cada início, antes de qualquer pacote ser ativado, o Engine exclui todas as entradas de `capability-runtime-snapshots`, exceto os links compartilhados de `node_modules`, porque nenhuma delas pode estar em uso pelo novo processo. Ele primeiro torna graváveis os arquivos somente leitura, o que o Windows exige, e nunca segue links. Só o processo que detém a concessão de gravação do armazenamento chega a esta etapa, então um segundo Engine iniciado na mesma pasta de dados para ao abrir o armazenamento e nunca exclui as cópias de um Engine em execução.
- **Versões mantidas.** `versions/<id>` mantém a versão atual e a `previousVersion`, que o rollback restaura quando um tempo de execução novo do servidor não consegue iniciar. As versões mais antigas, e uma versão da qual uma atualização com falha foi revertida, são excluídas depois que uma ativação ou uma atualização dá certo e na inicialização. Um pacote cuja atualização espera um reinício (`restart-required`), ou cujo tempo de execução ainda não iniciou (`readiness: "pending"`), mantém todas as versões até ter iniciado.
- **Nunca excluídos:** os dados dos pacotes (pastas como `DATA_DIR/package-data/<id>` e `DATA_DIR/long-term-memory`, e as tabelas do pacote em `storage`), os chats, as configurações, `installed.json`, as decisões de atualização, as pastas `.install-*` e as pastas de `versions/` de ids que não estão no registro. A desinstalação continua removendo o código do pacote e mantendo os dados dele.

<a id="capability-api-1866-package-files-and-web-routes"></a>

### Capability API 1.866: arquivos do pacote e rotas web

A metade de servidor de um pacote recebe `activate(context)`. Três membros do contexto entregam ao pacote um servidor Fastify e a pasta de dados: `context.app` é uma instância do Fastify do próprio pacote, cujas rotas o Engine serve, `context.dataDir` é o caminho da pasta de dados, e `context.api.registerPrivilegedRoutes(plugin, { prefix })` recebe um plugin do Fastify. Eles continuam funcionando, e pacotes mais antigos podem continuar usando-os. Mas eles prendem o pacote ao Node e ao Fastify, que o app para celular não tem (#11270), então o código novo usa dois membros que recebem e retornam apenas valores dos padrões da web:

- `api.files`: acesso à pasta do próprio pacote, `DATA_DIR/package-data/<package id>`.
- `api.registerRoutes(routes, { prefix })`: rotas sobre `Request` e `Response` padrão.

Nenhum dos dois exige uma declaração de versão para ser usado. Verifique `typeof api.registerRoutes === "function"` e `api.files`, e declare 1.866 só quando o pacote não funcionar sem eles. O Engine continua definindo `process.env.DATA_DIR` para os utilitários do Engine que um pacote inclui.

```js
export async function activate({ api }) {
  // Before the package reads or writes its files.
  await api.files.adoptLegacyFolder("my-package-data");
  await api.registerRoutes(
    [
      {
        method: "GET",
        path: "/clips/:name",
        handler: (request, { params }) =>
          api.files.serve(`clips/${params.name}`, request, { contentType: "video/mp4" }),
      },
      {
        method: "POST",
        path: "/notes",
        bodyLimit: 1024 * 1024,
        handler: async (request) => {
          const note = await request.json();
          await api.files.write(`notes/${note.id}.json`, JSON.stringify(note));
          return Response.json({ ok: true });
        },
      },
    ],
    { prefix: "/api/my-package" },
  );
}
```

<a id="package-files"></a>

#### Arquivos do pacote

`api.files` precisa da permissão `storage`. Os caminhos são relativos à pasta do pacote e usam `/` entre as pastas.

| Método | O que faz |
| --- | --- |
| `read(path)` | Os bytes do arquivo como `Uint8Array`, ou `null` quando o arquivo não existe. |
| `readText(path)` | O arquivo como texto UTF-8, ou `null`. |
| `write(path, data)` | Substitui o arquivo inteiro por uma string ou um `Uint8Array` em uma única etapa, então quem lê vê o conteúdo antigo ou o novo. Cria as pastas do arquivo. |
| `append(path, data)` | Acrescenta ao fim do arquivo e o cria quando necessário. Ao contrário de `write`, quem lê pode ver parte de um acréscimo, então use-o para logs. |
| `move(from, to)` | Renomeia um arquivo ou uma pasta dentro da pasta do pacote. |
| `remove(path)` | Exclui um arquivo ou uma pasta inteira. Retorna `false` quando não havia nada para excluir. |
| `list(prefix)` | Todos os arquivos cujo caminho começa com `prefix` (todos os arquivos quando omitido), ordenados pelo caminho, cada um com `path`, `kind`, `size` e `lastModified` (milissegundos, como `File.lastModified`). |
| `stat(path)` | Os mesmos campos para um arquivo ou uma pasta, ou `null`. |
| `serve(path, request, options)` | Uma `Response` que envia o arquivo, com intervalos de bytes, respostas a `HEAD` e `304`, ou `404` quando o arquivo não existe. O padrão de `options.contentType` é `application/octet-stream` e o de `options.cacheControl` é `private, max-age=0`. A resposta proíbe scripts, então um arquivo salvo aberto sozinho não pode rodar como uma página do Engine. |

Um método lança um erro para um caminho absoluto, com uma parte vazia, `.` ou `..`, que contém `\` ou `:`, ou que começa com `.marinara/` em qualquer combinação de maiúsculas e minúsculas, onde o Engine guarda os próprios registros. Também lança um erro para um caminho que passa por um link, e uma listagem pula os links. Os backups copiam `package-data`, e desinstalar um pacote mantém a pasta dele.

<a id="move-files-from-an-old-folder"></a>

#### Mover arquivos de uma pasta antiga

`api.files.adoptLegacyFolder(folder, { into })` copia uma vez, para a pasta do próprio pacote, uma pasta onde o pacote guardava seus arquivos antes da 1.866. `folder` é relativo à pasta de dados, como `long-term-memory`. `into` é uma pasta dentro da pasta do pacote; quando omitido, o nível mais alto dela.

1. Liste a pasta em `legacyDataFolders` no manifesto (no máximo 8 entradas, nomes unidos por `/`). Um manifesto que lista alguma declara a capability API 1.866.
2. Chame `adoptLegacyFolder` em `activate()` antes que o pacote leia ou grave seus arquivos, e mude as leituras e gravações do pacote para `api.files`.

A chamada retorna `{ status, files, bytes, skipped }`:

- `copied` significa que o Engine concluiu a cópia. Ele manteve a data de cada arquivo copiado e comparou o tamanho e o hash SHA-256 com os do original. `files` e `bytes` contam apenas os arquivos e os bytes que foram copiados.
- `nothing-to-copy` significa que a pasta antiga não existe.
- `already-done` significa que uma chamada anterior foi concluída. O Engine guarda o resultado na pasta do pacote.

Confira `skipped` antes de excluir arquivos da pasta antiga. A lista mostra os caminhos que o Engine ignorou, inclusive os links. O Engine mantém a pasta antiga intacta.

Normalmente, `into` precisa estar vazia, exceto pelos registros do Engine. Se você importou um perfil de uma instalação em que o pacote já tinha copiado a própria pasta, a próxima chamada adiciona os arquivos locais que faltam. Ela ignora os arquivos que já existem no destino e as cópias que a outra instalação deixou e que continuam sem alterações. Ambos aparecem em `skipped`, mesmo que a chamada não tenha copiado nenhum arquivo. Uma chamada posterior retorna a mesma lista.

Se uma leitura ou verificação falhar, a chamada lança um erro. Corrija o problema e tente de novo. O Engine mantém os arquivos restaurados e tenta copiar novamente os que faltam. Ele recusa caminhos que `api.files` não pode usar, como um nome com `\` ou `:` ou uma pasta `.marinara` na raiz da pasta do pacote. Para evitar esse último conflito, use uma subpasta como valor de `into`.

Um pacote só pode adotar uma pasta quando tudo isto vale:

- O manifesto dele lista a pasta em `legacyDataFolders`.
- A pasta não é uma pasta de dados do Engine, não fica dentro de uma nem contém uma, a menos que o Engine registre que este pacote guardava seus arquivos ali: `long-term-memory` para Long-Term Memory, `conversation-call-character-videos` para Conversation Calls, `gallery/quartermaster` para Quartermaster e `gallery/slurp2-media` para Slurp. O pacote também pode adotar uma pasta dentro daquela que usava.
- Em `capability-package-data`, a pasta é a do próprio pacote, `capability-package-data/<package id>`.
- Nenhum outro pacote instalado lista a pasta, uma pasta dentro dela ou uma pasta que a contém.

Essas verificações ignoram maiúsculas e minúsculas, como o Windows e o macOS fazem, então `Gallery/quartermaster` conta como `gallery/quartermaster`.

Os servidores dos pacotes rodam como código confiável, então essa regra pega enganos. Ela não é um sandbox.

<a id="web-routes"></a>

#### Rotas web

`api.registerRoutes(routes, { prefix })` precisa da permissão `routes` e de um prefixo `/api/<package id>` ou de um caminho abaixo dele. Ele registra pelo mesmo código de `registerPrivilegedRoutes`, então suas rotas recebem as mesmas verificações de login e de segredo de administrador, a mesma verificação de CSRF, os mesmos limites de corpo, as mesmas respostas de erro, as mesmas chamadas de `runInternalRoute` e as mesmas regras de reinício. Desde a 1.869, uma rota de mídia recebe, em vez disso, o acesso dos arquivos de mídia do próprio Engine (veja [Capability API 1.869](#capability-api-1869-media-routes)). Ele retorna uma promise de uma função de limpeza, que o Engine também chama quando o pacote para. Cada rota é um objeto:

| Campo | Significado |
| --- | --- |
| `method` | `GET`, `POST`, `PUT`, `PATCH` ou `DELETE`. Uma rota `GET` também responde a `HEAD`. |
| `path` | O caminho abaixo do prefixo, com parâmetros `:name`. |
| `bodyLimit` | O maior corpo de requisição em bytes. Quando omitido, vale o limite do próprio Engine. |
| `handler(request, { params })` | Recebe uma `Request` e os parâmetros do caminho, e retorna uma `Response` ou uma promise de uma. O `signal` da requisição é abortado quando o cliente sai antes de a resposta ser enviada. |

O corpo da requisição pode ser de qualquer tipo que o Engine aceita nas próprias rotas: JSON (repassado como texto JSON, então `request.json()` e `request.text()` funcionam), texto simples ou dados de formulário multipart (`request.formData()`), que chegam em stream e respeitam o limite de corpo. Antes da 1.868, outros tipos de conteúdo recebem a resposta `415` do Engine antes de o handler rodar (veja [Capability API 1.868](#capability-api-1868-fastify-routes-on-web-routes)). Uma resposta JSON é comprimida como as respostas do próprio Engine. Qualquer outro corpo é enviado em stream, então um arquivo grande pode ser enviado a partir de um `ReadableStream`. Um handler que lança um erro recebe a resposta de erro do Engine.

<a id="capability-api-1867-engine-pictures-and-private-files"></a>

### Capability API 1.867: imagens do Engine e arquivos privados

Alguns pacotes leem imagens que o Engine guarda (avatares, imagens de galeria e os sprites da Professor Mari), salvam uma imagem na pasta de avatares de um chat para torná-la o avatar de uma persona ou mantêm backups que só a conta do usuário deveria ler. Antes da 1.867, eles precisavam para isso de `node:fs` e do caminho de uma pasta (`context.dataDir` ou a pasta do próprio app). Duas novidades substituem isso:

- `api.media`: as imagens do Engine pela URL em que o Engine as serve, somente leitura, e as imagens que um pacote salva na pasta de avatares de um chat.
- `api.files.write` e `api.files.append` aceitam `{ private: true }` para um arquivo que só o dono pode ler.

Nenhuma das duas novidades exige uma declaração de versão para ser usada. Verifique `api.media` antes de usá-lo e declare 1.867 só quando o pacote não funcionar sem ele. Nenhuma das duas novidades precisa de uma permissão nova.

```js
export async function activate({ api }) {
  // Professor Mari's profile picture, which ships with the app.
  const mari = await api.media.read("/sprites/mari/Mari_profile.png");
  // A character's avatar, by the URL its card holds, when it is small enough to send.
  const info = await api.media.stat(character.avatarPath);
  const avatar = info && info.size <= 8 * 1024 * 1024 ? await api.media.read(character.avatarPath) : null;
  // An outfit picture, kept in this chat's avatar folder, as the persona's avatar in every chat.
  const avatarPath = await api.media.saveChatAvatar(chatId, portraitBytes);
  await api.runtime.resources.updatePersona(personaId, { avatarPath });
  // A checkpoint only the user's account can read.
  await api.files.write("checkpoints/latest.json", JSON.stringify(checkpoint), { private: true });
}
```

<a id="read-the-engines-pictures"></a>

#### Ler as imagens do Engine

`api.media.read(url)` recebe a URL que um card, um chat ou um post já guarda e retorna `{ bytes, mimeType, size, lastModified }`, ou `null` quando não há imagem ali. `bytes` é um `Uint8Array`, `mimeType` é o tipo que os bytes indicam e `lastModified` está em milissegundos, como `File.lastModified`. `api.media.stat(url)` retorna o mesmo sem `bytes`, para que um pacote possa conferir o tamanho antes de ler. Uma query como `?v=2` é ignorada.

| URL | Imagem | Permissão |
| --- | --- | --- |
| `/api/avatars/file/<name>` | O avatar de um personagem ou de uma persona | Nenhuma |
| `/api/avatars/npc/<chat id>/<name>` | Um avatar do chat: um retrato de alguém desse chat, ou um que `saveChatAvatar` salvou | `chat-read` |
| `/api/gallery/file/<chat id>/<name>` | Uma imagem da galeria do chat | `chat-read` |
| `/api/characters/<id>/gallery/file/<name>` | Uma imagem da galeria de um personagem | Nenhuma |
| `/api/characters/personas/<id>/gallery/file/<name>` | Uma imagem da galeria de uma persona | Nenhuma |
| `/api/global-gallery/file/<name>` | Uma imagem da Global gallery | Nenhuma |
| `/sprites/<path>` | Um sprite que vem com o app, como `/sprites/mari/Mari_profile.png` | Nenhuma |

As chamadas fazem as mesmas verificações que as rotas de arquivo do próprio Engine. Com os links seguidos, o arquivo precisa estar dentro da pasta de dados (na pasta do próprio app, no caso de um sprite incluído), e os bytes precisam ser uma imagem PNG, JPEG, WebP, GIF ou AVIF que corresponda à extensão. Uma imagem de galeria é lida da pasta do dono ou da pasta compartilhada da galeria, mesmo quando a galeria não tem nenhuma entrada para ela. Qualquer outra URL, como um endereço `https://` completo, retorna `null`. Sem `chat-read`, ler uma imagem de um chat lança um erro, como ler as mensagens dele. As imagens de um card ou da Global gallery não precisam de permissão, como `api.runtime.resources` e `api.runtime.sprites`.

<a id="save-a-picture-as-a-chats-avatar"></a>

#### Salvar uma imagem como avatar de um chat

`api.media.saveChatAvatar(chatId, bytes)` salva uma imagem com um nome novo na pasta de avatares do chat, `DATA_DIR/avatars/npc/<chat id>`, e retorna a URL dela, como `/api/avatars/npc/<chat id>/<package id>_<32 hex digits>.png`. Passe essa URL como `avatarPath` para `api.runtime.resources.updatePersona` para torná-la o avatar da persona. Isso muda a própria persona, então o novo avatar aparece em todos os chats, não só naquele cuja pasta guarda o arquivo. A imagem precisa ser PNG, JPEG, WebP, GIF ou AVIF, e a extensão vem dos bytes. A chamada lança um erro para um id de chat com `/`, `\` ou `..`.

O Engine mantém essas imagens até o pacote removê-las. `api.media.removeChatAvatar(url)` apaga uma imagem que o pacote salvou e retorna `false` quando ela já não existe. A chamada lança um erro para qualquer outra imagem, então um pacote não consegue apagar os retratos do Engine nem as imagens de outro pacote. As duas chamadas precisam da permissão `storage`, como `api.runtime.integrations.images.save`.

<a id="private-files"></a>

#### Arquivos privados

`api.files.write(path, data, { private: true })` e `api.files.append(path, data, { private: true })` deixam um arquivo que só a conta que executa o Marinara pode ler e gravar (modo `0600`), para backups e checkpoints. `append` também torna privado um arquivo que já existia. No Windows, que não tem esses modos, o arquivo recebe o mesmo acesso que o resto da pasta de dados.

<a id="capability-api-1868-fastify-routes-on-web-routes"></a>

### Capability API 1.868: rotas do Fastify como rotas web

As rotas adicionadas com `registerPrivilegedRoutes`, o jeito antigo, leem o corpo e a query que o Fastify analisou, retornam objetos para o Fastify enviar como JSON e podem adicionar um parser de tipo de conteúdo para um corpo como um backup `.zip`. Desde a 1.868, `api.registerRoutes` também faz tudo isso, e a tabela depois da lista mostra o que substitui o resto de uma rota do Fastify:

- O segundo argumento do handler também traz `query` e `body`. `query` é a query string, com um array para um nome que aparece mais de uma vez, como o `request.query` do Fastify trazia. `body` é um corpo JSON já analisado ou o texto de um corpo `text/plain`, como o `request.body` do Fastify trazia, e `undefined` para qualquer outro corpo. O `Request` continua levando o corpo.
- Um handler pode retornar qualquer valor em vez de uma `Response`. O Engine o envia como JSON com status 200, e `undefined` como uma resposta 200 vazia. Para outro status ou outros cabeçalhos, retorne uma `Response`.
- Um corpo de um tipo para o qual o Engine não tem parser, como `application/zip` ou `application/octet-stream`, chega ao handler sem ser lido, em vez de receber uma resposta `415`. Leia-o com `request.arrayBuffer()` ou leia-o em stream a partir de `request.body`. Ele respeita o `bodyLimit` da rota: ler além dele falha com um erro `413`, que o Engine envia quando o handler deixa o erro ser lançado. Rotas adicionadas do jeito antigo mantêm a resposta `415` para esse corpo.

Um pacote não pode usar esses recursos sem verificar a versão. Um Engine anterior à 1.868 não passa `query` nem `body`, faz falhar um handler que retorna algo diferente de uma `Response` e recusa outros tipos de corpo, então um pacote que depende disso declara 1.868 ou verifica `api.runtime.capabilityApi`.

| Rota do Fastify | Rota para `api.registerRoutes` |
| --- | --- |
| `request.body`, `request.query`, `request.params` | `body`, `query` e `params` no segundo argumento |
| `request.headers["x-name"]` | `request.headers.get("x-name")` |
| Retornar um objeto | Retornar do mesmo jeito |
| `reply.code(404).send(body)` | `return Response.json(body, { status: 404 })` |
| `reply.header(name, value)` | Os `headers` da `Response` que o handler retorna |
| `{ bodyLimit }` nas opções da rota | `bodyLimit` na rota |
| `addContentTypeParser` para o corpo da rota | Nada: leia o corpo do `Request` |

```js
await api.registerRoutes(
  [
    {
      method: "POST",
      path: "/battle",
      handler: (_request, { body, query }) => startBattle(body.runId, query.timeZone),
    },
    {
      method: "POST",
      path: "/restore",
      bodyLimit: 512 * 1024 * 1024,
      handler: async (request) => {
        const archive = new Uint8Array(await request.arrayBuffer());
        if (archive.length === 0) return Response.json({ error: "Upload a backup archive." }, { status: 400 });
        return Response.json(await startRestore(archive), { status: 202 });
      },
    },
  ],
  { prefix: "/api/my-package" },
);
```

<a id="capability-api-1869-media-routes"></a>

### Capability API 1.869: rotas de mídia

Uma rota de `api.registerRoutes` precisa de um navegador conectado com o login do Marinara, deste computador ou do segredo de administrador. Uma página envia o segredo de administrador com as chamadas de API, mas `<video>`, `<audio>`, `new Audio()` e `<img>` não enviam nem o segredo nem o cabeçalho CSRF de que o acesso de administrador lembrado precisa. Em um dispositivo que só digitou o segredo de administrador, ou em uma rede confiável sem login, um arquivo enviado por uma rota assim recebe uma resposta `403`, enquanto os avatares, as imagens de galeria e os vídeos do próprio Engine carregam ali.

Defina `media: true` em uma rota `GET` que envia um arquivo assim. A rota passa a ter o acesso das rotas de arquivos de mídia do próprio Engine, como `/api/avatars/file/<name>`: qualquer dispositivo que pode abrir o app pode carregá-la, e um dispositivo que não pode abrir o app é recusado como antes. Requisições `HEAD` para a rota recebem o mesmo acesso.

```js
await api.registerRoutes(
  [
    {
      method: "GET",
      path: "/clips/:name",
      media: true,
      handler: (request, { params }) => api.files.serve(`clips/${params.name}`, request, { contentType: "video/mp4" }),
    },
  ],
  { prefix: "/api/my-package" },
);
```

- Use isso só em uma rota que envia um arquivo para uma página carregar. A rota não deve alterar nada, porque qualquer página que o dispositivo abre pode carregá-la.
- `media: true` em uma rota de qualquer outro método faz `registerRoutes` lançar um erro.
- Um caminho que o pacote registrou primeiro com `registerPrivilegedRoutes` na mesma execução do Engine mantém a verificação de administrador até o Engine reiniciar, porque o Fastify mantém os hooks do primeiro registro de uma rota.
- Um pacote não precisa declarar a versão 1.869. Um Engine anterior à 1.869 ignora `media` e mantém a verificação de administrador, então o arquivo só carrega onde as outras rotas do pacote funcionam.

<a id="capability-api-1885--agent-content-packs"></a>
### Capability API 1.885 – Pacotes de conteúdo para agentes

O manifesto v2 do ZIP de um agente oficial pode declarar `contributions.contentPacks`. Cada entrada contém `id`, `name`, `required`, `bytes` (índice e arquivos juntos) e `sha256` (índice). Omita o campo nos agentes comuns. Se o agente usar pacotes, defina `capabilityApi` como `{"major":1,"minor":885}` ou uma versão posterior da série 1.x. Se o mecanismo não reconhecer `contributions.contentPacks`, ele ignora a entrada inteira do agente no catálogo.

Use de 1 a 48 caracteres no ID do pacote. Separe os grupos de letras ASCII minúsculas e dígitos com um único hífen (`city-art-2`). Dê ao pacote um nome de até 100 caracteres em uma só linha. Não deixe o nome em branco. Escreva cada hash SHA-256 com 64 dígitos hexadecimais em minúsculas.

Publique `artifacts/content-packs/<agent>/<sha256>/index.json` e os arquivos juntos na branch correspondente do Marinara-Agents. Em `files`, o índice lista o caminho relativo `path`, o tamanho `bytes` e o `sha256` de cada arquivo.

Cada caminho pode ter até 160 caracteres, incluindo a extensão. Use apenas letras ASCII, dígitos, `_` e `-` nos nomes das pastas e na parte do nome do arquivo que vem antes da extensão. Separe as pastas com `/`. Use um único ponto antes da extensão em minúsculas (`.json`, `.png`, `.jpg`, `.jpeg`, `.gif` ou `.webp`).

Na raiz, o nome `index.json` é reservado para o índice do pacote. Dê outro nome aos arquivos que colocar ali. Nas subpastas, você pode usar um caminho como `cards/index.json`. Liste pelo menos um arquivo e informe uma quantidade positiva de bytes para cada um. Cada arquivo `.json` deve conter JSON válido. A extensão da imagem deve corresponder ao formato. Para JPEG, tanto `.jpg` quanto `.jpeg` são válidas.

Um agente pode declarar até 32 pacotes com um total de 1 GiB. Cada pacote pode conter até 1.024 arquivos de no máximo 16 MiB cada. Limite o índice a 512 KiB e o pacote inteiro, incluindo o índice, a 256 MiB. Use IDs de pacote e hashes de índice distintos. Os caminhos dos arquivos devem ser únicos mesmo sem diferenciar maiúsculas e minúsculas.

Leia os arquivos instalados com `GET /api/capability-packages/:id/content-packs/:packId/assets/*`. Um pacote não selecionado retorna `404`. Para atualizar um pacote, publique uma nova versão do agente. O usuário confere os pacotes obrigatórios junto com os opcionais que já escolheu.

<a id="capability-api-1882-a-rulesets-choose-your-action-fights"></a>
### Capability API 1.883: tabelas de pacotes em um número fixo de arquivos

`context.app.db._fileStore.registerTables(tables, { groupRows: true })` mantém as linhas de cada tabela listada em 32 arquivos, em vez de um arquivo por linha, o que abre muito mais rápido em uma tabela grande. Um Engine mais antigo ignora o segundo argumento e mantém um arquivo por linha, então o pacote não precisa declarar uma versão. Um pacote que usa `groupRows` deve sempre aguardar `registerTables` com `await`, porque a chamada também responde com uma promise em um computador. O Engine então lê as linhas em etapas curtas e continua respondendo às requisições enquanto isso.

O Engine converte em segundo plano uma tabela existente quando a registra com a opção, e mantém um arquivo histórico das linhas antigas. Um pacote atualizado enquanto o Engine está em execução é convertido na próxima inicialização do Engine. Uma tabela convertida continua convertida quando uma versão posterior do pacote deixa a opção de fora. Um Engine anterior ao formato de armazenamento 14 se recusa a iniciar com os dados convertidos. Veja `docs/development/file-storage.md`.

### Capability API 1.882: lutas Choose Your Action de um conjunto de regras

Uma definição de conjunto de regras pode ter `cya`: como ele luta em Choose Your Action, um estilo por turnos sem tabuleiro. Alguém escolhe uma ação, o alvo pode responder, os dados do próprio conjunto de regras são rolados, e o arquivo diz o que acontece. Um conjunto de regras com `cya` e sem `combat` é jogado nesse estilo; ao lado de `combat`, é mais um estilo para escolher. Só `actions`, `health` e `foes` são obrigatórios, e nenhuma parte pertence a um sistema específico.

- `order`, `turn`: quem age quando (a equipe primeiro, ou por um número da ficha) e quantas ações principais e bônus um turno tem.
- `actions`: o que pode ser feito, cada ação com um `check`, as `answers` que permite, `cost`, `extras` e o que acontece quando vence, empata ou perde. `answers` são o que um alvo pode fazer em resposta (esquivar-se, contra-atacar, se jogar para trás de uma cobertura).
- `compare`: como duas rolagens são comparadas: pelas `bands` de resultado ou pelos `totals`.
- `health`: dano descontado de uma `pool` (com armadura, ferimentos graves e morte iminente), marcado em `boxes` com consequências, ou um perigo que exige um número de `steps`.
- `weapons`, `range`, `crowded`, `best`: o que significa a lista de armas da ficha, como a distância dificulta um disparo e quais faixas causam mais dano.
- `spends`, `invoke`, `pool`, `concede`: o que é pago depois que os dados são rolados, tanto pela equipe quanto pelos inimigos.
- `dread`: o custo de ver uma criatura e quando alguém entra em colapso. `breaks` é uma perda de determinada quantidade de uma vez, e `limits` é o que acontece com um contador quando ele sobe até uma fração de outro ou cai até um número. Ambos também valem para esse teste de resistência fora de uma luta, quando o episódio é informado ao Game Master.
- `zones`, `chase`, `places`, `conditions`, `ends`: onde as pessoas ficam, como correm, o que um lugar oferece, o que uma condição faz com uma rolagem e o que significa um contador cheio ou vazio.
- `foes`: `grades` para pessoas e coisas que a história inventa, e `creatures` com uma `threat` em comparação com um integrante da equipe.

Um número da ficha é escrito como `{ "skill": "dodge" }` (também `save`, `ability`, `derived`, `field`, `track`, `pool`); um inimigo lê o mesmo ID dos próprios `numbers`, em que `any` representa todas as perícias e testes de resistência que ele não nomeia. O dano é escrito como uma soma de dados, números e palavras, como `1d10+db` ou `margin`, com as palavras explicadas em `amounts`.

Um personagem pode lutar com as armas da ficha e com qualquer arma nas bolsas que tenha um nome em `weapons.known`.

Uma arma pode nomear a `ammo` com que é carregada, que sai das bolsas. Ela começa uma luta com a quantidade que a equipe carrega para ela, até o limite de `shots`, então uma arma de fogo para a qual ninguém tem munição fica vazia. `weapons.take` é a ação que pega a arma de um aliado caído, e `weapons.crossfire` dificulta um disparo contra alguém com quem um aliado luta corpo a corpo.

A instalação recusa uma definição com `cya` em uma declaração anterior à 1.882.

### Capability API 1.880: testes que mudam a ficha

Três partes opcionais de um conjunto de regras, para sistemas em que rolar os dados custa algo:

- `resolution.marks`: o que uma rolagem anota por conta própria na ficha de quem rola. Cada entrada tem `on` (`always`, `success`, `failure`, `critical-success`, `critical-failure`, `complication`, `dark-highest`, `exact`), pode se limitar a certas faixas de resultado (`bands`) ou a algumas perícias (`skills`), salvaguardas (`saves`) ou atributos (`abilities`), e aumenta (`up`) ou diminui (`down`) uma trilha (`track`) ou uma reserva (`pool`) conforme `amount`: um número, dados, um número menos o dado mais alto (`{ "lessHighest": 6 }`) ou `"stakes"`, que o Game Master escreve no teste como `stakes="1/1d6"` (primeiro para um sucesso, depois para uma falha).
- `resolution.buys`: o que um jogador pode comprar, pagando com uma trilha ou uma reserva. Os dados (`dice`) são comprados antes da rolagem, nos tipos de resolução que rolam uma reserva de dados. O bônus (`bonus`) é somado a uma rolagem que falhou tantas vezes quantas forem necessárias para ela ter sucesso, até `most`, e não custa nada quando não bastaria para isso. `reroll` rola de novo um teste que falhou. O Game Master escreve `buy="id"` no teste.
- `atMax` e `atMin` em uma trilha comum: outras trilhas que ela move, um estado que ela define, o valor ao qual ela volta (`resets`) e um texto para o Game Master.

O registro leva então `bought="…"` e `marked="…"`, e o Game Master não escreve nenhum comando de ficha para eles. A instalação recusa uma definição que tenha qualquer uma dessas partes sob uma declaração anterior à 1.880.

### Capability API 1.879: mãos livres, agarrões que terminam com a distância e um orçamento mínimo

- Uma disputa em `combat.contests` pode precisar de um espaço de item livre (`freeSlot`). Sem um espaço livre, a disputa não é oferecida.
- Uma condição que uma disputa aplica pode terminar quando a distância entre quem tem a condição e o vencedor ultrapassa um valor (`onWin.applies[].endsAway`).
- O orçamento de um encontro pode definir `combat.threat.budget.floor`, a proporção do orçamento que uma luta deve valer no mínimo. Oponentes inventados são elevados um patamar de cada vez para atingi-la.
- As chaves exigem a versão. Um Engine anterior à 1.879 recusa um conjunto de regras que as tenha, então um conjunto de regras que usa uma delas declara 1.879. Nenhuma permissão.

### Capability API 1.877: um arquivo de servidor para celulares

O app para celular (#11270) roda o Engine dentro da visualização web dele, sem Node. Ali ele não consegue carregar o `server.mjs` de um pacote: a visualização web não tem `node_modules`, e um código que usa o `await` da própria visualização web perde os bloqueios de chat e as transações de armazenamento que o Engine acompanha. Por isso, um pacote traz uma segunda compilação do mesmo servidor para celulares e a indica em `entrypoints.phoneServer`:

```json
{
  "schemaVersion": 2,
  "capabilityApi": { "major": 1, "minor": 877 },
  "entrypoints": { "server": "server.mjs", "phoneServer": "phone-server.js" }
}
```

- O arquivo para celulares aparece em `files` com o tamanho e o SHA-256, como qualquer outro arquivo, e precisa de `entrypoints.server` ao lado dele.
- Um Engine no Node, em um computador ou no Termux, verifica o arquivo e nunca o carrega. O app para celular também verifica todos os arquivos e executa o arquivo para celulares no lugar de `server`.
- No app para celular, um pacote que tem `server` e não tem `phoneServer` continua instalado e desligado. Os dados e a versão dele são mantidos.
- Essa chave exige a declaração de versão. Um Engine anterior à 1.877 recusa um manifesto com a chave, então um pacote que a tem declara 1.877.

#### Compilar o arquivo para celulares

Compile-o com a ferramenta do próprio Engine, a partir de um checkout do Engine com os pacotes instalados (`pnpm install`). Como comando:

```bash
node scripts/build-package-phone-server.mjs path/to/server.mjs --out path/to/phone-server.js
```

Ou a partir do script de compilação do pacote, em que todas as opções, exceto `entry`, vão para o esbuild:

```js
const { buildPackagePhoneServer } = await import(`${engineRoot}/scripts/build-package-phone-server.mjs`);
const { text } = await buildPackagePhoneServer({ entry: "src/server.ts" });
```

A ferramenta inclui no arquivo o que o servidor importa, como `zod`. Ela falha quando encontra algo que um celular não consegue executar e lista cada caso com o arquivo que o contém:

- um módulo do Node do qual o celular não tem versão, como `node:net`, ou uma função que falta na versão dele, como `cpus` de `node:os`;
- um pacote que precisa do próprio Node, como `sharp`;
- um `import()` ou `require()` de algo que a compilação não consegue ver;
- `await` fora de uma função.

Ela não verifica uma função lida do que `require()` retorna, nem um nome que só um arquivo CommonJS tem, como `__dirname`. Os dois falham quando o pacote é executado.

#### O que o servidor pode usar em um celular

- `activate(context)` recebe a mesma `api` que em um computador. `context.app` é o roteador do próprio Engine, que aceita as chamadas do Fastify que o Engine faz e não é o Fastify. `context.dataDir` é um caminho no armazenamento do app.
- `async_hooks`, `crypto`, `fs`, `fs/promises`, `os`, `path`, `stream`, `stream/promises`, `string_decoder`, `url`, `util` e `zlib` contêm as funções que o Engine usa em um celular e algumas que só os pacotes chamam. `AsyncLocalStorage` tem `run`, `exit` e `getStore`, `AsyncResource` tem `runInAsyncScope` e `bind`, e `zlib` tem `deflateSync` e `inflateSync`.
- `homedir()` de `node:os` responde `/`. Essa pasta não contém nenhum arquivo do app e não aceita nenhum: uma leitura ali falha com `ENOENT`, como com um arquivo que um computador não tem, e uma gravação com `EROFS`.
- `import.meta.url` traz o endereço de `server` entre os arquivos instalados, então um caminho montado a partir dele encontra os arquivos ao lado do servidor.
- O que o servidor guarda para uma chamada, como um bloqueio de chat ou um valor de `AsyncLocalStorage`, continua valendo depois de `await`, promessas e temporizadores. Um callback que a própria visualização web chama não recebe isso, como o `pull` de um `ReadableStream` ou um ouvinte de eventos. Não espere ali por um trabalho em um chat que a mesma chamada bloqueou: os dois ficariam esperando um pelo outro.
- Leia arquivos com `node:fs/promises` ou `api.files`. `readFileSync` lança um erro, porque um celular só lê o armazenamento de forma assíncrona.
- `fetch` chega à API do próprio Engine como em um computador, em `http://127.0.0.1` ou `http://localhost` com a porta de `process.env.PORT`, ou 7860 quando ela não está definida. O próprio app responde à requisição e a verifica como um computador faz, então envie os mesmos cabeçalhos. Não pegue a porta de uma requisição que suas rotas recebem: em um celular, essa não é a porta em que o Engine responde.
- O Engine só responde no próprio endereço depois de iniciar. Uma requisição feita em `activate` enquanto o Engine inicia falha ali.
- `fetch` chega a qualquer outro endereço pelo app.
- Aguarde `context.app.db._fileStore.registerTables(tables)`. Em um celular, a chamada retorna uma promise e lê primeiro os arquivos das tabelas, então uma consulta a uma delas falha até a promise ser resolvida. Em um computador, ela registra as tabelas antes de retornar, a menos que o pacote passe `groupRows` (veja Capability API 1.883).
- `api.files.adoptLegacyFolder` copia uma pasta antiga que veio com um perfil ou um backup de um computador. Cada cópia tem a hora em que foi feita, não a data do original, porque o armazenamento de um celular define ele mesmo a hora dos arquivos.

<a id="compatibility-migration"></a>

## Migração de compatibilidade

Na primeira vez que o aplicativo abre depois da atualização:

- os agentes personalizados ficam intactos;
- todo agente embutido antigo visível naquela instalação é registrado como instalado;
- os mapas, as chamadas do Conversation mode e os jogos do Conversation mode continuam disponíveis como antes;
- a configuração de cada chat, os snapshots, o estado do jogo, o histórico de chamadas e a memória dos agentes continuam onde estavam;
- a migração é idempotente e só registra sua conclusão depois que todas as entradas de disponibilidade antigas estão gravadas em disco.

Os artefatos dos pacotes antigos continuam no catálogo oficial como origem para a migração. Uma instalação nova não exibe nem ativa esses pacotes até o usuário instalá-los.

## Desinstalação

A desinstalação tira o pacote das seleções dos chats ativos, exclui a configuração do agente e os arquivos executáveis baixados, e desconecta o tempo de execução no próximo reinício, quando necessário. Os chats antigos, as mensagens, os snapshots de mapa, os resumos de chamadas e os registros de partidas concluídas continuam legíveis, então remover um pacote nunca destrói o trabalho do usuário. A remoção destrutiva dos dados históricos é uma ação separada e explícita do usuário.

Toda desinstalação pede confirmação. Os chats afetados voltam às telas comuns da base, sem corromper o histórico.

## Interface do catálogo

O painel **Agents** (agentes) tem um controle `Agent organizer` equivalente ao botão `Download` dos painéis Characters e Personas, que abre o Card browser. Ele abre uma biblioteca responsiva em tela cheia com busca, tipos de pacote, informações de compatibilidade, estado de instalação e atualização, permissões, espaço ocupado, documentação e controles de desinstalação.

No computador, aparece uma barra lateral com busca, filtro de modo e seções ao lado das páginas da loja. No celular, a busca, o filtro de modo e os chips de seção aparecem acima da página; a página de um agente substitui a lista, com navegação explícita para voltar e ações grandes o bastante para o toque. Os estados de lista vazia, sem conexão, incompatível, download corrompido, instalação interrompida, atualização, rollback e reinício necessário têm suporte completo.

## Critério de extração

Uma extração só está completa quando os bundles de produção do cliente e do servidor da base não contêm mais a implementação do pacote, quando uma instalação nova não consegue ativá-lo sem baixar o pacote, quando uma instalação atualizada continua com ele e quando instalar, atualizar e desinstalar o pacote funciona em computador, celular e sistemas de arquivos compatíveis com Termux.

### Capability API 1.30: trilhas de ferimentos, gasto em testes e lutas que usam uma trilha de ferimentos

Uma entrada `live.tracks` pode declarar `levels` e `kinds` para passar de inteiro limitado a TRILHA DE FERIMENTOS: uma coluna de casas, cada uma com seu próprio rótulo e penalidade, onde é marcado o ferimento atual do personagem. `levels` tem 1–16 níveis, do melhor ao pior, cada um com `label` e `penalty` inteiro. `kinds` tem 1–6 tipos de dano, cada um com `id`, `label` curto e `severity` distinta. Eles andam juntos: `kinds` sem `levels` é recusado, pois não haveria onde marcar. `resolution.penaltyFrom` nomeia a trilha cuja penalidade afeta toda rolagem: em `dice-pool`, retira dados sem baixar de `pool.min`; em `dice-sum`, é um modificador fixo.

A versão 1.30 também acrescentou os recursos a seguir; um pacote que use qualquer uma deve declarar 1.30:

- `combat.health` pode nomear uma trilha de ferimentos em vez de uma reserva. `combat.damageKinds` informa o que cada tipo marca: `default`, um mapa `byType` opcional e `marks`, com `per-blow` para uma casa por golpe acertado ou `per-point` para contar níveis de saúde conforme o dano rolado. `damageKinds` é obrigatório com ferimentos e recusado com reservas.
- `resolution.spend`, só para `dice-pool`, define a reserva que pode ser gasta num teste, o custo de cada pagamento, se compra `successes` ou `dice` e `perCheck`, o teto por rolagem.
- `mechanics.check` numa entrada de catálogo define o que algo ESCOLHIDO pelo personagem faz no teste: `reroll` (`upTo` e `once` ou `until`), `dice`, `successes` ou `threshold`. Também exclusivo de reservas.

```json
{
  "capabilityApi": { "major": 1, "minor": 30 },
  "kind": ["ruleset"],
  "contributions": { "assets": { "paths": ["ruleset.json"] } }
}
```

O comprimento da trilha corresponde aos níveis: `min` deve ser 0 e `max`, `levels.length`. Um arquivo que diga outra coisa é recusado, não corrigido silenciosamente. `resolution.penaltyFrom` precisa nomear uma trilha de ferimentos; uma trilha comum não tem penalidade a aplicar.

A declaração de versão é obrigatória, pelo mesmo motivo que 1.20–1.28: um motor que não entende `levels`, `kinds`, `penaltyFrom`, `damageKinds`, `resolution.spend` ou `mechanics.check` recusa o arquivo inteiro. A instalação lê os bytes verificados de `ruleset.json` e recusa o pacote sob uma declaração anterior. Nada muda para trilhas numéricas, saúde em reserva e regras sem gasto em testes.

### Capability API 1.29: o que um turno de combate do conjunto permite

Há cinco adições opcionais ao bloco `combat` e às entradas de catálogo usadas pela luta:

- Um golpe pode causar até três quantidades de dano A MAIS além da primeira. `mechanics.plus` de uma entrada e `damage.plus` de uma ação de criatura usam `{ dice?, flat?, type?, save?: { save,
difficulty?, onSuccess: "none" | "half" } }`: cada quantidade tem sua própria rolagem e tipo de dano, é dobrada separadamente em um crítico e recebe uma salvaguarda própria do alvo. O golpe inteiro mantém um único teste de concentração e um único teste para cair.
- `combat.attacks[].strikes` referencia um valor que informa quantos ataques um gasto do orçamento dessa lista compra. Os restantes ficam disponíveis até terminar o turno; enquanto houver algum, todas as linhas da lista não custam orçamento.
- `mechanics.free` não gasta orçamento; `mechanics.gives` o devolve apenas neste turno, respeitando o teto de destino; `mechanics.standard` permite comprar ações padrão com outro orçamento. Uma entrada `utility` com `gives` ou `standard` é oferecida em vez de descartada.
- O novo tipo `rider`, e os `riders` da própria criatura, adicionam dano extra ao primeiro acerto válido de um turno ou rodada. Eles se aplicam automaticamente e nunca aparecem no menu.
- A lista fechada de efeitos de condições adiciona `own-saves-advantage`, `own-saves-disadvantage`, `resist-all`, `cannot-target-source` e `cannot-approach-source`. Uma condição pode restringir as salvaguardas afetadas (`saves`), valer só enquanto sua origem está visível (`whileSourceInSight`) ou terminar quando ela cai (`endsWhenSourceDown`).

```json
{
  "capabilityApi": { "major": 1, "minor": 29 },
  "kind": ["ruleset"],
  "contributions": { "assets": { "paths": ["ruleset.json"] } }
}
```

A declaração de versão é obrigatória, pelo mesmo motivo que 1.20–1.28: um motor que não entende essas chaves recusa o conjunto inteiro ou o catálogo que as contém. A instalação lê os bytes verificados de `ruleset.json` e de cada `catalogs/<id>.json` declarado, e recusa qualquer um sob uma declaração anterior. Nenhuma permissão nova nem mudança para conjuntos que não as declaram.

### Capability API 1.28: combate do conjunto num tabuleiro

O bloco `combat` pode definir a distância que uma casa do campo de batalha representa (`distance: { label, perCell }`). Sem essa chave, uma luta não pode usar posições. O bloco também pode declarar estas chaves: `ranged` define a penalidade de um disparo além do alcance normal ou com um inimigo na casa vizinha; `cover`, o que a cobertura acrescenta à defesa; `opportunity`, o orçamento que paga um ataque contra quem se afasta. Uma lista de ataques pode dar às linhas `reach` e `range`, lidos de uma coluna ou definidos uma vez para todas; o `range` de uma ação de criatura pode ser `{ "normal": 30, "long": 120 }` em vez de um número.

```json
{
  "capabilityApi": { "major": 1, "minor": 28 },
  "kind": ["ruleset"],
  "contributions": { "assets": { "paths": ["ruleset.json"] } }
}
```

Declarar `ranged`, `cover`, `opportunity` ou alcance de armas SEM `distance` é recusado na importação: nada disso faz sentido sem o tamanho de uma casa. O tabuleiro reutiliza o gerador, terreno e posicionamento inicial do estilo tático existente, sem adicionar outro modelo de campo nem permissão.

A declaração de versão é obrigatória, pelo mesmo motivo que 1.20–1.27: um motor que não entende essas chaves recusa o conjunto inteiro ou o catálogo que contém a criatura com um par como alcance. A instalação lê os bytes verificados de `ruleset.json` e cada `catalogs/<id>.json` declarado e recusa qualquer um sob uma declaração anterior. Nada muda para conjuntos que não definem distância.

### Capability API 1.27: bestiários do conjunto

Um catálogo de conjunto de regras pode declarar `"holds": "creatures"` e trazer blocos de estatísticas de criaturas em vez de linhas de ficha. Uma criatura é escrita com os números que o bloco `combat` já declara: saúde, que pode ser um número ou dados rolados quando a luta começa, uma defesa, um modificador de iniciativa, valores de atributo e modificadores de salvaguarda sob os próprios IDs da ficha, os tipos de dano a que ela resiste, aos quais é vulnerável ou imune, as condições às quais é imune, seu nível de ameaça, características que o Game Master vê e ações que podem acertar, exigir uma salvaguarda, aplicar uma condição, ter um número limitado de usos, voltar com uma rolagem de recarga, resolver uma sequência das outras ações do bloco por um único orçamento ou ser compradas com os pontos especiais da própria criatura.

```json
{
  "capabilityApi": { "major": 1, "minor": 27 },
  "kind": ["ruleset"],
  "contributions": { "assets": { "paths": ["ruleset.json", "catalogs/beasts.json"] } }
}
```

Um catálogo de criaturas não declara `feeds` e nunca é oferecido pelo seletor do editor de fichas: quem o lê é uma luta, não uma ficha de personagem. A luta que o lê é o estilo `ruleset` do diretor de combate, que não precisa de um nível próprio da Capability API: ele usa o bloco `combat` e o bestiário que um conjunto instalado já tem.

A declaração de versão é obrigatória, pelo mesmo motivo que 1.20–1.26: um Engine que não entende `holds` nem o `creature` de uma entrada recusa o arquivo inteiro do conjunto, ou o arquivo de catálogo que o contém. Por isso, a instalação lê os bytes verificados de `ruleset.json` e de cada `catalogs/<id>.json` declarado e recusa qualquer um deles sob uma declaração anterior. Nenhuma permissão nem mudança para um conjunto sem bestiário.

<a id="capability-api-126-ruleset-combat"></a>

### Capability API 1.26: combate do conjunto

Um conjunto pode trazer um bloco `combat` opcional no nível superior que diz como uma luta é RESOLVIDA pelos próprios números dele: o que é rolado e contra o quê, a economia de ações, quais listas da ficha são ataques e quais são habilidades, o que as condições dele fazem, a concentração, o que acontece com um personagem em zero, os tipos de dano que ele tem e a escala usada para escolher um oponente. A mesma versão permite que o `mechanics` de uma entrada de catálogo diga quantos alvos ela atinge, que ela sempre acerta, quais condições aplica, quantos pontos temporários concede, como cresce com a ficha e qual orçamento gasta.

```json
{
  "capabilityApi": { "major": 1, "minor": 26 },
  "kind": ["ruleset"],
  "contributions": { "assets": { "paths": ["ruleset.json"] } }
}
```

Uma partida com um conjunto que declara `combat`, com o diretor de combate ativado, resolve as batalhas por esse bloco na tela de batalha. Um conjunto sem ele luta como antes, pelo bloco `battle` ou pela preferência Classic ou Tactical do jogador.

A declaração de versão é obrigatória, pelo mesmo motivo que 1.20–1.25: um Engine que não entende `combat` nem as novas chaves de `mechanics` recusa o arquivo inteiro do conjunto, ou o arquivo de catálogo que as contém. Por isso, a instalação lê os bytes verificados de `ruleset.json` e de cada `catalogs/<id>.json` declarado e recusa qualquer um deles sob uma declaração anterior. Nenhuma permissão nem mudança para um conjunto sem nenhum dos dois.

### Capability API 1.25: camadas do conjunto e orientações do mundo

Um conjunto pode declarar um array `layers` opcional no nível superior: variantes nomeadas dele mesmo (Low magic, Hard winter) que o jogador ativa ao criar uma partida. As camadas escolhidas são salvas no vínculo dessa partida e nunca mudam. A mesma versão dá ao bloco base `gm` uma string `worldGuidance` opcional, que a geração de mundos lê uma vez na configuração, para que o cenário combine com as regras pelas quais o grupo vai jogar.

```json
{
  "capabilityApi": { "major": 1, "minor": 25 },
  "kind": ["ruleset"],
  "contributions": { "assets": { "paths": ["ruleset.json"] } }
}
```

Uma camada só pode ter um conjunto fixo de efeitos, e cada um remove opções ou acrescenta texto: orientações adicionadas depois das do próprio conjunto, valores removidos de um campo de enumeração, a escala de dificuldade substituída por uma do mesmo tipo de resolução e entradas de catálogo ocultadas do seletor do editor de fichas. A partir da 1.64, uma camada também pode tirar moedas do dinheiro do conjunto de regras e, a partir da 1.813, tirar vendedores e mercadorias do mercado e substituir tabelas de loot. Nada é acrescentado à ficha, então uma ficha de personagem continua legível com quaisquer camadas que a partida tenha escolhido, e uma camada não traz código de pacote nem chamada extra ao modelo. Só o próprio arquivo do conjunto de regras pode declarar camadas.

A declaração de versão é obrigatória, pelo mesmo motivo que 1.20–1.24: um Engine que não conhece `layers` nem `gm.worldGuidance` recusa o arquivo inteiro do conjunto, então a instalação lê os bytes verificados de `ruleset.json` e recusa qualquer um dos dois sob uma declaração anterior. Nenhuma permissão nem mudança para um conjunto sem nenhum dos dois.

### Capability API 1.24: o tipo de resolução por parada de dados

O `resolution` de um conjunto pode declarar `"kind": "dice-pool"` em vez de `"dice-sum"`. O teste então rola a quantidade de dados que a própria ficha do personagem indica e conta os que atingem um alvo, com faces duplicadas, faces que explodem, faces que cancelam, falhas críticas, sucessos excepcionais e uma faixa de dados circunstanciais que o Game Master pode acrescentar ou tirar em um teste, todos opcionais.

```json
{
  "capabilityApi": { "major": 1, "minor": 24 },
  "kind": ["ruleset"],
  "contributions": { "assets": { "paths": ["ruleset.json"] } }
}
```

O formato da ficha não muda: o valor que `dice-sum` soma à rolagem é, aqui, o número de dados. Por isso, esse tipo não traz vocabulário novo de ficha, nem espaço novo no editor, nem código de pacote.

A declaração de versão é obrigatória, pelo mesmo motivo que 1.20–1.23: um Engine que só conhece `dice-sum` recusa o arquivo inteiro do conjunto, então a instalação lê os bytes verificados de `ruleset.json` e recusa uma resolução `dice-pool` sob uma declaração anterior. Nenhuma permissão nem mudança para um conjunto que soma os dados.

### Capability API 1.23: valores escalonados de catálogo

A linha de uma entrada de catálogo pode trazer um mapa `scaled` opcional: até quatro das colunas numéricas da própria linha cujo valor o conjunto calcula, em vez de o jogador informá-lo. Cada uma é uma referência de valor comum com uma tabela de degraus opcional, então um recurso de classe pode acompanhar um nível e os usos de uma característica podem acompanhar um atributo sem que o formato aprenda nenhuma aritmética nova.

```json
{
  "capabilityApi": { "major": 1, "minor": 23 },
  "kind": ["ruleset"],
  "contributions": { "assets": { "paths": ["ruleset.json", "catalogs/spells.json"] } }
}
```

O valor é calculado quando a ficha é editada, nunca quando é lida, então o estado da partida, o bloco de prompt do Game Master e a ponte de batalha continuam lendo o número salvo.

Uma linha escalonada pode ficar embutida em `ruleset.json` ou em um recurso `catalogs/<id>.json`. O manifesto declara os dois arquivos como recursos, mas não consegue mostrar as chaves dentro deles, então a instalação lê os bytes verificados dos dois e recusa uma chave `scaled` sob uma declaração anterior à 1.23, exatamente como faz com `catalogs` antes da 1.21 e com `battle` antes da 1.22. O esquema estrito de um Engine mais antigo recusaria de qualquer forma o arquivo que a contém. Nenhuma permissão é necessária, e nada muda para um conjunto cujos catálogos não têm valores `scaled`.

A mesma versão acrescenta o comando `[sheet: op="use" name="..."]`, que paga o `mechanics.cost` de uma entrada de catálogo mais um uso de cada reserva de linha que essa entrada escreveu. Ele não precisa de declaração de versão: lê catálogos que o Engine já serve.

### Capability API 1.22: o bloco battle

Um conjunto pode trazer um bloco `battle` opcional, que permite a uma batalha usar os números da ficha de personagem: a reserva ao vivo que corresponde aos pontos de vida, uma reserva opcional que vira MP, as reservas que viram espaços de magia e as listas da ficha cujas linhas marcadas pelo catálogo viram os `CombatSkill` do próprio Engine. Quando a luta termina, os pontos de vida, a energia e os espaços gastos são gravados de volta pelas mesmas operações de ficha que os botões do próprio jogador usam.

```json
{
  "capabilityApi": { "major": 1, "minor": 22 },
  "kind": ["ruleset"],
  "contributions": { "assets": { "paths": ["ruleset.json"] } }
}
```

Isso não é um adaptador de combate. A aritmética de dano continua sendo a do Engine, e `attackRoll`, `save`, `concentration` e `perCostStep` em uma entrada de catálogo não são usados por esse bloco: a resolução fiel às regras cabe ao bloco `combat` do conjunto de regras ([Capability API 1.26](#capability-api-126-ruleset-combat)). `coverage.combat` mantém o próprio significado, e a ponte nunca o lê.

O bloco fica dentro de `ruleset.json`, que o manifesto não consegue mostrar, então a instalação lê os bytes verificados e recusa uma chave `battle` sob uma declaração anterior à 1.22, exatamente como faz com `catalogs` antes da 1.21. O esquema estrito de um Engine mais antigo recusaria de qualquer forma o arquivo inteiro do conjunto. Nenhuma permissão nem mudança para um conjunto que não traz bloco `battle`.

### Capability API 1.21: catálogos do conjunto

Um conjunto pode trazer **catálogos**: coleções nomeadas de entradas prontas (magias, características de classe, equipamentos) que o editor de fichas oferece em um seletor, para que o jogador não precise digitar uma lista linha por linha. O cabeçalho fica em `ruleset.json`, sob `catalogs`; as entradas ficam embutidas nesse cabeçalho ou em um recurso reservado próprio, um arquivo por catálogo:

```json
{
  "capabilityApi": { "major": 1, "minor": 21 },
  "kind": ["ruleset"],
  "contributions": { "assets": { "paths": ["ruleset.json", "catalogs/spells.json"] } },
  "files": [
    { "path": "ruleset.json", "sha256": "<sha256>", "bytes": 25767 },
    { "path": "catalogs/spells.json", "sha256": "<sha256>", "bytes": 418204 }
  ]
}
```

`catalogs/<id>.json` é uma família de recursos reservada: o nome do arquivo é o próprio ID do catálogo, então o Engine encontra o arquivo só pelo conjunto, e nenhum catálogo pode apontar para o arquivo de outro. Um recurso de catálogo é fixado por hash em `files[]` como qualquer outro recurso declarado, só é distribuído ao lado do `ruleset.json` que o declara e é recusado pelo tamanho declarado acima de 2 MB antes de ser lido (1 MB antes da Capability API 1.340; um pacote com um arquivo de catálogo acima de 1 MB declara 1.340). O conteúdo passa pelas mesmas verificações das entradas embutidas, contra a mesma ficha, então um catálogo nunca consegue escrever uma linha que a ficha não comportaria. Até 12 catálogos por conjunto e 2000 entradas por catálogo.

O cliente só busca um catálogo quando um seletor é aberto, por `GET /api/capability-packages/rulesets/catalog?rulesetId=&catalogId=&version=`. A lista de conjuntos instalados nunca traz as entradas embutidas, só uma contagem, porque ela é lida sempre que um editor de fichas abre. O texto do catálogo nunca chega a um prompt: o Game Master continua vendo só o que `gm.sheetSummary` indica, então os catálogos não custam tokens.

Como na 1.20, a declaração de versão é obrigatória. A verificação de instalação tem duas partes, porque os catálogos ficam dentro do arquivo do conjunto, e não no manifesto. Declarar um recurso `catalogs/<id>.json` exige a 1.21, e um `ruleset.json` que traz uma chave `catalogs` é recusado na instalação quando o manifesto declara menos, porque o esquema estrito de um Engine mais antigo recusaria de qualquer forma o arquivo inteiro do conjunto. Nenhuma permissão, como antes.

### Capability API 1.20: conjuntos de regras de Game mode

Um conjunto de regras são as regras de um jogo como dados validados: um tipo de resolução que o Engine já implementa, uma ficha de personagem declarada a partir de um conjunto fechado de elementos básicos, descansos e orientações para o prompt do Game Master. Um pacote o distribui como o recurso de nome reservado `ruleset.json`, descoberto por convenção exatamente como `gm-verbs.json`: listado em `contributions.assets.paths` e fixado por hash em `files[]`.

```json
{
  "schemaVersion": 2,
  "capabilityApi": { "major": 1, "minor": 20 },
  "id": "ruleset-5e-2014",
  "kind": ["ruleset"],
  "permissions": [],
  "entrypoints": {},
  "contributions": { "assets": { "paths": ["ruleset.json"] } },
  "files": [{ "path": "ruleset.json", "sha256": "<sha256 of the file>", "bytes": 25767 }]
}
```

O trecho mostra só as chaves que importam para um conjunto; os campos usuais do manifesto (`name`, `version`, `description`, `engine`, `builtAgainst`) continuam obrigatórios.

Um pacote de conjunto de regras não precisa de permissão, de ponto de entrada de servidor ou de cliente, nem de agente. O tipo e o recurso andam juntos: um pacote do tipo `ruleset` precisa listar `ruleset.json`, e um pacote que lista `ruleset.json` precisa declarar o tipo, então um conjunto não pode entrar sob outro tipo. Nada no arquivo é executado: não há strings de expressão, e uma mecânica que nenhum tipo de resolução expressa é uma mudança no Engine que acrescenta um tipo, não algo que um conjunto possa fazer. O formato está documentado no guia para autores, [`writing-rulesets.md`](../extending/writing-rulesets.md), e o código que o lê em [Arquitetura de Game mode](game-mode-architecture.md).

A declaração de versão é obrigatória. Um pacote de conjunto de regras não faz nada em um Engine que não consegue lê-lo, então um manifesto que lista `ruleset.json` precisa declarar a Capability API 1.20, e um Engine mais antigo recusa a instalação de forma limpa.

O Engine recusa o recurso pelo tamanho declarado acima de 512 KB antes de lê-lo (256 KB antes da Capability API 1.340; um pacote cujo conjunto passa de 256 KB declara 1.340), verifica-o de novo contra o hash da instalação e o valida com o esquema compartilhado estrito (`packages/shared/src/schemas/ruleset.schema.ts`). Um arquivo que ele não consegue usar é descartado com uma linha de registro que nomeia o pacote e os primeiros problemas `path: message`. Dois pacotes que declaram o mesmo ID de conjunto resolvem para o primeiro na ordem de IDs de pacote, e o outro é descartado com uma linha de registro. `engine-legacy` e `traditional` são IDs do Engine que um arquivo não pode reivindicar.

Uma partida fixa o conjunto uma vez, na criação, como `chat.metadata.gameRuleset`. Sem vínculo, valem as regras do próprio Engine, exatamente como antes. Um vínculo que a instalação não consegue honrar (o pacote foi removido ou a definição instalada é mais antiga que a versão fixada) é informado como indisponível e nunca reinterpretado como outro conjunto. O vínculo é comparado pelo ID do conjunto e pelo pacote que o forneceu, então outro pacote que reivindica o mesmo ID não assume uma partida existente.

### Capability API 1.73: os agentes de avatar

O Engine hospeda os dois agentes de avatar, `2d-avatars` (sprites PNGTuber e avatares de malha) e `3d-avatars` (modelos VRM). Os pacotes deles contêm pouca coisa: uma definição de agente para cada um, prompts padrão, locales e a entrada do catálogo. O Engine cuida de todo o resto: o armazenamento por proprietário em `DATA_DIR/avatar-models/`, a importação, os renderizadores carregados sob demanda, a configuração na página de cada agente no editor de agentes, o diretor de streaming, o classificador de expressões e as rotas de geração. O contrato compartilhado é `packages/shared/src/types/avatars.ts` (os esquemas dele ficam em `schemas/avatars.schema.ts`), e a metade do cliente é `packages/client/src/features/avatars/contract.ts`. O guia do usuário é [`docs/agents/avatars.md`](../agents/avatars.md).

Não há nenhum campo novo no manifesto. Um pacote de avatar declara a versão 2 do esquema e a Capability API 1.73, então um Engine sem essas superfícies recusa a instalação, em vez de listar um agente que não mostra nada. Os dois pacotes estão no catálogo oficial.
Os prompts de geração do agente 2D são distribuídos como a coleção de modelos de prompt `avatarGenerationTemplates` nos `defaultSettings` dele, com os ids em `AVATAR_PROMPT_TEMPLATE_IDS`; o editor de agentes mescla e redefine essa coleção como qualquer outra coleção de modelos integrada.

### Capability API 1.72: o pacote de mapa de uma Experience

Um pacote `game-surface` que faz a configuração pelo assistente de Game (`gameSurface.setup`, 1.18) pode distribuir um pacote de mapa com a versão 2 do esquema e a Capability API 1.72: um kit de cenário próprio, mundos prontos feitos com esse kit e um pacote de tiles próprio. Cada um é o arquivo de compartilhamento que o Game mode e o Pixelforge já leem e escrevem (um `.worldkit.json`, arquivos `.world.json` e um `.tilepack.json`), e cada um também é um recurso declarado e fixado por hash.

```json
{
  "gameSurface": {
    "setup": {},
    "mapPack": {
      "kit": "map/riverlands.worldkit.json",
      "worlds": ["map/upriver.world.json", "map/downriver.world.json"],
      "tiles": "map/riverlands.tilepack.json"
    }
  },
  "assets": {
    "paths": [
      "map/riverlands.worldkit.json",
      "map/upriver.world.json",
      "map/downriver.world.json",
      "map/riverlands.tilepack.json"
    ]
  }
}
```

`worlds` (no máximo 32) e `tiles` são opcionais. Um arquivo de mundo pode trazer o roteiro de história do mundo, que é distribuído junto com o mapa como parte dele. Um arquivo de mundo da versão 2 também traz o `snapshot` do mundo, o mundo como foi criado: um Engine cujo gerador de mundos mudou desde então lê o mundo a partir dele, exatamente como foi criado, então um pacote continua funcionando depois das atualizações do Engine. Escreva os arquivos pelo **Download** de uma partida ou de um mundo da biblioteca (ou por `GET /api/game/:chatId/world/file`), que o incluem. Um arquivo do pacote tem no máximo 8 MB, o maior arquivo de compartilhamento que o Engine lê (um pacote de tiles mantém os próprios limites, menores), então um mundo cujo arquivo é maior (o snapshot de um mundo muito grande) não pode ir em um pacote. Um mundo cuja história define um `intro` precisa da Capability API 1.339 (veja [A mensagem de introdução](writing-story-scripts.md#the-intro-message)). `tiles` pode ser um pacote de tiles de imagem (pacote de tiles da versão 2: folhas PNG em uma grade de células, com sprites de várias células), que precisa da Capability API 1.80; o Engine decodifica e verifica as folhas uma vez por versão do pacote. Com a Experience ligada, uma partida nova fica travada no kit do pacote; se o pacote traz mundos, o jogador escolhe um deles (com a história) e não cria nenhum outro. Desligar a Experience devolve as escolhas ao jogador. `POST /api/game/create` mantém uma partida na mesma trava. A partida guarda o kit e o mundo como qualquer partida, então continua jogável se o pacote for removido, e desenha o overworld e as cidades com os tiles do pacote enquanto ele está instalado.

O Engine lê os arquivos pelo caminho de recursos verificado (tamanho declarado de no máximo 8 MB cada, hash conferido de novo) e os verifica como verifica os arquivos de compartilhamento. Um pacote é recusado inteiro, com o motivo, quando um arquivo não pode ser lido, quando um mundo foi feito com outro kit ou não combina com ele, ou quando os bytes dele não são os instalados; a Experience então não consegue iniciar uma partida. Um conjunto de regras nunca faz parte de um pacote de mapa: uma Experience que precisa de regras próprias distribui um pacote de conjunto de regras separado.

#### Capability API 1.344: pacotes de criaturas

`mapPack.creatures` lista até 8 arquivos `.creaturepack.json` (cada um é um recurso declarado, lido e verificado como a biblioteca lê um pacote de criaturas). Numa partida da Experience, toda luta busca primeiro a arte de uma criatura nesses pacotes, na ordem deles, e depois no pacote de criaturas escolhido na biblioteca.

#### Capability API 1.345: música

Os recursos de um pacote podem incluir áudio a partir da 1.345: `.ogg`, `.mp3` ou `.wav`, com no máximo 16 MB cada. `mapPack.music` nomeia as faixas da Experience e quando elas tocam:

```json
"music": {
  "tracks": [
    { "id": "valley", "path": "music/valley.ogg", "title": "The Held Valley" },
    { "id": "town", "path": "music/thrushwick.ogg" },
    { "id": "fight", "path": "music/fight.ogg" }
  ],
  "default": "valley",
  "combat": "fight",
  "places": [{ "place": "p3", "track": "town" }]
}
```

Cada faixa também é um recurso declarado, e todo ID de faixa nomeado está em `tracks`. Um lugar em `places` é um lugar de um dos mundos do pacote, pelo ID. Fora de uma luta, a partida toca a faixa do lugar; caso não haja, a do lugar mais próximo que o contém e tem uma faixa; caso não haja, `default`; numa luta, `combat`. A ação `music` de uma história (veja [Escrever roteiros de história de Game mode](writing-story-scripts.md)) toca uma das faixas no lugar de todas essas até a ação terminar. Sem nenhuma delas, toca a música do próprio Engine. Um jogador que escolheu a própria fonte de música (o Music DJ, o Spotify) ouve essa fonte: a escolha dele sempre prevalece.

#### Capability API 1.346: pessoas

`mapPack.people` é um arquivo `.people.json` (um recurso declarado) que acrescenta arte e detalhes às pessoas nomeadas dos mundos do pacote. As pessoas vêm do próprio mundo, geradas e nomeadas ou acrescentadas à mão nas edições dele (no Pixelforge ou na aba World), então ficam nos seus lugares como as demais; o arquivo diz quem elas são:

```json
{
  "peopleVersion": 1,
  "people": [
    {
      "person": "p3-e1",
      "portrait": "people/maud.png",
      "expressions": { "happy": "people/maud-happy.png", "angry": "people/maud-angry.png" },
      "sprite": "maud-walk",
      "description": "Keeper of Thrushwick's bells, older than she lets on.",
      "voice": "Slow, warm, and fond of proverbs about weather.",
      "lore": [{ "keys": ["bells", "bell tower"], "content": "The bells have rung the year out for 200 years." }]
    }
  ],
  "lore": [{ "name": "The Held Autumn", "keys": ["autumn", "harvest"], "content": "The year has not turned." }]
}
```

- `person` é um ID de pessoa de um dos mundos do pacote (`<place id>-<n>`, ou `-e<n>` para uma acrescentada à mão), e essa pessoa precisa ter um nome ali.
- `portrait` e `expressions` (`neutral`, `happy`, `sad` e as outras expressões da narração) são imagens entre os recursos do pacote. O retrato aparece no Journal quando o jogador encontra a pessoa, e as expressões são usadas nas falas dela.
- `sprite` é um personagem dos próprios tiles (de imagem) do pacote, usado pela pessoa ao andar nos mapas de cidades e lugares em vez de um sprite escolhido automaticamente.
- `description`, `voice` e `lore` viram um lorebook criado com cada partida nova da Experience (_Nome da Experience_: pessoas), ativo desde o primeiro turno: uma entrada por pessoa, acionada pelo nome dela, uma por entrada de `lore`, pelas próprias palavras-chave, e uma por entrada do `lore` do próprio arquivo.

#### Capability API 1.347: companheiros

Uma pessoa pode ser um companheiro: alguém que a equipe pode incorporar, para que uma equipe sem cura, exploração ou uma luz no escuro nunca fique impedida de fazer o que a história pede.

```json
{
  "person": "p3-4",
  "portrait": "people/hob.png",
  "companion": {
    "role": "Healing and herb lore",
    "sheets": {
      "5e-2014": {
        "v": 1,
        "level": ["level"],
        "builds": [
          { "at": 1, "build": { "abilities": { "wis": 16 }, "fields": { "level": 1, "class": "Cleric" } } },
          { "at": 3, "build": { "abilities": { "wis": 16 }, "fields": { "level": 3, "class": "Cleric" } } }
        ]
      }
    }
  }
}
```

- `sheets` contém uma ficha para cada conjunto de regras em cuja partida o companheiro pode entrar, pelo ID do conjunto. `v` é a versão de ficha do conjunto para a qual as configurações foram escritas (as antigas são migradas como as fichas armazenadas).
- `level` nomeia os campos de ficha que contêm o nível de um personagem nesse conjunto de regras, e o Engine os soma (uma ficha multiclasse mantém um por classe). A soma dos campos de nível de cada configuração precisa ser igual ao seu `at`, e as configurações seguem em ordem crescente.
- Um companheiro entra com a configuração do maior nível que a equipe alcançou (a menor, enquanto a equipe estiver abaixo de todas) e, depois de cada turno, sobe para uma configuração superior assim que a equipe a alcança. Se o jogador elevou a ficha além da sua configuração, o Engine a mantém como está, e nada reduz um nível. A vida, as reservas e as condições são mantidas separadas da configuração, então elas são preservadas ao subir de nível. Distribua uma configuração para cada nível em que o companheiro deve ser jogável.
- A história os incorpora e os dispensa com as ações `recruit` e `dismiss`. O Game Master recebe quem são os companheiros, onde estão e o que oferecem, e só pode incorporar essas pessoas (um `[party_change]` nomeando qualquer outra é recusado); os personagens da própria biblioteca do jogador ainda podem entrar.
- Um companheiro entra como qualquer recruta: aparece na lista da equipe, traz o card e a ficha e luta no combate tático. Numa partida com um conjunto de regras para o qual não tem ficha, entra com uma em branco.

Um arquivo de pessoas com companheiros exige 1.347; sem eles, 1.346. Uma história que recruta ou dispensa alguém exige 1.347, e cada pessoa que ela nomeia precisa ser um companheiro no arquivo de pessoas do pacote.

#### Capability API 1.350: verificar um pacote antes de exportar

Um aplicativo de criação (Pixelforge) pode pedir ao Engine que verifique um pacote de mapas inteiro antes de exportar o pacote, exatamente como um instalado é lido, sem instalá-lo:

```
POST /api/game/experience/check
{ "mapPack": { ...the manifest's gameSurface.mapPack block },
  "files": { "map/valley.worldkit.json": { ...parsed JSON }, ... },
  "assets": [{ "path": "people/maud.png", "bytes": 48213 }, { "path": "music/valley.ogg", "bytes": 3100000 }] }
```

`files` contém cada arquivo JSON nomeado pelo bloco (kit, mundos, tiles, pacotes de criaturas, pessoas), já analisado; `assets` lista os outros recursos do pacote (imagens, áudio) por caminho e tamanho. A resposta é `{ "ok": true | false, "minor": <n>, "issues": [{ "path": "...", "message": "..." }] }`: `minor` é a versão secundária da Capability API (1.`minor`) que o pacote exige, e `issues` nomeia cada problema pela chave do bloco (`mapPack.music.default`) ou pelo arquivo em que está. As regras do próprio manifesto (recursos declarados, IDs de faixas, tamanhos de áudio) são todas informadas; as verificações dos arquivos param no primeiro problema, como numa instalação.

#### Capability API 1.351: estações mantidas

A história de um mundo pode manter lugares numa estação independentemente da data (`seasons` e a ação `season`: veja [escrever roteiros de história](writing-story-scripts.md#seasons)), e os campos de batalha de um mundo podem ser pintados com estações (linhas `seasons` e `seasonKeys`). Um pacote de mapas com qualquer um desses recursos exige 1.351. O overworld retorna essas estações fixas como `seasons` (ID de lugar para estação, `*` para o mundo inteiro) de `GET /api/game/:chatId/overworld`; um campo de batalha criado traz as estações iniciais dos seus tiles como `seasons`, indexadas por `"x,y"`.

<a id="capability-api-1355-ruleset-overlays"></a>

#### Capability API 1.355: sobreposições de conjuntos de regras

O pacote de mapas de uma Experience pode acrescentar conteúdo aos conjuntos de regras usados pelas suas partidas enquanto a Experience está ligada: criaturas, condições e itens próprios, que não cabe ao pacote do conjunto de regras distribuir.

```json
"mapPack": { "kit": "...", "rulesets": [{ "ruleset": "5e-2014", "overlay": "rules/5e.overlay.json" },
                                        { "ruleset": "dnd5e", "overlay": "rules/dnd5e.overlay.json" }] }
```

Cada `.overlay.json` (declarado como recurso, como os outros arquivos do pacote) é para um conjunto de regras, pelo ID. Um conjunto de regras importado de um arquivo (`local/<id>`) ou de um repositório (`<owner>/<id>`) usa a sobreposição para o seu ID simples, a menos que o pacote também tenha uma sobreposição para o ID exato:

```json
{ "overlayVersion": 1,
  "creatureTags": [{ "id": "unreaped", "label": "Unreaped" }],
  "conditions": [{ "condition": "owed_frost_held", "effects": ["own-attacks-disadvantage"] }],
  "sheetConditions": [{ "id": "owed_frost_held", "label": "Held by the Frost" }],
  "creatures": [{ "id": "the-owed", "label": "The Owed", "creature": { ... } }],
  "catalogs": { "magic_items": [{ "id": "lantern-of-dusk", ... }] } }
```

`creatureTags` é acrescentado a `combat.creatureTypes.tags` do conjunto de regras, `conditions` a `combat.conditions`, `sheetConditions` a `sheet.live.conditions`, `creatures` ao catálogo `creatures` e cada lista de `catalogs` ao catálogo daquele ID. Uma partida desse conjunto de regras com a Experience ligada usa o conjunto com tudo isso mesclado (lutas da história, `give`, os usos do próprio Game Master), e o conjunto de regras mesclado é validado de novo inteiro: uma sobreposição cujas entradas não se encaixam nele, ou que reutiliza um ID que o conjunto tem, é descartada inteira, e a partida usa o conjunto como era. `POST /api/game/experience/check` mescla cada sobreposição ao seu conjunto de regras conforme instalado e informa o que não se encaixa.

A partir da Capability API 1.367, uma sobreposição também pode acrescentar trilhas de ficha, `"tracks": [{ "id": "owing", "label":
"Owing", "min": 0, "max": 20, "default": 0 }]`, no formato de `sheet.live.tracks` do conjunto de regras e acrescentadas a ele: uma trilha declarada pela sobreposição aparece na ficha, é alterada por comandos de ficha e pode ser marcada por Held Ground de uma história ou pela regra de luz de um tabuleiro. Um pacote com uma sobreposição que acrescenta trilhas exige 1.367.

#### Capability API 1.357: aparências de masmorras e descrições para o Game Master em mapas feitos à mão

Os mapas feitos à mão de uma Experience podem usar a arte de masmorras da própria Experience, além dos conjuntos de caverna, cripta, templo e estação da biblioteca, e descritos ao Game Master com palavras próprias.

```json
"mapPack": { "kit": "...", "dungeons": ["looks/corn-maze.tilepack.json", "looks/snowfield.tilepack.json"] }
```

Cada um é um pacote de tiles de imagem (`tilePackVersion` 2) disposto como um conjunto de masmorra: `dn_floor`, `dn_wall`, `dn_liquid`, `dn_prop0` a `dn_prop7` (`dn_liquid` pode ter peças de borda, como num conjunto da biblioteca). Ele precisa desenhar pelo menos `dn_floor` e `dn_wall`; os demais usam cores simples como alternativa. Um mapa manual (`edits.maps`) cujo `pack` é um dos IDs deles é desenhado com ele, antes de qualquer pacote da biblioteca com esse ID. Nenhum par pode compartilhar um ID.

Um mapa manual também pode trazer sua própria descrição para o Game Master:

```json
"words": { "floor": "stubbled earth", "wall": "walls of standing corn", "liquid": "a ditch of rainwater",
           "props": ["a scarecrow", null, "a corn-dolly shrine"] }
```

`props` tem uma entrada por espaço de objeto de cenário, de 0 a 7 (`null` para um espaço sem descrição). O Game Master então recebe esta descrição do mapa: "A place made by hand (stubbled earth, walls of standing corn), with a ditch of rainwater in it;
in it: a scarecrow (2), a corn-dolly shrine", em vez de apenas saber que foi feito à mão. Ambos exigem uma Experience que declare 1.357.

<a id="capability-api-1359-items-that-cost-a-story-number"></a>

#### Capability API 1.359: itens que custam um número da história

Uma sobreposição pode nomear itens cujo uso gasta (ou acrescenta a) um dos sinalizadores numéricos de história da Experience:

```json
{
  "overlayVersion": 1,
  "storyUses": [{ "item": "magic_items/jar-of-someone-elses-death", "flag": "debts_settled", "add": -2, "atLeast": 2 }]
}
```

`item` é `catalog/entry` do conjunto de regras mesclado (os itens da própria sobreposição contam), nomeado uma única vez. Numa luta, usar esse item (o item da ficha do combatente que age) é recusado enquanto o sinalizador, considerando os gastos ainda não registrados, estiver abaixo de `atLeast`: "Jar of Someone Else's Death needs 2 Debts Settled; the party has 1." Um uso aceito pela luta fica guardado com a partida, e o próximo turno de história o registra uma vez (`spend="<id>"`, pelo Engine), dentro de `min` e `max` do sinalizador, e informa ao Game Master o custo. Cada sinalizador precisa ser um sinalizador numérico de uma das histórias do pacote. Um pacote de mapas com `storyUses` exige 1.359.

#### Capability API 1.360: equipes com mais de seis e companheiros que nunca lutam

As variantes de uma luta de história podem ser para equipes com mais de seis membros ou sem limite superior (`"party": { "min": 7 }`), e uma condição de história pode perguntar o tamanho da equipe (`{ "partySize": { "is": ">=", "value": 7 } }`; veja [escrever roteiros de história](writing-story-scripts.md#conditions)).

Um companheiro do arquivo de pessoas pode nunca lutar:

```json
{ "person": "p3-7", "companion": { "role": "Keeps the ledger", "noncombatant": true, "sheets": { ... } } }
```

Ele viaja com a equipe e é descrito ao Game Master como alguém que nunca luta, mas não é contado no tamanho da equipe (para variantes de luta e condições `partySize`) nem colocado nas suas lutas. Um arquivo de pessoas com um desses companheiros exige 1.360.

### Capability API 1.372: valores de configuração do GM

`contributions.gameSurface.setup.defaults` define o que é preenchido ao escolher a Experience no assistente de Game. A aba Experience do Pixelforge o escreve. Toda chave é opcional, e o jogador ainda pode alterar cada valor:

```json
"setup": {
  "defaults": {
    "name": "The Held Autumn",
    "genre": ["Fantasy"],
    "setting": "Sallowmarch, a valley where nothing has died for forty years.",
    "tone": ["Whimsical", "Dark"],
    "difficulty": "Normal",
    "rating": "sfw",
    "language": "English",
    "combatStyle": "tactical",
    "playerGoals": "Find out why the year will not turn.",
    "preferences": "Quiet dread over gore.",
    "gameSpecialInstructions": "Keep the valley's names.",
    "artStylePrompt": "Muted autumn watercolour.",
    "intro": { "mode": "defined", "text": "The leaves have not fallen in nine years.", "locked": true }
  }
}
```

- `name`: no máximo 100 caracteres.
- `genre` e `tone`: de 1 a 12 nomes cada, com no máximo 60 caracteres, sem vírgulas. Unida, cada lista fica dentro de 200 caracteres.
- `difficulty`: `Casual`, `Normal`, `Hard` ou `Brutal`.
- `rating`: `sfw` ou `nsfw`.
- `combatStyle`: `classic`, `tactical` ou `narrated` (1.878).
- Limites de texto: `setting` 4.000 caracteres, `language` 100, `playerGoals` e `preferences` 2.000, `gameSpecialInstructions` 2.000, `artStylePrompt` 500.

`intro` é a mensagem de introdução do Game Master (1.339), com as mesmas regras do `intro` de um roteiro de história (veja [Escrever roteiros de história](writing-story-scripts.md#the-intro-message)). É o único valor que fica travado. Uma introdução travada aparece como somente leitura no assistente, e a partida começa com ela independentemente do que a configuração envie. A partida mantém a introdução como era quando começou (`chat.metadata.gameExperienceIntro`). Ela tem prioridade sobre o `intro` da própria história. A importação de um arquivo de configuração mantém os próprios valores, e desligar a Experience deixa os valores preenchidos como estão.

### Capability API 1.373: arquivos de Experience

Uma Experience que contém apenas imagens, música e dados pode ser compartilhada como um único arquivo `<id>.experience.json` em vez de um zip de pacote. Os jogadores a importam na seção Experiences do assistente de Game com **Import an experience file** (importar um arquivo de Experience); ela não exige um catálogo de agentes.

O manifesto dela tem `"kind": ["experience"]` e nada mais em `kind`, exige `capabilityApi` 1.373 ou mais recente e não contém código: `entrypoints` é `{}`, `permissions` está vazio, não há `restartRequired` nem `prepareBeforeStart`, e `contributions.slots` é exatamente `["game-surface"]`. Cada arquivo em `files` é `.png`, `.jpg`, `.jpeg`, `.gif`, `.webp`, `.ogg`, `.mp3`, `.wav` ou `.json`. O pacote não desenha uma superfície de jogo própria; a Experience funciona por meio das suas contribuições `gameSurface` (configuração, mapas, mundos, pacotes de criaturas, música).

O arquivo é JSON com as chaves nesta ordem:

```json
{"format":"marinara-experience","version":1,
"manifest":{ ... },
"files":{
"art/portrait.png":"iVBORw0KGgo...",
"music/theme.ogg":"T2dnUwAC..."
}}
```

- `manifest` é o manifesto de pacote descrito acima, com no máximo 1 MB, e vem antes de qualquer arquivo.
- `files` mapeia cada caminho em `files` do manifesto para os seus bytes em base64 padrão (preenchimento só no final, sem espaços em branco nem quebras de linha dentro dele). Cada arquivo listado aparece exatamente uma vez, e nenhum outro aparece.
- Os caminhos são escritos sem escapes, então um caminho com aspas, barra invertida, caractere de controle ou um substituto Unicode isolado é recusado.

Antes de enviar qualquer coisa, o assistente lê só o início do arquivo, até o fim do manifesto, e mostra uma revisão: nome, versão e descrição, o tamanho da importação, quanto dele é imagens, música e dados, e Import (importar) e Don't import (não importar). Import envia o arquivo para `POST /api/capability-packages/experience-file` (tipo de conteúdo `application/vnd.marinara.experience+json`). O servidor o lê à medida que chega, escreve cada arquivo numa pasta temporária e verifica o tamanho e o `sha256` contra o manifesto. Um arquivo que não corresponde, um arquivo ausente ou extra, um arquivo cortado ou uma versão mais antiga que a instalada é recusado, e nada do que foi escrito é mantido.

O conteúdo de cada arquivo precisa corresponder à sua extensão. As imagens passam pela verificação de assinatura usada nas importações de cards de personagem (`isAllowedImageBuffer`) e precisam ser do tipo indicado pela extensão, então uma página ou um SVG chamado `.png` é recusado. Elas são armazenadas sem os metadados: PNG mantém só os blocos que o desenham (sem `tEXt`, `zTXt`, `iTXt`, `eXIf` nem `iCCP`), JPEG remove os segmentos APP, exceto JFIF e Adobe, e os comentários (então a orientação EXIF não é mantida), GIF remove comentários, texto simples e extensões de aplicativo, exceto a contagem de repetições, e WebP remove os blocos EXIF, XMP e ICC. A música precisa ser Ogg Vorbis ou Opus bem formado (com o checksum de cada página verificado; os comentários e a capa são esvaziados no próprio lugar), MP3 (com as tags ID3 e APE removidas) ou WAV (só os blocos `fmt `, `fact` e `data` são mantidos). Arquivos de dados precisam ser JSON UTF-8. Tudo depois do fim de uma imagem ou som é descartado. O manifesto instalado registra os tamanhos e hashes dos arquivos armazenados. Uma versão mais recente substitui a instalada, como uma atualização de catálogo. Um arquivo de Experience não pode substituir um pacote de outro tipo com o mesmo ID.

Uma Experience nunca é aceita como zip de pacote. Um catálogo de agentes só lista uma com uma URL de artefato terminada em `.experience.json`. O Engine instala esse arquivo pelo mesmo leitor, com as mesmas verificações e remoção de metadados, e o recusa se o manifesto não for o listado no catálogo. Uma entrada de catálogo que é uma Experience (`kind` `experience`, ou o espaço `game-surface`) com qualquer outro artefato é recusada antes de qualquer download, e a instalação do catálogo na primeira inicialização ignora Experiences. Experiences já instaladas continuam funcionando.

O Pixelforge 0.45.0 exporta uma Experience como esse arquivo e só abre arquivos de Experience.

### Capability API 1.18: manter a configuração de Experience no assistente de Game

Um pacote `game-surface` pode declarar `contributions.gameSurface.setup` com a versão 2 do esquema e Capability API 1.18. O Engine mantém as sete etapas habituais de configuração, incluindo **Party** (grupo), objetivos, modelos e lorebooks. Apenas jogos novos oferecem Experiences; reabrir a configuração de um jogo existente preserva sua Experience e a configuração do pacote. Pacotes sem essa declaração mantêm o diálogo de configuração anterior.

```json
{
  "setup": {
    "seed": { "key": "seed", "label": "World seed" },
    "config": { "generate": true, "packWanted": true },
    "requires": { "enableCustomWidgets": false }
  }
}
```

Os três campos são opcionais. A semente declarada aparece abaixo da Experience selecionada com o botão **Randomize** (sortear). Uma entrada vazia ou sem valor numérico finito bloqueia **Start** (iniciar). O host grava a semente numérica e as constantes declaradas em `experienceConfig`; `config` não pode conter a chave da semente. As constantes devem ocupar no máximo 8.000 caracteres após a serialização. O rótulo da semente é texto de exibição escrito pelo pacote; omita-o para usar o rótulo localizado do Engine.

Um requisito declarado de widgets é imposto enquanto a Experience está ativa. O host define o controle com o valor declarado, bloqueia-o e explica qual Experience o definiu. A importação de um arquivo de configuração não pode substituir o valor declarado. A escolha anterior do jogador é mantida e restaurada assim que a Experience é desativada. Os controles de configuração de mapas espaciais ficam ocultos para essas Experiences, portanto nenhum rascunho, modelo ou criador de mapas separado é iniciado.

A etapa **Lorebooks** (lorebooks) permite selecionar até 100 entradas individuais habilitadas, incluindo entradas de livros não anexados. Livros e entradas desabilitados e exclusões do chat são respeitados. Esses IDs são enviados em `GameSetupConfig.activeLorebookEntryIds`. Em `/game/setup`, são entradas forçadas adicionais: ignoram as rolagens de probabilidade, mas mantêm os limites habituais de tokens. O lore global, vinculado a personagens e anexado continua participando da varredura normal. Os pacotes podem ler os mesmos IDs selecionados na configuração para sua própria solicitação de geração do mundo.

A importação de um arquivo de configuração restaura uma Experience instalada e compatível e sua semente numérica válida, mas descarta configurações arbitrárias do pacote. O manifesto atual fornece as constantes novamente. Se o arquivo não tiver uma semente de Experience utilizável, a semente aleatória já preenchida é mantida. Jogos existentes ignoram importações de Experience com uma explicação. Os snapshots de criação preservam o nome da Experience e a semente para o resumo da configuração.

Use a declaração existente de prontidão para inicialização de forma independente quando o mundo precisar estar preparado antes do primeiro turno. Declare API 1.18 como mínimo do pacote; hosts anteriores não conseguem interpretar essa declaração de configuração.

### Capability API 1.71: ler as mensagens como os agentes as leem

No Roleplay, uma mensagem pode trazer sussurros que não fazem parte do seu `content`. Todos os agentes que o Engine executa leem esses sussurros, e agora um pacote que lê o chat por conta própria pode ler o mesmo texto. Cada registro de `persistence.listMessages(chatId)` recebe `agentContent`: a mensagem como os agentes do Engine a leem. Cada sussurro fica no seu lugar, marcado como `[Private whisper to <name>: …]`, e uma mensagem que é só um sussurro é lida como os seus sussurros. Uma expressão mascarada aparece como `[mask: show="…" truth="…"]`; o jogador lê só `show`. Um documento que um personagem entrega, como uma carta, vem depois da mensagem. As notas privadas do jogador ficam de fora.

`agentContent` só existe em chats de Roleplay. Ele falta nos outros modos e em uma sala multijogador hospedada, onde todos veem o que os agentes escrevem. `content` nunca muda: continua sendo o texto público. `extra` também não muda: são os dados salvos da mensagem, com todos os sussurros, em todos os modos. Nunca mostre um texto montado a partir dele a jogadores ou personagens a quem um sussurro não se destinava, e nunca mostre a verdade de uma máscara.

```ts
const messages = await api.runtime.persistence.listMessages(chatId);
const history = messages.map((message) => message.agentContent ?? message.content);
```

Motores antigos deixam o campo de fora, então um pacote que lê `agentContent ?? content` não precisa declarar 1.71. Ele precisa da permissão `chat-read`, como `listMessages`. Sussurros são privados: tudo o que um pacote escreve a partir deles, como uma nota ou uma memória, pode chegar a personagens a quem o sussurro não se destinava.

### Capability API 1.68: gerar embeddings de consultas de busca como consultas

`embeddings.embed(texts, signal?, inputType?)` aceita um terceiro argumento: passe `"query"` para textos de busca, como uma consulta de recuperação. Os textos usam `"document"` por padrão. Alguns modelos de embedding esperam um prefixo nas consultas, e alguns também nos documentos: e5 e nomic-embed-text usam um de cada, e o Snowflake Arctic Embed v2 prefixa apenas as consultas. O Engine acrescenta o prefixo certo. A recuperação fica mais fraca quando o embedding de uma consulta é gerado como documento. Outros modelos, incluindo o gerador MiniLM integrado, não recebem prefixo em nenhum dos casos. O tipo de entrada não muda o `spaceId`, então os vetores salvos continuam comparáveis e nenhum vetor precisa ser recalculado.

```ts
const embeddings = await api.runtime.resolveEmbeddings();
const [queryVector] = (await embeddings.embed([query], signal, "query")) ?? [];
const memoryVectors = await embeddings.embed(memoryTexts, signal); // documents
```

Um motor antigo ignora o terceiro argumento, então o pacote sempre pode passá-lo e não precisa declarar 1.68. Passe o tipo de entrada como terceiro argumento, nunca em um objeto de opções: um motor antigo repassa o segundo argumento diretamente ao provedor como sinal de cancelamento.

### Capability API 1.67: abrir um personagem no editor

A visão do navegador ganha `openCharacter(characterId, { tab })`. Ela abre o editor de personagens, na aba indicada quando houver uma, para que um pacote leve o usuário a um campo do card que ele lê. Engines antigos não têm esse método: verifique se `openCharacter` existe antes de mostrar o link.

Desde a #9191, `tab` também aceita uma seção dentro de uma aba: `character-sheet`, `image-instructions`, `sprites` ou `gallery`, todas na aba **Images** (imagens). `sprites` e `gallery` eram abas, então links antigos continuam funcionando. As instruções para selfies do personagem (`conversationImageInstructions`) passaram de `convo` para `image-instructions`. Uma versão do Engine anterior à #9191 não reconhece esse ID e abre o editor no topo.

```ts
if (typeof props.openCharacter === "function") props.openCharacter(characterId, { tab: "image-instructions" });
```

### Capability API 1.66: cenas a partir de threads de pacotes

Uma cena de roleplay normalmente se ramifica a partir de uma Conversation (`/scene`). Um pacote com a nova permissão `scenes` pode deixar que as próprias threads dele, como uma thread de mensagens diretas, sejam a origem. A cena é um chat de cena comum: o mesmo planejador, a mesma caixa de diálogo de preferências do prompt, as mesmas instruções de cena, os mesmos controles End scene, Discard e Convert e a mesma memória do personagem quando ela termina. O pacote cuida do lado da thread: o que o planejador lê, a trava enquanto a cena roda e o que acontece com o resumo.

```ts
export async function activate({ api }) {
  api.registerSceneOrigin({
    // Planning context, or null when the thread no longer exists.
    getContext: async (threadId) => ({
      characterIds: [creatorCharacterId],
      personaId,
      connectionId: null, // the Engine's default connection
      transcript: [{ speaker: "Mina", content: "Come to my shoot tonight?" }],
      notes: "Stage persona, limits and anything else the scene writer must respect.",
    }),
    // Lock the thread. Return false when it already has an active scene.
    claim: async (threadId, { sceneChatId, characterIds }) => lockThread(threadId, sceneChatId),
    // Unlock and receive the outcome.
    release: async (threadId, end) => {
      if (!(await holdsLock(threadId, end.sceneChatId))) return;
      if (end.kind === "concluded") await saveRecap(threadId, end.summary);
      await unlockThread(threadId);
    },
  });
}
```

A visualização do navegador (`home-browser-tab`) recebe estas propriedades:

- `startScene({ originId, prompt?, planHint?, plan?, data?, initiatorCharacterId?, initiatorName? })` abre a caixa de diálogo de preferências do prompt da cena, planeja e cria a cena e abre o chat dela. Passe `plan` (um `SceneFullPlan`: nome, descrição, cenário oculto, primeira mensagem, prompt de sistema da cena, classificação, histórico do relacionamento, guia de participação, plano de fundo, elenco) para você mesmo escrever a cena; a caixa de diálogo e o planejador do Engine são pulados e a cena é criada exatamente como planejada. Resolve para `{ chatId }`, ou `null` quando o usuário cancela ou a criação falha (o usuário vê o motivo). O auxiliar sempre usa o próprio ID do pacote. O auxiliar serve por conveniência e não é uma barreira de segurança: as rotas de cena aceitam qualquer ID de pacote, então `getContext` deve devolver só o que o jogador já poderia ver naquela thread.
- `openChat(chatId)` vai para um chat, para um botão "Go to scene" em uma thread travada.
- `focusSceneOriginId` é a thread a mostrar quando o usuário volta de uma cena (Back, End scene, Discard). Chame `onFocusSceneOriginHandled()` depois de mostrá-la.

Regras que vale a pena conhecer:

- `data` são as configurações próprias desta cena, um objeto JSON simples de no máximo 4.000 caracteres. O Engine o guarda com a cena e o passa para `claim(originId, { sceneChatId, characterIds, data })` e para `release` como `end.data`, então cada cena pode decidir por si: `claim` pode admitir uma cena sem travar (devolva `true` e não guarde nada), e `release` pode destravar sem receber o resumo, ou recebê-lo com o alcance que a cena pediu.
- Só `getContext` é obrigatório. Um pacote que só quer iniciar cenas deixa de fora `claim` e `release`: nada é travado, qualquer número de cenas pode rodar a partir da mesma origem e nada é entregue quando elas terminam (**Back** ainda volta para o pacote). Deixe de fora só `release` para travar sem saber o resultado, ou só `claim` para saber os resultados sem trava.
- Um provedor por pacote; registrar de novo o substitui, e desativar o remove.
- `characterIds` precisam ser personagens do Engine; IDs desconhecidos são descartados, e um contexto sem nenhum personagem conhecido é recusado. Um `personaId` desconhecido é tratado como nenhum. `notes` é entregue ao planejador e, com a transcrição, ao escritor da cena como contexto oculto. Não há um limite fixo de tamanho, e o texto só é encurtado quando não cabe na janela de contexto do modelo.
- `claim` roda depois que o chat de cena existe. `false` o descarta com um 409; uma exceção o descarta com um 503. `getContext`, `claim` e `release` têm 8 segundos cada: um `getContext` ou `claim` atrasado conta como falha (503, o chat de cena é removido), e um `release` atrasado é registrado e descartado.
- `release` recebe `concluded` (com `summary`, `description`, `scenario`, `rating` e o elenco), `abandoned`, `deleted` ou `converted`. Ele precisa ser idempotente e precisa ignorar uma cena que não detém a trava. Um release que lança uma exceção, ou que chega enquanto o pacote está inativo, é registrado e descartado: o chat de cena continua encerrado de qualquer jeito, então reconcilie uma trava obsoleta lendo o chat de cena com `chat-read`. Os metadados dele têm `sceneStatus`, e uma cena concluída também tem `sceneSummary`.
- O Engine não escreve nada em uma Conversation para uma origem de pacote. A memória do personagem é guardada na conclusão exatamente como em uma cena de Conversation.

`scenes` é recusado em um manifesto que declara uma `capabilityApi` anterior à 1.66.

<a id="capability-api-1376-home-browser-fullscreen"></a>

### Capability API 1.376: tela cheia do navegador de Home

Uma visualização `home-browser-tab` recebe `capabilityProps.browserFullscreen`:

- `active`: indica se este pacote ocupa toda a área de conteúdo do navegador de Home no momento.
- `setActive(boolean)`: entra ou sai da tela cheia para este pacote ativo.
- `enterLabel` e `exitLabel`: rótulos de acessibilidade traduzidos para o botão.

É uma tela cheia dentro do aplicativo: as abas, a barra de endereços e os favoritos de Home ficam ocultos, enquanto a barra superior do Engine continua disponível. Ela não chama a API Fullscreen do navegador nem exige suporte a tela cheia no navegador. O estado é temporário e é redefinido ao sair do pacote ou de Home. Mantenha um botão de saída em todas as telas do pacote e use `aria-pressed` para representar `active`. Atualizações das propriedades devem atualizar o botão sem substituir formulários inacabados. Pacotes que dependem desse controle declaram Capability API 1.376 ou mais recente; os antigos podem manter seus layouts atuais.

<a id="capability-api-1814-cache-the-stable-part-of-a-package-prompt"></a>

### Capability API 1.814: guardar em cache a parte estável do prompt de um pacote

Um pacote que escreve com `api.runtime.languageModels` pode marcar onde termina a parte do prompt que é igual em todas as chamadas: defina `cacheBreakpoint: true` em uma mensagem passada para `chatComplete`. O prompt até essa mensagem, inclusive, fica em cache, então as chamadas seguintes que começam com o mesmo texto pagam menos por ele. Coloque primeiro as instruções, as fichas de personagem e a história até aqui, mantenha esse conteúdo idêntico byte a byte de uma chamada para outra e coloque o que muda depois da mensagem marcada.

A chamada segue a configuração **Enable prompt caching** (ativar o cache de prompt) da conexão, como qualquer outra chamada nessa conexão (1.840). Com ela desligada, o Engine não pede cache nenhum e ignora o marcador, embora os provedores que guardam em cache por conta própria, inclusive o Claude (Subscription), continuem fazendo isso. Com ela ligada:

- Anthropic: o Engine coloca um ponto de interrupção de cache em cada mensagem marcada, inclusive nas mensagens de sistema, e não acrescenta nenhum por conta própria. Uma chamada sem mensagem marcada fica em cache nos pontos em que a conexão guarda em cache: a última mensagem de sistema e a mensagem indicada por **Cache depth** (profundidade do cache). O cache dura 5 minutos, ou 1 hora (veja 1.815). Uma escrita no cache custa mais que o preço de entrada, uma única vez, e uma leitura custa uma fração dele; os valores exatos dependem do modelo, então veja os preços dos modelos da Anthropic. A Anthropic aceita no máximo quatro pontos de interrupção: com mais mensagens marcadas, valem as quatro últimas. Uma mensagem marcada sem texto marca, em vez disso, a mensagem anterior a ela. Um prefixo mais curto que o mínimo do modelo não fica em cache e custa o normal.
- OpenAI, Gemini, xAI e DeepSeek guardam prefixos idênticos em cache por conta própria: o marcador não muda nada.
- O OpenRouter não aceita o marcador: a chamada fica em cache nos pontos em que a conexão guarda em cache. Os endpoints personalizados compatíveis com OpenAI ignoram o marcador.
- Claude (Subscription): o Agent SDK guarda em cache por conta própria e o marcador não é enviado.

`usage` informa `cachedPromptTokens` (lidos do cache) e `cacheWritePromptTokens` (escritos nele) quando o provedor os informa. `promptTokens` continua contado do jeito do provedor. Na Anthropic e no Claude (Subscription), ele é só a entrada que não foi lida do cache nem escrita nele, então o prompt inteiro é `promptTokens + cachedPromptTokens + cacheWritePromptTokens`, e `promptTokens` cai para o trecho final sem cache assim que uma chamada fica em cache. As rotas compatíveis com OpenAI (inclusive o OpenRouter) e o Gemini já contam os tokens em cache em `promptTokens`, então somá-los de novo conta esses tokens duas vezes.

Engines mais antigos ignoram o campo, então um pacote sempre pode defini-lo. Declare 1.814 quando o pacote depender do cache ou do uso do cache.

```ts
const model = await api.runtime.languageModels.resolveForRequest({ connectionId });
const result = await model.chatComplete([
  // Marking the instructions too keeps them read from the cache when the story so far changes.
  { role: "system", content: instructions, cacheBreakpoint: true },
  { role: "system", content: storySoFar, cacheBreakpoint: true },
  { role: "user", content: nextTurn },
]);
const cacheRead = result.usage?.cachedPromptTokens ?? 0;
```

<a id="capability-api-1815-choose-how-long-a-package-prompt-stays-cached"></a>

### Capability API 1.815: escolher por quanto tempo o prompt de um pacote fica em cache

`chatComplete` aceita `cacheTtl: "5m" | "1h"`: por quanto tempo o prompt da chamada fica em cache na Anthropic e no Claude acessado pelo OpenRouter. Quando a configuração **Extended token caching (1 hour)** (cache de tokens estendido: 1 hora) da conexão está ligada, o cache dura uma hora, seja qual for o pedido da chamada (1.840). Quando ela está desligada, `"1h"` pede uma hora, e `"5m"` ou omitir o valor dá 5 minutos. Peça `"1h"` quando o mesmo prefixo voltar com mais de cinco minutos de intervalo, por exemplo o contexto de uma história que cada cena reutiliza enquanto o jogador lê. Uma escrita de cache de 1 hora custa mais que uma de 5 minutos, então só compensa quando o prefixo é lido de novo dentro dessa hora.

Em uma conexão com a configuração **Enable prompt caching** desligada, a opção não muda nada, já que nada fica em cache. Os provedores que guardam em cache por conta própria (OpenAI, Gemini, xAI, DeepSeek) a ignoram. O Claude (Subscription) guarda em cache de qualquer jeito: `"1h"` ou o cache de 1 hora da conexão pede uma hora ao Agent SDK, `"5m"` pede 5 minutos e, sem `cacheTtl`, vale o padrão do Claude para a conta, como nos chats dele.

Engines mais antigos ignoram a opção, então um pacote sempre pode passá-la. Declare 1.815 quando o pacote depender dela.

<a id="capability-api-1851-help-icon"></a>

### Capability API 1.851: ícone de ajuda

`__MARINARA_HOST__.components.HelpTooltip` é o ícone de ajuda `?` compartilhado do Engine: passe `text` (e, opcionalmente, `label`, `ariaLabel`, `side`, `wide` ou `icon: "info"`). Ele aparece ao passar o cursor ou tocar, e abrir um fecha qualquer outro. Verifique se existe antes de usar; não exige permissão.

### Capability API 1.859: menu de contexto do botão direito

`__MARINARA_HOST__.components.ContextMenu` é o menu compartilhado do Engine que abre com o botão direito e fica ancorado em um ponto: passe `x`, `y`, `items` (cada um `{ label, onSelect, icon?, disabled?, destructive?, hint?, checked?, toggle?, dividerBefore? }`) e `onClose`, além dos opcionais `align`, `side`, `autoFocus`, `destructiveTone`, `zIndex`, `catchOutside` ou `targetDocument` para janelas destacadas. Verifique se existe antes de usar; não exige permissão.

<a id="capability-api-1850-runtime-lorebook-placement-and-grouping"></a>

### Capability API 1.850: posicionamento e agrupamento de lorebooks em tempo de execução

`api.registerLorebookProvider(handler, { timeoutMs })` permite que um pacote retorne entradas de lorebook para o Engine posicionar. O argumento de opções é opcional. Exige as permissões `prompt-context` e `chat-read` (o manipulador recebe o texto das mensagens em `scanMessages`) e uma reivindicação de `registerLorebookClaims` para o chat atual. Verifique se o método opcional existe, ou declare a Capability API 1.850 quando o pacote depender dele. O registro retorna uma função de limpeza; a desativação remove o provedor e recusa registros vindos da ativação encerrada.

O manipulador recebe `(request, context)` e retorna `{ entries, handledLorebookIds?, diagnostics? }`. `request` contém `chatId`, `chatMeta`, `characterIds`, `personaId`, `activeLorebookIds`, `excludedLorebookIds`, `scanMessages`, `presetOutletNames`, `previewOnly` e `generationTriggers`. Aqui, as exclusões contêm as exclusões do usuário e do host, sem as reivindicações de pacotes. `presetOutletNames` lista os nomes únicos e sem espaços nas pontas vindos de macros `{{outlet::name}}` em seções ativadas do preset; seções e grupos desativados ficam de fora. Os nomes continuam diferenciando maiúsculas de minúsculas. `context` identifica o pacote e a versão e carrega o contexto de capacidades de quem chamou. Cada provedor recebe a própria cópia de `request`, incluindo arrays e `chatMeta`, para que alterá-la não afete nem a varredura do Engine nem outro provedor; as listas de reivindicações e o restante do estado de varredura do host não fazem parte dela. `request.mode` é o modo autoritativo do chat, com prioridade sobre `chatMeta.chatMode` e `chatMeta.mode`. `regenerateMessageId` identifica a mensagem que um swipe substitui e é sempre `null` (nunca `undefined`) quando não há nenhuma: uma resposta nova, ou uma varredura sem resposta alguma, como a prévia do editor de presets. `currentLocation` é null quando não há um mapa pertencente ao modo atual; caso contrário, contém `{ locationId, path, lorebookEntryIds }` do local resolvido do World Maps. As prévias executam o mesmo provedor com `previewOnly: true`; o manipulador deve retornar suas escolhas sem registrar estado. Os provedores não rodam em salas multijogador hospedadas nem para listas exatas de entradas escolhidas pelo jogador. O Peek prompt de um chat de Conversation não executa provedores de lorebook (não passa varredura de provedor), então o conteúdo do provedor aparece na geração, mas não ali.

Cada contribuição exige `lorebookId`, que precisa estar reivindicado pelo pacote que a retorna. O Engine avisa e descarta contribuições não reivindicadas. Com `entryId`, o Engine resolve a entrada salva habilitada e verifica se ela pertence àquele lorebook. Livros, entradas e pastas ancestrais desativados, agentes de origem excluídos e exclusões do usuário continuam prevalecendo. Sem `entryId`, forneça `content`; `id` e `name` são opcionais, e o Engine aplica o namespace do pacote ao id inline. Contribuições inline também exigem um livro existente, habilitado e reivindicado, e respeitam as exclusões do usuário e de origem. Todas as contribuições respeitam o escopo de chat do livro. Entradas salvas com swipes ausentes ou inativos na mensagem de origem ficam excluídas.

| Campo de entrada | Comportamento |
| --- | --- |
| `content` | Substitui o template bruto de uma entrada inline ou salva. Se omitido, usa o conteúdo salvo. O Engine expande includes e resolve macros antes do posicionamento. |
| `position` | `before`, `after`, `depth` ou `outlet`. Usa por padrão a posição salva, ou `before` para entradas inline. |
| `depth`, `role` | Usam por padrão os valores salvos, ou profundidade `4` e papel `system`. Os papéis são `system`, `user` e `assistant`. |
| `outletName` | Destino de outlet nomeado. Usa por padrão o nome salvo. Um outlet sem nome não tem destino de injeção. |
| `order` | Intercala com as entradas nativas no mesmo posicionamento; usa por padrão a ordem salva ou `100`. |
| `groupTag` | Entradas visíveis adjacentes que compartilham uma tag sem espaços nas pontas e não vazia recebem um único invólucro no formato `xml`, `markdown` ou `none` do preset. Cada grupo Before, After e de outlet nomeado agrupa separadamente; grupos de profundidade também exigem a mesma profundidade e o mesmo papel. Conteúdo vazio é descartado depois das macros, então grupos vazios não emitem nada. |
| `score`, `source` | Metadados opcionais de ativação mantidos nos resultados da varredura. |

As entradas de provedor são deduplicadas pelo id da entrada, com prioridade para o posicionamento do provedor, e mantêm as imagens salvas. Entradas salvas que têm apenas imagens continuam ativas quando o texto resolvido fica vazio. Entradas salvas de provedor usam substituições efêmeras por chat e consomem uma contagem quando incluídas em um turno ao vivo; prévias deixam as contagens regressivas intactas. Entradas inline não têm contagem regressiva persistida. Os provedores não avançam o estado nativo de sticky, cooldown ou delay e mantêm o estado existente das entradas dos livros que cobrem. As entradas de provedor não contam para o orçamento de tokens de lorebook do Engine: o pacote as escolheu e faz o próprio orçamento de recuperação.

Os provedores compartilham o prazo padrão de 2 s do prompt-context. O `timeoutMs` do registro pode estendê-lo até 5 s; um tempo limite explícito de quem chamou tem prioridade, com os mesmos limites. Uma exceção, tempo limite esgotado, um `entries` malformado que não seja um array, ou um provedor liberado ou substituído antes da sua vez ou enquanto o manipulador rodava (um resultado obsoleto é descartado), devolve apenas os livros reivindicados daquele pacote à varredura nativa. Os provedores tratam as reivindicações que a própria varredura excluiu; o resolvedor de reivindicações não é chamado de novo. A única exceção à devolução para a varredura nativa: um livro que um pacote sem provedor também reivindica continua com o contribuidor de prompt-context daquele pacote (e com o fallback de livros reivindicados se ele falhar), para que um provedor com falha não o coloque no prompt uma segunda vez. A prévia do preset não executa contribuidores nem fallback, então seleciona uma só vez as reivindicações dos pacotes que têm provedor, tanto para a exclusão quanto para o despacho: livros reivindicados por um pacote sem provedor ficam na varredura nativa dele, um provedor registrado depois da seleção não roda nessa varredura e um provedor liberado depois dela devolve os seus livros. As exclusões do usuário e do host continuam em vigor. Um `{ entries: [] }` bem-sucedido trata os livros reivindicados sem varredura de fallback. `handledLorebookIds` vale por padrão para todas as reivindicações do pacote; um subconjunto explícito deixa os outros livros reivindicados para a varredura nativa. Contribuidores de prompt-context da API 1.849 mantêm a nova varredura existente de livros reivindicados.

<a id="capability-api-1849-lorebook-management-for-packages"></a>

### Capability API 1.849: gerenciamento de lorebooks para pacotes

Para pacotes que gerenciam lorebooks por conta própria, como o Lorebook Manager: o grafo, a recuperação e o atualizador pós-turno dele.

**Leituras e gravações de entradas** em `api.runtime.resources` (todas opcionais, então verifique se existem antes de usar):

- `listLorebookSummaries(lorebookIds?)` retorna lorebooks com as entradas como resumos: `name`, `description`, `tag`, `keys`, `secondaryKeys`, `enabled`, `constant`, `locked`, `relationships` e `updatedAt`, sem conteúdo. Use para roteamento, grafos e uma passagem barata de modelo sobre muitas entradas.
- `createLorebookEntry(lorebookId, entry)` cria uma entrada e a retorna, com o id incluído.
- `updateLorebookEntry(entryId, patch)` altera apenas os campos que o patch nomeia e retorna a entrada, ou `null` para um id desconhecido. Uma entrada bloqueada é recusada, a menos que o patch apenas a desbloqueie.
- Ambas as gravações são validadas pelo esquema do editor de lorebooks (um campo malformado lança erro; um campo desconhecido é descartado) e mantêm o livro embutido de um personagem sincronizado, assim como os salvamentos do próprio editor.

**Reivindicações de lorebooks.** `api.registerLorebookClaims(resolver)` exige a permissão `prompt-context`. A cada varredura, o Engine chama `resolver({ chatId, chatMode, chatMeta })`, e os ids de lorebook que ele retorna são pulados pela própria varredura do Engine naquele chat. Um livro reivindicado fica de fora independentemente de como estiver anexado (chat, personagem, persona ou global), e o mesmo vale para as entradas `current_location` do World Maps dele. Use quando o pacote injeta esses livros por conta própria, pelo contribuidor de prompt-context, para que não sejam injetados duas vezes.

- O resolvedor deve ser síncrono e leve, então responda a partir do estado que o pacote mantém em memória (por exemplo, os vínculos de chat dele). Um resolvedor que lança erro ou retorna uma promessa não reivindica nada.
- Nada é gravado no chat. As reivindicações terminam quando o pacote é desativado ou desinstalado, e não se aplicam em salas multijogador hospedadas, onde o contexto de pacotes não roda.
- As reivindicações se aplicam às varreduras que montam o prompt (geração, o Peek prompt de um chat, novas tentativas, a varredura de teste de lorebook) e ao contexto de lorebook que os agentes leem ali. A prévia do próprio editor de presets monta o prompt diretamente e não roda contexto de pacotes, então mantém os livros reivindicados na varredura nativa dela. Um chat de Roleplay com Advanced memory ligado é a exceção: a prévia dele passa pela execução simulada, que roda contexto de pacotes e aplica reivindicações. Elas não escondem um livro de verificações de pertencimento, `{{include::}}`, gatilhos de lorebook de agentes nem de entradas que o usuário escolhe explicitamente (configuração de Game, escolhas de lorebook de Game).
- A varredura roda antes dos contribuidores, então um livro reivindicado só é injetado pelo pacote. Se o contribuidor lançar erro, atingir o tempo limite ou não estiver registrado quando o turno rodar, o Engine refaz a varredura dos livros reivindicados daquele pacote da forma como faria sem a reivindicação (palavras-chave, constantes, entradas de local atual; sem embeddings nem declarações de decisão), dentro do que a varredura do turno deixou do orçamento de tokens de lorebook, e coloca o resultado onde o texto do pacote teria ido, para que nenhum conteúdo se perca. Um livro que outro reivindicante entregou naquele turno não passa por nova varredura, nem um livro que um provedor de lorebooks da 1.850 cobriu na varredura (posicionou ou devolveu à varredura nativa). As entradas restauradas contam como do próprio turno: um turno de grupo Individual ainda descarta as limitadas a outro personagem, e as imagens delas entram. Uma exceção: uma conversa em grupo Individual que varre lorebooks por respondente não recebe nova varredura naquele turno. Ainda assim, retorne o resultado local quando uma chamada opcional de modelo falhar: o fallback é apenas uma medida de proteção.
- A seção Lorebooks do chat mostra "Handled by <package name>" em um livro reivindicado. `GET /api/chats/:id/lorebook-claims` retorna `{ claims: [{ packageId, packageName, lorebookIds }] }`.

**Prazo maior para contribuidores.** `api.registerPromptContext(contributor, { timeoutMs })` pode pedir um prazo entre o padrão de 2 s e 5 s, para um contribuidor que faz uma chamada de modelo sobre os candidatos dele. Cada segundo atrasa a resposta, então retorne um fallback local quando a chamada demorar demais e peça apenas o necessário.

**EntityRef.** As chaves de `LorebookEntry.relationships` são ids simples de entrada ou referências tipadas `<kind>:<id>` para outras coisas: `char:`, `persona:`, `book:`, `loc:`, `npc:`, `item:`, `itemdef:`, `lore:`. `@marinara-engine/shared` exporta `parseEntityRef`, `formatEntityRef`, `toRelationshipKey` (armazena entradas sem prefixo e todo o resto tipado; um id de entrada que seria lido como outra coisa, como `loc:5` ou `lore:abc`, mantém o prefixo explícito `lore:`) e `remapEntryRelationships`. Duplicar um lorebook remapeia os vínculos entre as próprias entradas dele e mantém todos os outros vínculos. Antes da 1.849, descartava vínculos de card, persona e entre livros.

<a id="capability-api-1848-host-pickers-floating-window-and-editor-deep-links"></a>

### Capability API 1.848: seletores do host, janela flutuante e links diretos para editores

`__MARINARA_HOST__.components` adiciona os seletores pesquisáveis compartilhados (`CharacterSelect`, `LorebookPickerField`, `LorebookListField`, `LorebookPickerWindow`, `PickerField`, `PickerListField`, `PickerListWindow`) e `FloatingWindow`. Os pacotes renderizados em uma visualização de detalhes do agente também recebem `onOpenCharacter(characterId)` e `onOpenPersona(personaId)` ao lado de `onOpenLorebook(lorebookId, entryId?)`, em que passar `entryId` leva diretamente àquela entrada do lorebook e a expande. Não exige permissão.

<a id="capability-api-1847-switched-off-lorebook-folders"></a>

### Capability API 1.847: pastas de lorebook desativadas

Cada registro retornado por `runtime.resources.listLorebooks()` traz `disabledFolderIds`: os IDs das pastas que estão desativadas e de todas as pastas dentro de uma delas. Durante o jogo, toda entrada cujo `folderId` esteja na lista é ignorada, seja qual for o próprio `enabled` da entrada; portanto, um pacote que monta prompts a partir de entradas de lorebook também deve ignorá-la. Engines mais antigos omitem o campo: trate uma lista ausente como nenhuma pasta desativada, ou declare 1.847.

```ts
const books = await api.runtime.resources.listLorebooks(ids);
for (const book of books) {
  const off = new Set(book.disabledFolderIds ?? []);
  const entries = book.entries.filter((entry) => !off.has((entry as { folderId?: string | null }).folderId ?? ""));
}
```

<a id="capability-api-1853-add-and-change-wardrobe-items"></a>

### Capability API 1.853: adicionar e alterar itens de guarda-roupa

Pacotes podem adicionar uma roupa ou forma ao card de um personagem ou persona e alterar um item por vez. As duas operações exigem `character-write`, entram na mesma fila dos salvamentos do card no editor e não recebem a versão do card como argumento. Versões anteriores do motor não oferecem esses métodos, então verifique se estão disponíveis. Não é possível excluir itens, pois os chats guardam os IDs.

- `wardrobe.addItem(ownerId, { name, kind, summary?, description?, tags?, triggerTags?, default? })` adiciona o item ao fim e retorna o item no formato de `list`, com o novo ID. `kind` é `"outfit"` ou `"form"`.
- `wardrobe.updateItem(ownerId, itemId, changes)` altera os campos informados e retorna o item. `null` limpa `summary`, `description`, `tags` ou `triggerTags`. O ID não muda, e `itemId` precisa ser um ID do item.
- `summary` agora também aparece em `list`: é a descrição de uma linha que Character Tracker e Persona Stats veem ao escolher roupas. Quando não há resumo, o campo fica vazio e eles leem o início de `description`. O resumo é limitado a 120 caracteres.
- `default: true` (só para roupas) torna o item a roupa padrão no lugar de qualquer outra. `false` retira o padrão. As entradas de `triggerTags` que não estiverem em `tags` são descartadas, como em `setTags`.
- Os métodos não gravam imagens nem pastas de sprites. Os campos do item que o pacote não pode ver ficam como estão, assim como os itens que a chamada não altera.
- Os dois métodos lançam um erro se o proprietário ou o item não existir, se um campo for desconhecido ou inválido, se faltar o nome ou o tipo (`addItem`), se uma forma estiver marcada como padrão ou se o guarda-roupa estiver cheio. Nada é salvo nesses casos.

### Capability API 1.846: abrir guias de pacotes pela página de um agente

Toda visualização de detalhes de um pacote instalado (`view="detail"`) recebe `onOpenDocs?: (guideId?: string) => void` em `capabilityProps`. Chame `onOpenDocs()` para abrir a janela de documentação do pacote na visão geral, ou passe o ID de um tópico registrado (como `onOpenDocs("setup")`) para abrir esse tópico diretamente. Slugs ausentes ou inválidos levam a `"overview"`. Engines mais antigos deixam `onOpenDocs` indefinido, então verifique `props.onOpenDocs?.(...)` antes de chamá-lo ou declare `1.846`.

Pacotes que usam `"header": "engine"` também mostram automaticamente o botão de livro **Ler como este agente funciona** do Engine no cabeçalho, ao lado de **Gerenciar o pacote**.

### Capability API 1.845: Forms e a roupa padrão, palavras-chave de Form

- Quando um personagem usa uma Form cuja descrição substitui Appearance, a roupa padrão do card é retirada. `wardrobe.active(ownerId, { chatId })`
  retorna então `outfit: null` sem `outfitIsDefault`, a menos que o chat tenha escolhido uma roupa para usar sobre a Form. Uma
  Form sem descrição mantém a roupa padrão em uso. Escolher a roupa padrão onde ela já seria usada informa
  `outfitIsDefault: true`.
- Forms também aceitam tags de palavra-chave: `wardrobe.list` dá a elas `triggerTags`, e `wardrobe.setTags` as mantém.
  Engines mais antigos descartam as palavras-chave em Forms.

### Capability API 1.844: o jogador do chat

O jogador de um chat pode ser um card de Personas ou um card interpretado de Characters, e um card pode mudar entre as duas
bibliotecas sem sair dos chats dele. `getChat` e `listChats` agora dão a cada chat `player`: o `id` do card e a
`library` onde ele está agora, ou `null` quando o chat não tem jogador ou o card dele não existe mais.

`personaId` continua sendo o campo armazenado de Personas. Ele fica vazio quando o usuário interpreta um card de Characters, e ainda
guarda o id de uma persona depois que esse card vai para Characters, então leia `player` para saber quem o usuário interpreta. Engines mais antigos
omitem `player`; use `personaId` como alternativa nesse caso.

```ts
const chat = await api.runtime.persistence.getChat(chatId);
const playerId = chat?.player !== undefined ? (chat.player?.id ?? null) : (chat?.personaId ?? null);
```

### Capability API 1.843: tags de palavra-chave

As tags de uma roupa podem funcionar como palavras-chave (as de uma Form também, desde a 1.845). Quando uma das duas últimas mensagens cita uma palavra-chave (palavra inteira, sem distinguir maiúsculas de minúsculas), `<current_wardrobe>` lembra ao narrador que o proprietário tem essa roupa ou Form, no máximo três por pessoa e turno. As próprias tags nunca são enviadas ao modelo.

- `wardrobe.list(ownerId)` dá a cada item `triggerTags`: as tags que são palavras-chave, um subconjunto de `tags`, vazio quando não há nenhuma (e em forms antes da 1.845). Engines mais antigos omitem o campo.
- `wardrobe.setTags(ownerId, itemId, tags, { triggerTags })` define quais tags são palavras-chave. Entradas que não estão em `tags` são descartadas. Forms as aceitam desde a 1.845. Sem `triggerTags`, as palavras-chave armazenadas continuam onde a tag delas ainda existe, então remover uma tag remove a palavra-chave dela. A chamada continua retornando as tags como armazenadas; leia `list` para obter as palavras-chave. Engines mais antigos ignoram as opções.

```ts
const { wardrobe } = context.api.runtime;
// Make "party" bring up the club outfit when the chat mentions it.
await wardrobe?.setTags(villagerId, "club", ["party", "night"], { triggerTags: ["party"] });
```

### Capability API 1.842: a roupa padrão

Um card pode marcar uma roupa como padrão: o que um chat usa enquanto não escolhe nenhuma roupa. Ela funciona como uma roupa escolhida no prompt e para imagens e sprites, mas não acrescenta um lembrete após o histórico.

- `wardrobe.list(ownerId)` marca esse item com `default: true`. Os outros itens e os Engines mais antigos omitem o campo.
- `wardrobe.active(ownerId, { chatId })` retorna a padrão como `outfit` quando o chat não escolheu nenhuma, com `outfitIsDefault: true`. Quando o chat retirou a roupa, inclusive a padrão, `outfit` é `null` e `outfitOff: true`.
- `wardrobe.setActive(ownerId, { chatId, outfitId: null })` limpa a escolha, o que coloca a padrão de volta. `setActive(ownerId, { chatId, outfitOff: true })` retira a roupa, inclusive a padrão. Passar `outfitOff` e `outfitId` juntos lança um erro. Engines mais antigos ignoram `outfitOff`, então verifique `capabilityApi` primeiro quando isso importar.

```ts
const { wardrobe } = context.api.runtime;
const now = await wardrobe?.active(villagerId, { chatId });
// Swimming: take everything off, even the usual clothes, until the scene puts something on.
if (now?.outfit) await wardrobe?.setActive(villagerId, { chatId, outfitOff: true });
```

### Capability API 1.841: tags de guarda-roupa

Itens de guarda-roupa podem ter tags, como `date`, `formal` ou `sportswear`. Os usuários as adicionam no editor de card para rotular roupas, e elas nunca são enviadas a um modelo, então um pacote pode escolher ou ordenar roupas pela tag sem uma chamada ao modelo.

- Os itens de `wardrobe.list(ownerId)` têm `tags`: um array de strings, vazio quando o item não tem nenhuma. Engines mais antigos omitem o campo.
- `wardrobe.setTags(ownerId, itemId, tags)` substitui as tags de um item e deixa o restante do card intacto. Ela retorna as tags como armazenadas: sem espaços nas pontas, no máximo 40 caracteres cada e 20 por item, com duplicatas descartadas sem distinguir maiúsculas de minúsculas (a primeira grafia fica). `[]` as limpa. A chamada entra na mesma fila dos salvamentos desse card pelo editor e não exige uma versão do card. Exige `character-write` e lança um erro para um proprietário ou item desconhecido. Engines mais antigos não têm essa função, então verifique se ela existe.

Como toda gravação de pacote em um card, uma mudança de tags pode ser sobrescrita quando o usuário salva um rascunho desse card aberto no editor antes dela; o editor envia todo o guarda-roupa. Use `setTags` em vez de `resources.updateCharacterExtensions` para tags: a segunda chamada substitui todo o valor de `wardrobe`, então qualquer item que o pacote não enviou de volta se perde.

Por exemplo, um agente de aplicativo veste dois aldeões para um encontro com uma das roupas `date` deles, e um pacote gerenciador adiciona tags uma vez a um guarda-roupa sem tags:

```ts
const { wardrobe } = context.api.runtime;
const items = (await wardrobe?.list(villagerId)) ?? [];
// Tags keep the spelling the user typed, so compare without case.
const dateOutfits = items.filter(
  (item) => item.kind === "outfit" && item.tags?.some((tag) => tag.toLowerCase() === "date"),
);
const outfit = dateOutfits[Math.floor(Math.random() * dateOutfits.length)];
if (outfit) save.villagers[villagerId].outfitId = outfit.id;

// A manager with character-write: one model run suggests tags, then each item is written alone.
for (const [itemId, tags] of Object.entries(suggestedTags)) {
  await wardrobe?.setTags?.(villagerId, itemId, tags);
}
```

<a id="capability-api-1840-package-calls-follow-the-connections-prompt-caching"></a>

### Capability API 1.840: as chamadas de pacote seguem o cache de prompt da conexão

Uma chamada de `chatComplete` por `api.runtime.languageModels` segue as configurações **Enable prompt caching**, **Cache depth** e **Extended token caching (1 hour)** da conexão, como qualquer outra chamada nessa conexão. As seções 1.814 e 1.815 explicam o que cada configuração faz com uma chamada de pacote.

Antes da 1.840, a Anthropic guardava em cache uma chamada marcada mesmo com o cache da conexão desligado, mas nunca uma sem marcação; o OpenRouter não recebia `cache_control` em uma chamada de pacote; o Claude (Subscription) só usava o cache de 1 hora da conexão nas chamadas marcadas e nunca usava `"5m"`; e `cacheTtl` prevalecia sobre o cache de 1 hora da conexão. Um pacote não precisa de nenhuma mudança. Declare 1.840 só quando ele depender desse comportamento.

### Capability API 1.839: guarda-roupa

`api.runtime.wardrobe` lê o guarda-roupa criado para um personagem ou persona. A ausência de `wardrobe` indica um Engine mais antigo. Um agente de aplicativo pode manter escolhas de roupa no próprio save sem mudar as escolhas de um chat.

- `list(ownerId)` retorna itens `{ id, name, kind, description, spriteFolder, pictures }`. `kind` é `"outfit"` ou `"form"`, `description` é a prosa do item, e `spriteFolder` é o nome da pasta vinculada ou null quando ela está desvinculada ou excluída. As imagens têm um `index` e um `label` opcional da legenda salva, nunca um caminho de armazenamento. Proprietários desconhecidos retornam uma lista vazia.
- `readPicture(ownerId, itemId, index)` retorna `{ base64, mimeType }`, ou null quando a imagem não existe mais. Essas leituras não exigem permissão.
- `active(ownerId, { chatId })` lê `{ outfit, form }` do chat com `chat-read`. Chats ausentes e ids de itens que não existem mais retornam espaços null.
- `setActive(ownerId, { chatId, outfitId?, formId? })` muda as escolhas do chat com `chat-write`. Espaços omitidos continuam como estão; null limpa um espaço. Cada id deve identificar um item existente do tipo correspondente. O narrador, o Illustrator e os sprites seguem a nova escolha a partir da próxima resposta. Um chat aberto a mostra assim que recarrega o chat, o que ele faz depois de cada resposta, então uma mudança feita durante um turno (um agente tracker) aparece com essa resposta; uma mudança feita enquanto o chat está parado aparece na próxima.

`sprites.resolve` também aceita `wardrobeItem`, o id do item. A pasta dele, se ainda existir, tem prioridade sobre `outfit`; um item desconhecido ou uma pasta excluída mantém a correspondência habitual de roupas. Ela usa a mesma regra de pastas do chat: Outfits permitem substitutos para expressões ausentes, enquanto uma Form fica na própria pasta para uma família de sprites que essa pasta contém. A rota de cliente `/api/sprites/:ownerId/match` aceita o mesmo parâmetro.

Por exemplo, um agente de aplicativo veste um aldeão com "Rain gear" no próprio save e mostra o sprite feliz dessa roupa. Se nenhum sprite salvo corresponder, ele lê as imagens do guarda-roupa como referências para a geração de imagens:

```ts
const { wardrobe, sprites } = context.api.runtime;
const item = (await wardrobe?.list(villagerId))?.find((entry) => entry.name === "Rain gear");
if (item) {
  save.villagers[villagerId].outfitId = item.id;
  const picture = await sprites?.resolve(villagerId, {
    kind: "expression", expression: "happy", wardrobeItem: item.id,
  });
  if (picture?.source === "selected" || picture?.source === "library") return picture.sprite.url;
  const references = (await Promise.all(item.pictures.map(({ index }) =>
    wardrobe!.readPicture(villagerId, item.id, index),
  ))).filter((image) => image !== null).map((image) => image.base64);
  // Pass `referenceImages: references` when generating the missing happy picture.
}
```

<a id="capability-api-1838-persona-records-carry-the-card"></a>

### Capability API 1.838: os registros de persona trazem o card

`runtime.resources.listPersonas()` e `createPersona()` retornam uma persona do mesmo jeito que `listCharacters()` retorna um personagem:

- `data` é o card de autor da persona (um objeto CharacterData). Nome, descrição, personalidade, cenário, diálogo de exemplo e tags ficam no nível superior dele; histórico, aparência, About me, cores, aparência para imagens e as barras de status (`personaStats`) ficam em `data.extensions`.
- `comment`, `avatarPath`, `isActive` (o texto guardado `"true"` / `"false"`), `createdAt` e `updatedAt` ficam no registro.
- `data.avatarPath` repete o `avatarPath` do registro, para que um pacote que ainda lê a linha plana continue com o caminho real do retrato. É uma cópia de compatibilidade, não parte do card: leia `avatarPath` do registro.

Antes da 1.838, `data` era a linha plana da persona (`data.appearance`, `data.tags` como texto JSON). Leia os dois formatos, preferindo os campos do registro e `data.extensions.<key>`, para que uma única versão do pacote funcione em Engines mais antigos e mais novos. As gravações (`createPersona`, `updatePersona`) aceitam os mesmos campos de antes.

<a id="capability-api-1858-clean-speech-text-the-way-speak-does"></a>

### Capability API 1.858: limpar o texto de fala como o Speak faz

`services.tts.ttsService.cleanSpeechText(text)` retorna o texto que uma fala deve dizer depois que as configurações de conversão de texto em fala salvas pelo usuário o limpam. O Speak e a reprodução automática passam cada fala pela mesma limpeza, então um pacote que dá voz às próprias falas com `speak` ou `speakSequence` pula o que o usuário escolheu pular ali, como texto entre colchetes, conteúdo de tags e blocos de código, e remove o markdown e as tags de cena. Ele retorna `""` quando não sobra nada para dizer; nesse caso, pule essa fala.

- É síncrono. Ele lê as configurações que o Speak já carregou e nunca chama o servidor. Até que elas sejam carregadas, valem as configurações padrão.
- O resultado é texto simples, em uma única linha, para a síntese. Continue mostrando o texto original.
- Ele só limpa o texto. Não separa os diálogos para **Only read dialogues** (ler só os diálogos), não divide uma resposta entre falantes e não escolhe vozes; o Speak faz isso separadamente. Com **Only read dialogues** ativado, `cleanSpeechText('She walks. "Hello."')` ainda retorna a narração, então um pacote que dá voz à narração decide por conta própria se deve pulá-la.
- Passe o texto limpo tanto para `prepareAudio` quanto para o `speak` ou `speakSequence` posterior. O cache encontra um clipe só pelo `cacheKey`, então um clipe preparado a partir do texto bruto tocaria no lugar da fala limpa.

Não precisa de permissão. Engines mais antigos não têm o método, então verifique `typeof ttsService.cleanSpeechText === "function"` e mantenha a sua própria limpeza como alternativa. Declare 1.858 só quando o pacote não funcionar sem ele.

<a id="capability-api-1835-prepare-voice-clips-ahead"></a>

### Capability API 1.835: preparar clipes de voz com antecedência

`services.tts.ttsService.prepareAudio(text, options?)` cria o clipe de uma fala no cache de áudio compartilhado sem tocá-lo. Chame-o com o mesmo texto e as mesmas opções que um `speak` ou `speakSequence` posterior vai usar: `cacheKey`, `cacheAliases`, `voice`, `speaker`, `tone` e `audioConnectionId`. Essa chamada então começa a tocar na hora, sem uma segunda síntese.

- Um clipe que já está no cache, ou que outra chamada está criando, não é criado de novo.
- A reprodução nunca é parada nem alterada, então um pacote pode preparar as próximas falas enquanto uma toca.
- Uma fala sem texto ou sem `cacheKey` é ignorada, já que nada conseguiria encontrar o clipe dela.
- `options.signal` interrompe só a espera. A síntese já enviada continua e vai para o cache, a menos que `abortCacheGenerationOnAbort` esteja definido.

Não precisa de permissão. Engines mais antigos não têm o método, então verifique `typeof ttsService.prepareAudio === "function"` e continue dando voz às falas conforme elas aparecem. Declare 1.835 só quando o pacote não funcionar sem ele.

### Capability API 1.834: sprites salvos e a regra de escolha da arte

`api.runtime.sprites` lê os sprites salvos de um personagem ou de uma persona, para que um pacote use a arte que o usuário já tem antes de desenhar uma nova. Não exige nenhuma permissão. Engines mais antigos não incluem esse recurso, então verifique se ele existe.

- `list(ownerId)`: cada sprite salvo como `{ handle, kind, name, label, folder, url, mimeType }`. `kind` é `"expression"` (um rosto) ou `"full-body"`. `folder` é a pasta de sprites em que ele está, que os usuários costumam nomear de acordo com uma roupa. Sprites SVG ficam de fora, porque nenhum modelo de imagem os lê.
- `resolve(ownerId, { kind, expression?, outfit?, selected?, maxReferences? })`: aplica a regra de escolha da arte, que verifica os itens nesta ordem.
  1. `selected`: o identificador de um sprite salvo que o usuário escolheu, como a imagem de uma roupa equipada. Ele tem prioridade enquanto existir: `{ source: "selected", sprite }`.
  2. Um sprite salvo que já mostra o que foi pedido: `{ source: "library", sprite, match }`. A expressão (ou pose, para corpo inteiro) precisa corresponder pelo nome, e a roupa, pelo nome da pasta ou por uma parte do nome (`happy_winter_coat`, veja [variantes de nome](../characters/sprites.md#name-variants)). Sem expressão, a imagem em repouso da roupa (neutral, idle, default) corresponde. A expressão certa com outra roupa não corresponde.
  3. Sprites salvos para usar como base do desenho: `{ source: "reference", references }`, até `maxReferences` (1 a 4, padrão 4), com os melhores primeiro: as imagens da própria roupa, a expressão com outra roupa, depois o rosto em repouso e o corpo inteiro em repouso. Leia-os com `read` e passe-os como `referenceImages` para `integrations.images.generate`.
  4. `{ source: "none" }`: desenhe a partir da descrição do personagem.
- `read(ownerId, handle)`: `{ base64, mimeType, transparent }`, ou null quando o sprite não existe mais. `transparent` indica que a imagem já tem fundo transparente, então mantenha-a como está: não a envie para remoção de fundo.

A arte que o próprio pacote mantém para uma escolha explícita, como as roupas do Otome Hearth ou as roupas sazonais do Life Sim, tem prioridade sobre tudo isso e não exige nenhuma chamada. Uma visualização do cliente obtém a mesma resposta com `GET /api/sprites/:ownerId/match?kind=expression&expression=happy&outfit=winter%20coat`.

```ts
const sprites = context.api.runtime.sprites;
const pick = sprites ? await sprites.resolve(characterId, { kind: "full-body", expression: "wave", outfit }) : null;
if (pick?.source === "selected" || pick?.source === "library") return pick.sprite.url;
const references =
  pick?.source === "reference"
    ? (await Promise.all(pick.references.map((entry) => sprites!.read(characterId, entry.handle))))
        .filter((picture) => picture !== null)
        .map((picture) => picture.base64)
    : [];
// Generate with `referenceImages: references`, and ask for a transparent picture only on a connection that can
// make one (its Transparent backgrounds setting).
```

<a id="capability-api-1816-animated-gif-images"></a>

### Capability API 1.816: imagens GIF animadas

`images.generate` aceita `animation: { frameCount?, frameDurationMs? }` na requisição e então retorna um único GIF em loop: `mimeType: "image/gif"`, `ext: "gif"`, que `images.save` guarda como um arquivo `.gif`. `{}` usa os padrões do Engine, 9 quadros de 200 ms. O Engine limita `frameCount` ao intervalo de 2 a 12 e `frameDurationMs` ao intervalo de 20 a 2000, em passos de 10, e escolhe ele mesmo o tamanho do quadro: o menor quadro válido com a proporção de `width` e `height`, como 816x816 para um quadrado ou 608x1088 para 9:16. Doze quadros desse tamanho ficam abaixo dos 8.294.400 pixels documentados pela OpenAI.

Só o GPT Image 2.6 Flare ou o Sunburst (`gpt-image-2.6-flare`, `gpt-image-2.6-sunburst`) em uma conexão OpenAI gera GIFs. Um GIF é desenhado só a partir do prompt: a OpenAI só gera GIFs em `/v1/images/generations`, que não recebe imagem. O Engine recusa estas requisições antes de ocupar qualquer lugar na fila ou de fazer qualquer chamada paga, com um erro cujo `code` é `"animation-unsupported"`:

- Uma conexão que não consegue gerar GIFs (ChatGPT (Codex login), OpenRouter, NanoGPT, ToAPIs ou qualquer outro serviço ou modelo): "This image connection can't make GIFs. Use GPT Image 2.6 Flare or Sunburst on an OpenAI connection."
- Uma imagem, ou seja, um `referenceImage` não vazio, uma entrada não vazia em `referenceImages` ou `referenceIsCanvas: true`: "A GIF is drawn from the prompt alone, so it can't start from a picture."

Um array `referenceImages` vazio ou uma string vazia não conta como imagem. `POST /api/characters/avatar-generation` aceita o mesmo `animation` no corpo e responde a essas recusas com 400 `{ error, code: "animation-unsupported" }`. Caso contrário, o `image` da resposta é uma URL `data:image/gif;base64,…`.

Um serviço que responde a uma requisição de GIF com uma imagem estática falha com "The image service sent back a still picture instead of a GIF." Essa resposta já foi paga, então conta como uma tentativa que falhou, e a conexão de reserva da requisição é tentada uma vez quando consegue gerar GIFs. Uma conexão de reserva que não consegue gerar GIFs é pulada. Os parâmetros personalizados da conexão podem acrescentar opções como `complexity` e definir `quality`, como nas imagens estáticas, mas não podem mudar o modelo, o tamanho nem os quadros, nem acrescentar `background`, `output_compression`, `stream`, `partial_images`, `response_format` ou `prompt_rewriter`. Uma requisição de GIF só envia `quality` quando o valor é `low`, `medium`, `high`, `xhigh` ou `max`; com o padrão (Auto), ela deixa o campo de fora, então vale o padrão da OpenAI.

Um Engine mais antigo ignora `animation` e gera uma imagem estática, pela qual você ainda paga. Verifique o Engine antes de pedir, para não pagar por uma imagem estática que você não queria:

- Um pacote do cliente lê `__MARINARA_HOST__.capabilityApi`.
- Um pacote do servidor lê `api.runtime.capabilityApi`, novo na 1.816. Engines mais antigos o deixam de fora, então um valor ausente significa um Engine mais antigo.

```ts
const host = context.api.runtime.capabilityApi;
const makesGifs = !!host && (host.major > 1 || (host.major === 1 && host.minor >= 816));
const result = await context.api.runtime.integrations!.images.generate(source, baseUrl, apiKey, serviceHint, {
  prompt,
  width: 1024,
  height: 1024,
  ...(makesGifs ? { animation: {} } : {}),
});
const isGif = result.mimeType === "image/gif";
```

Em um Engine 1.816, capture `code === "animation-unsupported"` para desenhar uma imagem estática no lugar. Declare 1.816 só quando o pacote não puder funcionar sem GIFs. Não exige nenhuma permissão.

<a id="capability-api-1817-telling-a-package-that-a-chat-was-branched"></a>

### Capability API 1.817: avisar um pacote de que um chat foi ramificado

O serviço `long-term-memory:runtime` pode adicionar um método opcional `chatBranched({ chatId, parentChatId })`. O Engine aguarda esse método uma vez quando um chat é ramificado, depois que a rota de ramificação termina de copiar (mensagens, metadados e snapshots) e antes de retornar o novo chat, então as mensagens da ramificação e os metadados `branchParentChatId` já podem ser lidos dentro da chamada. Um pacote pode usá-lo para corrigir a cópia antes que alguém a leia.

Erros e chamadas que levam mais de alguns segundos são registrados e ignorados; a ramificação é retornada de qualquer forma. Sem o método, nada muda. Engines mais antigos nunca o chamam, então o pacote ainda precisa funcionar quando a chamada não acontece. Não exige nenhuma permissão.

### Capability API 1.818: embeddings de uma conexão escolhida pelo pacote

`api.runtime.embeddingsFor(connectionId)` resolve embeddings a partir de uma origem indicada pela configuração do próprio pacote, em vez da conexão do agente que `resolveEmbeddings()` segue. Ao contrário de `resolveEmbeddings()`, nunca recorre ao padrão **Embeddings** de todo o aplicativo.

| `connectionId` | Resolve |
| --- | --- |
| `null` | O gerador de embeddings local MiniLM embutido. |
| Um ID de conexão | A origem de embeddings da própria conexão: seu **Provedor de embeddings**, **URL do endpoint de embedding** e modelo de embeddings, como **Testar embedding** os resolve. |
| Um ID que não identifica nenhuma conexão ou uma conexão sem uma origem de embeddings utilizável | `null`. Registra no log e resolve; não lança uma exceção. |

O host retornado tem o mesmo formato de `resolveEmbeddings()`: `spaceId`, `label` e `embed(texts, signal?, inputType?)`, com os mesmos limites (128 textos, 200.000 caracteres no total) e o tipo de entrada da versão 1.68. `embed` resolve `null` quando a chamada falha. Cada origem tem seu próprio `spaceId`, então gere novamente os embeddings dos vetores armazenados quando a configuração mudar.

```ts
const runtime = api.runtime;
const chosen = settings.embeddingConnectionId ?? null; // null: the built-in local model
const embeddings =
  typeof runtime.embeddingsFor === "function"
    ? ((await runtime.embeddingsFor(chosen)) ?? (await runtime.embeddingsFor(null)))
    : await runtime.resolveEmbeddings();
const [queryVector] = (await embeddings?.embed([query], signal, "query")) ?? [];
```

Versões mais antigas do Engine não têm o método, então verifique se ele existe antes de chamá-lo e use uma alternativa como no exemplo. Declare 1.818 apenas quando o pacote não puder funcionar sem ele. Nenhuma permissão é necessária.

<a id="capability-api-1820-showing-a-package-in-agent-activity"></a>

### Capability API 1.820: mostrar um pacote na atividade dos agentes

O slot `chat-activity` coloca um cartão próprio no painel de atividade dos agentes de um chat, aberto pelo ícone de atividade dos agentes, no painel lateral do chat e no Tracker panel. Declare-o em `contributions.slots` e registre uma visualização `activity`; o Engine monta um elemento para cada pacote ativo que tenha um ponto de entrada do cliente e que o chat execute (o ID do pacote está entre os agentes ativados do chat). Ele aparece depois do status e das saídas dos agentes, antes das saídas salvas dos agentes personalizados.

```json
{ "contributions": { "slots": ["chat-activity"] } }
```

O elemento recebe `chatId` e `onOpenAgentSettings()`, que abre a página do próprio agente do pacote, além das propriedades normais de identidade e localização da capacidade. O Engine não adiciona uma moldura ao redor do elemento: desenhe o próprio cartão e não renderize nada quando não houver nada para mostrar. Depois que o código do cliente carrega, um elemento vazio não ocupa espaço. Enquanto qualquer cartão de pacote estiver montado, o painel não mostra "No agent activity yet", então mostre sua própria mensagem de inatividade se quiser uma.

A declaração de versão é obrigatória: um Engine anterior à versão 1.820 recusa o manifesto, então um pacote que declara `chat-activity` declara 1.820.

#### Mostrar que um pacote está ocupado ou precisa de atenção

`__MARINARA_HOST__.stores.agent.getState().setPackageActivity(packageId, chatId, { busy?, alert? })` acende o ícone de atividade dos agentes daquele chat (`packageId` é o `id` do manifesto), onde quer que o ícone esteja (no painel lateral do chat, na janela destacada dele e no Tracker panel). Enquanto qualquer pacote informar `busy: true`, o ícone gira como faz para os agentes do próprio chat; `alert: true` mostra o ponto dele. Um campo omitido mantém o valor, e uma entrada com ambos false é removida. Os sinais são mantidos por chat, então trocar de chat mostra só os sinais daquele chat.

```ts
const agent = globalThis.__MARINARA_HOST__?.stores.agent?.getState();
agent?.setPackageActivity?.(id, chatId, { busy: true });
try {
  await doWork();
} finally {
  agent?.setPackageActivity?.(id, chatId, { busy: false });
}
```

O Engine nunca limpa um sinal por conta própria, nem mesmo quando o elemento `activity` é desmontado (o ícone é mais importante quando o painel está fechado): a responsabilidade de limpá-lo é sua, e recarregar ou chamar `reset()` limpa tudo. Trocar de chat mantém o sinal. Um pacote ocupado ou com alerta também conta como atividade, então o painel não mostra "No agent activity yet"; combine o sinal com um cartão `activity` para o painel ter algo a mostrar. Versões mais antigas do Engine não têm o método, então verifique se ele existe, como acima. Declare 1.820 apenas quando o pacote não puder funcionar sem ele. Nenhuma permissão é necessária.

### Capability API 1.833: listar os snapshots de World State de um chat

`persistence.getGameState(chatId)` retorna apenas o World State confirmado mais recente. `persistence.listGameStates(chatId)` retorna o snapshot confirmado do swipe ativo de cada mensagem, na ordem das mensagens, cada um no mesmo formato de registro de `getGameState`. Um pacote pode ler a data dentro da história que o tracker salvou para qualquer mensagem em vez de pedir a um modelo que a encontre no texto.

Uma mensagem sem snapshot confirmado, um snapshot salvo para um swipe que o usuário não manteve, um snapshot cuja mensagem foi excluída e um snapshot sem vínculo com uma mensagem ficam de fora, então a última entrada pode ser diferente de `getGameState`. Exige a permissão `chat-read`, como `getGameState`, e é somente leitura. Engines mais antigos não incluem o método, então verifique se ele existe, como acima. Declare 1.833 apenas quando o pacote não puder funcionar sem ele.

```ts
const states = (await api.runtime.persistence.listGameStates?.(chatId)) ?? [];
```

<a id="capability-api-1391-advanced-memory-scene-summaries-and-the-memory-block"></a>

### Capability API 1.391: resumos de cena do Advanced memory e o bloco de memória

`persistence.listChatSummaries(chatId)` também retorna `advancedMemory`: os resumos de cena ativados e concluídos do Advanced memory desse chat, na ordem em que foram escritos; uma cena resumida novamente vai para o fim, então use `startMessageId` para a ordem da história. Cada um tem `id`, `sceneId`, `kind` (`"scene"`), `title`, `content`, `timeline`, `startMessageId`, `endMessageId`, `audienceCharacterIds`, `sourceFingerprint`, `updatedAt` e `memory`. Chats mais antigos podem conter várias cópias de uma cena com o mesmo `sceneId`. Registros constantes, temporários, de trechos e de recordações não são listados.

O serviço `long-term-memory:runtime` pode adicionar um método opcional `summaryMemoryInstruction()` que retorna um parágrafo ou `null`. Quando o chat lista Long-Term Memory como agente ativo, o Engine acrescenta esse parágrafo a cada requisição inicial de resumo de cena (para cada parte de uma cena dividida em várias partes) e pede uma string `"memory"` na mesma resposta JSON. Ele armazena essa string sem alterações e a retorna como `memory`; o Engine nunca a interpreta, então o formato fica a cargo do pacote. Uma cena resumida em várias partes recebe o bloco de cada parte, unidos por uma linha em branco; as requisições de combinação nunca veem os blocos. O parágrafo tem um limite de 4,000 caracteres.

`memory` é `null` quando a resposta não tinha bloco, depois que o usuário edita o resumo manualmente e nos registros escritos antes da 1.391. Sem o método, ou em um chat que não lista Long-Term Memory, a requisição de resumo não muda.

O bloco é uma única string sem subdivisões, escrita a partir da cena inteira, incluindo mensagens que alguns participantes nunca viram; ao contrário da recapitulação, ele não tem seções por leitor. Um pacote que mostra memórias a um personagem deve filtrar os registros por `audienceCharacterIds` por conta própria.

Engines mais antigos não retornam `advancedMemory`: verifique se ele existe ou declare 1.391.

```ts
const scenes = (await api.runtime.persistence.listChatSummaries?.(chatId))?.advancedMemory ?? [];
```

### Capability API 1.390: o Engine desenha o cabeçalho da página de um agente

Um pacote com `contributions.agentDetail` pode definir `"header": "engine"`. Então, o Engine desenha o mesmo cabeçalho que aparece em todas as outras páginas de agentes: Voltar, o banner e o logotipo da loja, o nome, a alternância Active do chat aberto, o botão de livro **Ler como este agente funciona** (desde a 1.846) e Gerenciar pacote. A visualização `detail` recebe duas propriedades extras: `engineHeader: true` e `headerSlot`, um elemento nas ações do cabeçalho. Oculte seu próprio cabeçalho quando `engineHeader` estiver definido e renderize os botões extras do cabeçalho (por exemplo, “Adicionar memórias” ou ajuda) em `headerSlot` com um portal React ou `appendChild`. `headerSlot` é `null` na primeira renderização, então aguarde a próxima atualização das propriedades. Sem a flag, o pacote mantém a página inteira como antes. Declare Capability API 1.390 ao defini-la.

<a id="capability-api-1389-hide-or-show-messages-from-the-ai"></a>

### Capability API 1.389: ocultar ou mostrar mensagens para a IA

`persistence.setMessagesHiddenFromAI(chatId, messageIds, hidden)` oculta da IA mensagens de um chat ou volta a mostrá-las, como o resumo do Engine faz com **Hide summarised messages** (ocultar mensagens resumidas). Exige a permissão `chat-write` e altera a mensagem e todos os swipes dela. Se o chat não for encontrado, a chamada é rejeitada.

- IDs que não sejam de mensagens desse chat são ignorados.
- Uma mensagem cuja visibilidade o usuário definiu na mão nunca é alterada.
- Retorna os IDs cujo sinalizador esta chamada alterou. Uma mensagem que já estava oculta (pelo resumo, por exemplo) não é retornada, então guarde os IDs retornados e volte a mostrar apenas essas mensagens depois.

Engines anteriores não têm o método: confira se ele existe ou declare 1.389.

```ts
const hidden = (await api.runtime.persistence.setMessagesHiddenFromAI?.(chatId, messageIds, true)) ?? [];
```

<a id="capability-api-1388-a-service-only-the-engine-can-read"></a>

### Capability API 1.388: um serviço que só o Engine pode ler

Todo serviço que um pacote registra pode ser lido por todos os outros pacotes por meio de `runtime.services.get(key)`. Um serviço destinado apenas ao Engine, como um runtime que o Engine chama durante a geração, recebe um terceiro argumento:

```ts
api.registerService("my-package:runtime", service, { hostOnly: true });
```

A consulta do próprio Engine continua retornando o serviço. `runtime.services.get` retorna `null` para ele a todos os pacotes, inclusive ao proprietário. Liberar o serviço remove o sinalizador, então a chave pode ser registrada de novo sem ele. Um Engine anterior à 1.388 ignora o argumento, então o serviço continua podendo ser lido ali; não dependa de `hostOnly` para manter o sigilo em Engines anteriores.

<a id="capability-api-1387-read-a-chats-summaries"></a>

### Capability API 1.387: ler os resumos de um chat

`persistence.listChatSummaries(chatId)` retorna os resumos que o Engine guarda para um chat, para que o pacote não precise extraí-los dos metadados do chat. Exige a permissão `chat-read`, assim como `listMessages`, e retorna cópias:

- `day` e `week`: resumos de Conversation por data (`"DD.MM.YYYY"`, com cada semana identificada pela segunda-feira), cada um no formato `{ summary, keyDetails }`.
- `rolling`: as entradas do resumo contínuo na ordem do chat, incluindo as desativadas (confira `enabled`). Um chat que só tem o resumo único antigo o retorna como uma entrada com `origin: "legacy"`, datada com a última atualização do chat.
- `gameSessions`: o resumo de cada sessão anterior de uma partida em Game. Cada entrada vem completa: um campo de texto ausente é lido como `""`, uma lista ausente como `[]`, uma lista antiga de `revelations` é incorporada a `keyDiscoveries`, e um `sessionNumber` ausente recebe a posição da entrada (a partir de 1). Uma entrada sem data usa o horário da última atualização do chat.

Um chat sem resumos ou que não seja encontrado recebe valores vazios. Engines anteriores não têm o método: confira se ele existe ou declare 1.387.

```ts
const { day, week, rolling, gameSessions } = (await api.runtime.persistence.listChatSummaries?.(chatId)) ?? {};
```

<a id="capability-api-1386-open-a-connection-and-raw-generation-for-packages"></a>

### Capability API 1.386: abrir uma conexão e gerar texto bruto em pacotes

A visualização do navegador recebe `openConnection(connectionId)`. Ela abre o editor na conexão salva, permitindo que um pacote com seletor de conexão ofereça **Edit connection** (editar conexão) em vez de configurações próprias de provedor. Ao fechar o editor, Home volta à aba do pacote; ao sair por outro caminho, como abrir um chat, isso não acontece. No layout de computador, Home e a visualização do pacote são desmontados enquanto o editor está aberto: salve primeiro o que o usuário digitou. Engines anteriores não têm essa função; confira se `openConnection` existe antes de mostrar o botão.

```ts
if (typeof props.openConnection === "function") props.openConnection(connectionId);
```

Um pacote de navegador também pode gerar texto com uma conexão salva, sem ter uma parte de servidor própria: use `POST /api/generate/raw` pelo cliente de API do host, que adiciona os cabeçalhos CSRF e de administrador.

- `connectionId`: a conexão salva. Seus parâmetros são aplicados, e `parameters` (`temperature`, `maxTokens`, `maxContext`, `topP`, `topK`, `minP`, `frequencyPenalty`, `presencePenalty`, `reasoningEffort`, `verbosity`, `serviceTier`, `customParameters`, `enabledParameters`) os substitui campo a campo.
- `messages`: de 1 a 200 mensagens `{ role: "system" | "user" | "assistant", content }`. Mensagens consecutivas do mesmo papel são combinadas e o prompt é ajustado ao contexto do modelo, como nas gerações do próprio Engine.
- `streaming`: `true` responde com eventos enviados pelo servidor; caso contrário, a resposta é `{ content, runId }` ou `{ aborted: true, runId }`.
- `runId`: seu identificador da execução. `POST /api/generate/raw/abort` com `{ runId }` a interrompe, assim como fechar a requisição.
- `debugMode` (1.386): passe o `debugMode` da visualização do navegador. Se for true, ou se o servidor estiver rodando com `DEBUG_AGENTS`, o servidor registra as mensagens finais enviadas ao provedor e a resposta. O corpo é estrito e um Engine anterior rejeita esse campo: envie-o apenas quando for true, de um pacote que declare 1.386.

Os eventos são `raw_started` (`{ runId }`), `token` (o próximo trecho de texto), `result` (`{ content }`, o texto inteiro), `aborted`, `error` (a mensagem), `fallback_used` quando a conexão de reserva do Engine respondeu, e `done`, sempre por último.

<a id="capability-api-150-professor-mari-actions"></a>

### Capability API 1.50: ações do Professor Mari

Um pacote com a nova permissão `mari-actions` pode oferecer ações nomeadas ao Professor Mari. Ele registra um serviço sob seu próprio ID; a ferramenta `package_service` de Mari lista as ações e executa uma quando o usuário pede.

```ts
export async function activate({ api }) {
  api.registerService("mari-actions:my-package", {
    list: () => [
      {
        name: "add-idea",
        summary: "Give a Creator an idea for a post.",
        inputs: { accountId: "The Creator.", text: "The idea." },
      },
    ],
    run: async (name, input, { signal }) => {
      const parsed = schemas[name]?.safeParse(input);
      if (!parsed?.success) return { ok: false, status: 400, error: "Invalid input." };
      return { ok: true, value: await doIt(name, parsed.data, signal) };
    },
  });
}
```

Regras que vale a pena conhecer:

- A chave deve ser `mari-actions:<package-id>` do pacote que registra. Sem a permissão ou sob o ID de outro pacote, o registro lança erro; assim, a ação executada por Mari sempre pertence ao pacote nomeado.
- `list()` retorna entradas `{ name, summary?, inputs? }`. Nomes têm de 1 a 80 letras, dígitos, `.`, `_` ou `-`; outras entradas não aparecem. Mari lê `summary` e `inputs`, então escreva com clareza. Só as primeiras 50 ações podem ser vistas ou executadas. Mari vê até 40 entradas por ação; nomes são cortados em 80 caracteres e textos em 300. `list()` deve responder em 5 segundos ou as ações do pacote são omitidas.
- `run(name, input, { signal })` só recebe nome listado e objeto JSON simples de até 64.000 caracteres. A entrada vem de um modelo: valide com seu próprio esquema antes de agir. Responda `{ ok: true, value }` ou `{ ok: false, status?, error }`; Mari vê os primeiros 2.000 caracteres do erro. `signal` aborta quando o usuário para Mari ou após 5 minutos; o Engine deixa de esperar, então pare seu trabalho também.
- O Engine omite URLs de dados em `value` antes de Mari ler e corta respostas longas. Retorne IDs e texto curto, não arquivos.
- Listar é somente leitura. Toda execução conta como alteração no Permissions mode de Mari: Plan recusa e Manual aguarda o Accept do usuário. O Engine não consegue pré-visualizar nem desfazer ação de pacote; por isso não mostra um card de alteração com o botão **Undo** (Desfazer). Ofereça uma ação própria de desfazer quando a alteração for difícil de reverter. Por esse motivo, Plan também recusa ações que só leem.
- Desativar ou remover o pacote remove suas ações.

`mari-actions` é recusado se o manifesto declarar `capabilityApi` anterior a 1.50.

### Capability API 1.36: conquistas dos pacotes

Um pacote com a nova permissão `achievements` pode adicionar medalhas ao painel **Achievements** (conquistas) da tela inicial, consultar se estão desbloqueadas e desbloqueá-las. O painel as mostra em uma seção com o nome do pacote como título, depois das medalhas do próprio Engine.

```ts
export async function activate({ api }) {
  api.registerAchievements([
    { id: "first_run", title: "First Run", description: "Ran the package once.", iconPath: "art/first-run.png" },
    {
      id: "ten_runs",
      title: "Regular",
      description: "Ran the package ten times.",
      target: 10,
      readProgress: () => runs,
    },
  ]);
  // Later, when the package decides a badge is earned:
  if (await api.runtime.achievements.unlock("first_run")) celebrate();
}
```

Regras que vale a pena conhecer:

- Os IDs usam o espaço de nomes `<packageId>.<id>`. Um ID integrado não contém ponto, então os dois não podem entrar em conflito. O host aceita o ID local ou o que inclui o espaço de nomes e recusa qualquer ID que o próprio pacote não tenha registrado.
- `unlock(id)` resolve com `true` apenas para a chamada que desbloqueou a medalha. `isUnlocked(id)` e `list()` leem o estado; `list()` retorna as medalhas do próprio pacote com o progresso.
- A contagem fica a cargo do pacote. Uma medalha graduada define `target` e um callback `readProgress`: ambos ou nenhum. Engine a desbloqueia na mesma passagem em que verifica suas próprias medalhas graduadas, assim que a contagem atinge a meta. Mantenha o contador no host de persistência. Se um callback lançar uma exceção ou não concluir em **2 segundos**, o valor informado será zero e o problema será registrado. Assim como nas ferramentas, isso limita apenas as esperas assíncronas: o trabalho síncrono que bloqueia o loop de eventos não pode ser interrompido.
- `iconPath` é um caminho dentro do diretório raiz de recursos do pacote, servido pela rota de recursos do pacote. Um card bloqueado continua mostrando o cadeado. Se a imagem não carregar, o card usa `icon` como alternativa (`trophy` por padrão).
- `title` e `description` são os textos exibidos. Um pacote de idioma pode substituí-los por meio de `capabilityAchievements.<packageId>.<id>.title` e `.description`.
- No máximo **32 medalhas por pacote**. Um lote com uma única entrada inválida não registra nada.
- Desativar ou remover o pacote oculta suas medalhas. Os desbloqueios são mantidos, como os das medalhas do próprio Engine, e voltam a aparecer quando o pacote retorna.

`api.registerAchievements` e `api.runtime.achievements` só existem em um Engine desta versão ou de uma versão mais recente, então um pacote que os utiliza declara `capabilityApi` 1.36.

<a id="capability-api-135-agent-home-widgets"></a>

### Capability API 1.35: widgets Home de agentes

Um pacote de agente pode oferecer até três cards para a grade de widgets Home. O Engine nunca os coloca sozinho: o usuário adiciona, oculta e restaura na janela **Home widgets** (Widgets da tela inicial), agrupados sob o agente, e reordena arrastando-os na Home. O Engine controla grade, moldura e layout; o pacote controla o interior do card.

Declare o slot `home-widget` junto das definições:

```json
{
  "schemaVersion": 2,
  "capabilityApi": { "major": 1, "minor": 35 },
  "kind": ["agent"],
  "permissions": ["ui"],
  "entrypoints": { "client": "client.js" },
  "contributions": {
    "slots": ["home-widget"],
    "homeWidgets": [
      {
        "id": "latest",
        "label": "Latest Posts",
        "description": "The newest posts from the feed.",
        "size": "large",
        "iconPath": "art/widget.png",
        "accent": "violet",
        "surface": "solid",
        "header": "banner"
      }
    ]
  }
}
```

- `id` usa kebab-case minúsculo, tem até 64 caracteres e é único no pacote.
- `label` (1–80 caracteres) é o texto da janela **Home widgets**, e `description` (até 200) é passada ao card. Um pacote de idioma pode substituí-los por `localizations.<locale>.homeWidgets.<id>.label` e `.description`.
- `size` é `compact` ou `large`. Um widget grande ocupa mais espaço na grade.
- `icon` é um nome de ícone do Engine (`activity`, `bell`, `calendar`, `chart`, `circle`, `clock`, `file`, `flame`, `heart`, `image`, `list`, `message`, `sparkles`, `star`, `zap`). `iconPath` é arte do pacote (`gif`, `jpg`, `jpeg`, `png`, `webp`) e deve constar em `files[]`.
- `accent`, `surface` e `header` escolhem presets de apresentação do Engine.

A instalação é recusada se o pacote não for `agent` com permissão `ui` e entrada de cliente, se slot e `homeWidgets` não forem declarados juntos, se dois widgets compartilharem ID ou se `capabilityApi` for anterior a 1.35.

O Engine monta o elemento cliente com `view="widget"`. Além de `packageId`, `packageVersion` e `localization`, `capabilityProps` contém:

- `widgetId`, `widgetLabel`, `widgetDescription`, `widgetIcon`, `widgetIconPath`, `widgetAccent`, `widgetSurface` e `widgetHeader`: definição do card desenhado, para um bundle renderizar todos os widgets que declara.
- `active`: `true` apenas enquanto Home aparece e o card está visível. Pause consultas e animações quando for `false`.
- `onOpenNoodle()`: abre a aba de navegador Home do próprio pacote. Apesar do nome, funciona para qualquer pacote que também declare `home-browser-tab`. Sem essa aba, a função e `onOpenPost` não fazem nada.
- `onOpenPost(id)`: abre a aba Home própria em um item. `id` é uma string de até 128 caracteres; outros valores são ignorados. O elemento `view="browser"` recebe `focusPostId: id`. Deve chamar `onFocusPostHandled()` depois de mostrar o item, para não repetir o foco. Trocar para outra aba descarta o foco pendente.

Um widget é uma pequena visualização do agente, não outra cópia. Mantenha-o leve e encaminhe tarefas maiores à aba de navegador.

### Capability API 1.34: criaturas com ficha de personagem própria

Uma criatura de bestiário pode conter `sheet`: uma ficha de personagem que usa os campos do próprio conjunto de regras e pode ser parcial. A luta monta a criatura como um membro do grupo: saúde, defesa, salvaguardas, iniciativa, velocidade e habilidades das listas vêm das declarações do conjunto, e a criatura paga pelas habilidades com suas próprias reservas. Uma criatura com ficha não define `health`, `defense`, `initiativeModifier`, `speed`, `abilities` nem `saves` ao lado da ficha, e não pode ter ações de bloco próprias:

```json
{
  "capabilityApi": { "major": 1, "minor": 34 },
  "kind": ["ruleset"],
  "contributions": { "assets": { "paths": ["ruleset.json", "catalogs/creatures.json"] } }
}
```

A verificação de instalação lê os bytes do próprio conjunto e cada arquivo de catálogo da instalação, como na 1.27. Uma linha da ficha da criatura pode conter `_catalog: "<catalog>/<entry>"` para uma entrada de catálogo que alimenta essa lista; o motor carrega esses catálogos junto ao bestiário para a luta. A declaração de versão é obrigatória, pelo mesmo motivo que 1.20–1.33: um motor que não entende a chave recusa o catálogo estrito inteiro. O pacote que a inclui declara 1.34. Nenhuma permissão nova.

### Capability API 1.33: gatilhos de reação

`mechanics.reaction` de uma entrada pode ser um objeto em vez de `true`. `on` nomeia o evento que aciona a reação, `at` indica quem é o alvo da reação e `cancels` impede que a ação pendente aconteça:

```json
{
  "capabilityApi": { "major": 1, "minor": 33 },
  "kind": ["ruleset"],
  "contributions": { "assets": { "paths": ["ruleset.json", "catalogs/spells.json"] } }
}
```

`on` é `aimed`, antes de algo atingir o portador, ou `harmed`, depois de ele sofrer dano; definir `on` acrescenta a entrada ao menu de reações desse evento. `at` é `source`, que tem como alvo quem causou o evento, ou `chosen`, que mantém os alvos da entrada. Só uma entrada `aimed` pode `cancel`: não se cancela algo que já aconteceu. O custo de uma ação cancelada continua gasto, pois foi pago antes de alguém receber o pedido para reagir.

Uma entrada que mantém `"reaction": true` só informa que não é usada no turno do próprio portador. Isso não basta para oferecê-la; fica fora de todos os menus e não precisa de versão mais nova. A forma de objeto exige a declaração de versão, pelo mesmo motivo que 1.20–1.32: um motor que não entende o objeto recusa o catálogo estrito inteiro. O pacote que o inclui declara 1.33. Nenhuma permissão nova.

### Capability API 1.32: armas que limitam seus próprios ataques

Uma fonte de ataques pode declarar `strikesCappedBy`, uma coluna booleana de sua lista. Se estiver ativa numa linha, essa linha recebe um único ataque, independentemente de quantos `strikes` a lista concede. Assim, uma arma que dispara uma vez por turno mantém esse limite enquanto o restante ataca tantas vezes quanto a ficha determina. Isso corresponde à propriedade Loading do SRD 5.1: "you can fire only one piece of ammunition when you use an action, bonus action, or reaction to fire it, regardless of the number of attacks you can normally make."

```json
{
  "capabilityApi": { "major": 1, "minor": 32 },
  "kind": ["ruleset"],
  "contributions": { "assets": { "paths": ["ruleset.json"] } }
}
```

Exige `strikes` e é recusado sem ele, pois uma lista que concede um ataque por gasto já limita cada linha a um. A declaração de versão é obrigatória, pelo mesmo motivo que 1.20–1.31: um motor que não entende a chave recusa o arquivo de regras inteiro. O pacote que a inclui declara 1.32. Nenhuma permissão nova.

### Capability API 1.31: integrações de geração do host

Pacotes do servidor podem usar `api.runtime.integrations` para acessar os serviços atuais do motor de LLM, imagens e vídeo. Declare API de capacidades 1.31 no manifesto e verifique a disponibilidade do host de integração durante a ativação. Motores antigos recusam o requisito API antes de ativar. Operações com provedores exigem `network`; salvar, preparar e remover mídia exige `storage`.

- `llm.createProvider(...)` aceita as configurações de conexão da fábrica do motor, incluindo parâmetros de solicitação e cabeçalhos personalizados. O provedor tem suporte a `chat`, `chatComplete`, `embed`, `maxContextValue` e `maxTokensOverrideValue`. Não expõe propriedades de credenciais.
- `llm.localSidecar()` retorna o provedor sidecar local do host pela mesma fachada.
- `llm.withFallback(...)` envolve um provedor criado pelo mesmo host do pacote. Preserva a admissão, as notificações de fallback e a seleção de provedor do motor.
- `images.generate(...)` e `videos.generate(...)` usam as implementações ativas do motor, incluindo cancelamento, registro de solicitações, verificações de rede e filas de mídia. Encaminhe o `signal` e o `debugMode` da interface do chamador quando existirem. A partir da 1.816, o `animation` de uma requisição de imagem pede um GIF em loop (veja [Capability API 1.816](#capability-api-1816-animated-gif-images)).
- `images.save`, `images.remove`, `images.stage` e `images.sweepStaged` reutilizam as escritas seguras e o ciclo de arquivos preparados da galeria. `videos.save` e `videos.remove` reutilizam o caminho de armazenamento de vídeo. `images.resolveNovelAiRequestSize` reutiliza a normalização de tamanho NovelAI do host. Duração de vídeo e normalização de envio público de referências estão disponíveis em `videos.resolveDuration` e `videos.resolveReferenceUpload`.
- `speech.transcribe(audio, { filename, mimeType, signal })` envia o áudio gravado para o servidor de conversão de fala em texto que o usuário definiu nas configurações da tarefa **Dictation** em **Connections** e resolve com a transcrição, ou com `null` enquanto esse servidor estiver desligado, para que o pacote mantenha a própria transcrição. Aplica a política de URLs do host (`STT_LOCAL_URLS_ENABLED`) e os limites de tamanho e de tempo, e nunca expõe a chave salva. `speech` é opcional e não exige uma API de capacidades mais nova: verifique `typeof api.runtime.integrations?.speech?.transcribe === "function"` e, em motores antigos, recorra à transcrição do próprio pacote.

`@marinara-engine/shared` exporta os tipos compartilhados de solicitação e resultado. Mantenha a construção de prompts e a orquestração específicas no pacote; use esses pontos do host para E/S de provedores em vez de copiar os serviços do motor. Tipos e auxiliares puros ainda podem ser incluídos no pacote.

<a id="capability-api-1881-what-a-video-connection-makes"></a>

### Capability API 1.881: o que uma conexão de vídeo cria

Um pacote que anima uma imagem salva da Global gallery com `api.runtime.integrations.videos.animateGalleryImage` escreve o prompt por conta própria. `api.runtime.integrations.videos.describe(connectionId)` diz ao pacote a que o prompt deve se adequar. O método recebe o id de uma conexão de vídeo salva e resolve com:

- `minSeconds` e `maxSeconds`: o clipe mais curto e o mais longo, em segundos inteiros. São as durações que `animateGalleryImage` obtém quando pede 1 segundo e quando pede 60. Uma duração entre elas ainda pode mudar para a mais próxima que o modelo tem. Os dois valores são iguais quando o serviço só oferece uma duração para clipes criados a partir de uma imagem.
- `promptMaxLength`: o máximo de caracteres de um prompt que chegam ao serviço. O Engine encurta um prompt mais longo, e `animateGalleryImage` recusa um com mais de 20.000 caracteres.
- `startsFromPicture`: `false` quando o clipe não começa com a imagem. Pode ser que o modelo não aceite nenhuma imagem ou a use só como referência, ou que o workflow do ComfyUI ou do SwarmUI não tenha espaço para ela. Nesse caso, descreva a cena inteira no prompt.
- `instructions`: as **Video prompting instructions** (instruções de prompt de vídeo) do usuário nessa conexão, ou `""`. Elas são para o modelo que escreve o prompt, então passe-as para esse modelo e não as copie para o prompt.

Só precisa da permissão `network`: não abre nenhuma imagem e pode perguntar ao OpenRouter ou ao Atlas Cloud o que o modelo aceita. Recusa uma conexão que não existe ou que não é de vídeo, como `animateGalleryImage` faz. A chave, o endereço e o modelo ficam no Engine.

Alguns serviços, como o NanoGPT, não informam ao Engine quanto tempo os clipes deles podem ter. Nesse caso, `maxSeconds` é 60, a maior duração que o Engine pede, e o clipe pode ser mais curto.

Chame o método antes de escrever cada prompt, porque o usuário pode mudar a conexão a qualquer momento. Engines mais antigos não têm o método, então verifique `typeof api.runtime.integrations?.videos.describe === "function"` e, se ele não existir, escolha a duração por conta própria. Um pacote não precisa declarar a versão 1.881.

<a id="package-audio"></a>

### Áudio de pacotes

A partir da Capability API **1.381**, `__MARINARA_HOST__.services.audio` fornece reprodução e seleção de recursos pelo Engine. Declare essa versão secundária no manifesto do pacote e atualize o Engine junto com o pacote. A fala continua em `services.tts`; música e efeitos sonoros usam `services.audio`. `services.tts.ttsService.speakSequence(requests, id?, options?)` aceita `options.audioConnectionId` desde a versão 1.381, aplicando a conexão de fala selecionada a cada trecho e mantendo a voz de cada solicitação. Deixe o valor indefinido para usar o padrão normal ou passe `""` para usar explicitamente as configurações antigas de TTS. Um `audioConnectionId` desconhecido, excluído, em quarentena ou que não seja de fala é ignorado, e a resolução normal de fala é executada: primeiro a seleção de fala salva, depois a conexão padrão/de fallback e, por fim, as configurações antigas. Se a própria seleção de fala salva estiver indisponível, a reprodução é recusada em vez de usar outra conexão. Pacotes que exigem uma conexão específica devem validar o ID salvo antes da reprodução.

Para criar clipes de voz antes que as falas toquem, veja [Capability API 1.835](#capability-api-1835-prepare-voice-clips-ahead).

Para limpar o texto de uma fala como o Speak faz antes de dar voz a ela, veja [Capability API 1.858](#capability-api-1858-clean-speech-text-the-way-speak-does).

- `createPlayer()` retorna um player independente com `unlock()`, `playMusic(tag, assets?)`, `stopMusic(immediate?)`, `playSfx(tag, assets?, loopCount?)`, `setVolumes({ music, sfx })`, `setMuted(boolean)` e `dispose()`. Os volumes vão de 0 a 1. `assets` é um registro indexado por tag, cujas entradas têm `{ path: string, url?: string }`; os caminhos usam o servidor de recursos existente de Game, enquanto `url` pode apontar para um recurso do pacote. A reprodução reutiliza o crossfade, a nova tentativa de reprodução automática e o pool de efeitos sonoros do Engine. Chame `unlock()` diretamente em uma interação do usuário ao iniciar o áudio; as regras de reprodução automática do navegador continuam valendo.
- Mantenha um player para a interface montada do pacote e chame `dispose()` ao desmontá-la. A limpeza para permanentemente o áudio daquele player, libera o contexto e os listeners de gestos e faz com que as chamadas posteriores não façam nada. Não para o Game nem o player de outro pacote. Crie outro player quando a interface for montada de novo.
- `getAssetManifest()` busca `/api/game-assets/manifest` pelo cliente de API do Engine e retorna `{ scannedAt, count, assets, byCategory }`. Cada recurso tem `tag`, `category`, `subcategory`, `name`, `path` e `ext`. Passe `manifest.assets` para a reprodução; busque de novo depois de adicionar recursos gerados, se necessário.
- `selectDefaultMusic(cue, manifest, { currentTag?, genre? }?)` retorna uma tag de música existente ou `null`. Os contextos são `home`, `combat`, `boss`, `happy`, `tense`, `sad` e `bond`. Reutiliza o classificador de música de Game e apenas a biblioteca por estado; faixas de área/nível de outro Game e faixas geradas para o contexto de pacotes ficam de fora. Passe a tag atual para manter estável uma música adequada. Escolha de novo quando o contexto mudar, não quando o volume mudar. Os contextos incluídos podem compartilhar uma faixa: esse auxiliar não gera música nem promete uma composição diferente para cada clima.

A partir da Capability API **1.857**, `registerMusicSource(packageId, source)` permite que um pacote seja o próprio player de música, em vez de apenas tocar clipes. O Engine lista a fonte no seletor de fonte de música como `package:<id>`, em que `<id>` também nomeia o template de prompt do Music DJ do pacote nas configurações do agente Music DJ. Então o Music DJ roda sem as ferramentas do Spotify ou do YouTube e entrega cada intenção `local_music_control` a `source.play(intent)`; no Game mode, o Engine chama `source.setScene({ state, tier })` sempre que a cena muda. A fonte é `{ id, label, play(intent), stop() }`, além dos métodos opcionais `setVolume(v)`, `setMuted(m)`, `setActive(active, chatId?)` e `setScene(scene)`. O pacote gerencia o áudio e o estado do player; o Engine apenas mostra o mini player compartilhado e encaminha o que o usuário escolheu. `registerMusicSource` retorna uma função que cancela o registro; registrar novamente o mesmo ID pelo mesmo pacote substitui a fonte, e o registro desse ID por outro pacote é recusado. Quando o usuário desliga o player ou escolhe outra fonte, o Engine chama `setActive(false)` e depois `stop()`. Um erro lançado por um método da fonte é registrado em vez de ser repassado. Engines mais antigos não têm essa função, então verifique se ela existe.

Para reproduzir um `{ tag, path }` gerado pelo Engine, use `player.playMusic(tag, { [tag]: { path } })`. A geração e a seleção de provedores ficam no servidor; os pacotes não podem duplicar solicitações ao provedor nem acessar credenciais salvas. Use o endpoint de geração do Engine para música e efeitos gerados com ativação opcional e mantenha chaves de contexto gerado separadas para cada mundo e contexto do pacote. Uma faixa gerada que falhar ou estiver indisponível pode recorrer a `selectDefaultMusic`.

### Capability API 1.341: serviços de execução do host e bibliotecas compartilhadas do servidor

O servidor de um pacote que inclui a própria cópia de um serviço do Engine executa uma segunda instância dele, com estado próprio:
sua própria conexão com o Intiface, sua própria admissão de conexões, sua própria fila de metadados de chat e seu próprio registro de serviços.
A Capability API 1.341 adiciona membros de `api.runtime` que acessam as instâncias ativas do Engine e permite que servidores de
pacotes usem algumas bibliotecas do Engine em vez de incluí-las no bundle. Cada novo membro é opcional em
`CapabilityRuntimeHost`, então verifique se ele existe antes de usá-lo.

- `runtime.services.get(key)` retorna um serviço que um pacote registrou com `api.registerService`, ou `null` enquanto ele estiver
  ausente ou durante uma geração em uma sala compartilhada. Lê o registro do próprio Engine, então todos os pacotes o veem.
  As chaves `agent-runtime:` e `mari-actions:` sempre retornam `null`; só o Engine as lê. Também retorna `null` para um serviço
  registrado com `hostOnly` (Capability API 1.388), para todos os pacotes, inclusive o proprietário.
- `runtime.commands.parse(content)`, `strip(content)` e `instructions()` leem comandos de Conversation com a
  gramática do Engine e as marcações registradas de todos os pacotes.
- `runtime.logger.isLevelEnabled(level)` informa se o sistema de logs do Engine está gravando esse nível no momento.
- `runtime.persistence.patchChatMetadata(chatId, patch, { touchUpdatedAt })` é a alteração de metadados em fila do Engine,
  com uma fila por chat compartilhada com os próprios gravadores do Engine, a proteção de salas compartilhadas e os ordinais de gravação. As chaves na
  alteração substituem essas chaves, e todas as outras permanecem. `patch` pode ser uma função dos metadados atuais. Dentro de
  `withChatLock` para o mesmo chat, a alteração é executada sob esse bloqueio: as alterações rodam uma por vez, cada uma lendo o resultado da anterior, e o bloqueio termina quando todas acabam. Uma alteração que a função de uma alteração em andamento aguarda (por exemplo, `await wardrobe.setActive(...)`) é gravada antes da gravação da própria função, então retorne apenas as chaves que você alterou. Uma alteração iniciada ali sem `await` não tem ordem garantida em relação a essa gravação, então aguarde-a. Como `updateChatMetadata`, recusa uma nova referência a
  uma imagem da Global gallery que já não existe.
- `runtime.persistence.appendMessages(chatId, messages)` adiciona mensagens, cada uma com seu primeiro swipe, em um único lote e
  as retorna. `createChatNote` e `createChatInfluence` adicionam uma nota ou uma influência de uso único de uma Conversation
  ao Roleplay conectado. Esses quatro membros de persistência exigem `chat-write`.
- `runtime.persistence.updateCharacterStatus(chatId, characterId, { status, activity, duration })` aplica uma
  `[schedule_update]` como o Engine faz depois de uma resposta de Conversation: um status temporário no card de personagem,
  que o personagem mostra em todos os chats até terminar. `status` é `online`, `idle`, `dnd` ou `offline`, `activity`
  tem no máximo 500 caracteres, e pelo menos um dos dois é obrigatório. `duration` é escrito como no comando (`2h`,
  `30m`); sem duração, ou quando ela não pode ser interpretada, o status dura 60 minutos, e nunca mais de uma semana. Retorna
  `{ status, activity, expiresAt }`, ou `null` quando nada mudou: um status definido à mão pelo usuário é mantido,
  e uma sala compartilhada conserva suas próprias rotinas. Recusa uma atualização inválida, um chat que não seja de Conversation
  e um personagem que não esteja no chat, e exige `chat-write`. Foi adicionado à API de capacidades 1.341 depois dos
  primeiros Engines que informam 1.341 terem sido lançados, então verifique `typeof api.runtime.persistence.updateCharacterStatus === "function"` e
  pule a mudança de status quando não existir.
- `runtime.integrations.admission` é a admissão de conexões do Engine, então o trabalho de um pacote em segundo plano espera pelas
  solicitações do próprio usuário na mesma conexão. `withProvider(provider, connectionId, mode)` envolve um provedor criado pelas
  integrações do mesmo pacote, `run(connectionId, mode, operation)` executa uma tentativa, `tryBackground(connectionId)`
  ocupa a vaga de segundo plano quando a conexão está livre, e `isFailure(error)` reconhece os erros do Engine que indicam conexão ocupada ou
  rejeição. Não exige permissão, pois só reserva vagas.
- `runtime.integrations.haptics` (`status`, `connect`, `executeCommand`) usa a única conexão com o Intiface Central
  do Engine. Exige `network`.
- `runtime.integrations.spotify` (`commandsAvailable`, `playSong`) usa a conta do Spotify do agente Music DJ.
  `playSong` falha com `ConversationSpotifyCommandError`; os códigos `spotify_unavailable` e
  `missing_playback_scope` significam que o Spotify não está configurado, então descarte o comando sem exibir um aviso. Exige `network`.
- `runtime.integrations.speech.transcribeLocal(wav)` transcreve uma gravação PCM WAV com o modelo Local Whisper
  baixado em **Connections**, e falha com a mensagem do Engine quando ele não está baixado. Exige `network`.
- `runtime.integrations.images.addToChatGallery(input)` inclui uma imagem salva com `images.save` na galeria
  do chat, e `images.persistToEntityGalleries(input)` a inclui nas galerias dos personagens e das personas que ela
  mostra, como acontece com as imagens geradas pelo Engine. Ambos exigem `storage`.

**Nunca uma cópia incluída no bundle.** Quando um desses membros está ausente, o pacote informa que o recurso exige um
Marinara Engine mais novo. Nunca recorre a uma cópia incluída no bundle de um serviço do Engine que mantém estado, como o registro de provedores,
o sidecar local, a admissão de conexões, o serviço háptico, o Spotify, o sistema de logs, um registro ou uma fila de armazenamento, porque uma segunda
cópia dividiria o estado que o Engine mantém em um só lugar. Tipos e auxiliares puros ainda podem ser incluídos no bundle.

**Bibliotecas compartilhadas do servidor.** O servidor de um pacote pode deixar `zod`, `adm-zip`, `dotenv`, `nanoid` e `jsonrepair` fora do
bundle e importá-los pelo nome, como já pode fazer com `@huggingface/transformers`, `onnxruntime-node`,
`onnxruntime-web`, `sharp`, `pino`, `pino-pretty` e `undici`. O Engine cria links gerenciados na cópia de execução de cada pacote,
gerenciada pelo host, resolvendo as dependências declaradas do servidor do Engine com o resolvedor de pacotes do Node. Isso funciona
com dependências diretas, com hoisting e com hoisting parcial, inclusive quando `DATA_DIR` fica fora do checkout do Engine.
O Zod é a exceção de compatibilidade: a importação de `zod` de um pacote resolve a dependência completa `zod-v3`, incluindo suas
exportações padrão, nomeadas, CommonJS e de subcaminhos. As outras bibliotecas resolvem para a mesma instância do módulo que o Engine usa.
As importações de `zod` do próprio Engine continuam resolvendo o Zod 4 nativo. Os nomes acima continuam sendo dependências diretas
de produção de `packages/server`. Os snapshots gerenciados vinculam as dependências declaradas; dependências transitivas não declaradas,
como `ws`, não fazem parte do contrato de bibliotecas compartilhadas. Bibliotecas opcionais ausentes são ignoradas, e as ferramentas
de desenvolvimento instaladas continuam disponíveis. Um alias do Zod 3 ausente ou incompatível faz a ativação falhar explicitamente,
em vez de deixar um pacote carregar o Zod 4 nativo em silêncio. Falhas na configuração de dependências do host preservam a versão
solicitada do pacote e os metadados de rollback; depois que a dependência do Engine é corrigida, a ativação pode tentar de novo
sem reinstalar o pacote.
O Windows usa junções para esses links; instalações pelo código-fonte e pelo inicializador, Android e Termux e as duas imagens Docker
usam o mesmo contrato de resolução de dependências. Os links antigos de dados compartilhados são atualizados quando a pasta física
de dependências do servidor está disponível. As pastas reais existentes permanecem intactas, e as novas cópias de execução resolvem
suas dependências independentemente desse link antigo de dados. A árvore de dependências declarada e incluída no bundle do próprio pacote permanece intacta.

Na inicialização, os pacotes antigos da API-1 desativados pelos erros conhecidos de migração do Zod passam por uma nova tentativa,
com as verificações normais de compatibilidade e integridade dos arquivos. Isso permite que um Engine corrigido recupere uma instalação
que já falhou sem excluir seus mapas nem outros dados de pacote. Pacotes com outras mensagens de erro continuam desativados. As entradas
antigas do registro guardam apenas mensagens de erro, então a recuperação reconhece as falhas antigas exatas de `innerType` e de `curve` aninhado.

**Como declarar.** Um pacote que use qualquer um desses recursos declara `schemaVersion: 2`, `capabilityApi: { major: 1, minor: 341 }`
e `builtAgainst`, e mantém seu intervalo `engine`. Um manifesto `schemaVersion: 1` nunca é verificado em relação à
API de capacidades, então passa para a versão 2. O Engine verifica a API de capacidades, não a versão do Engine: um Engine sem
esses membros recusa a instalação ou a atualização ("Package requires capability API 1.341; this Engine supports ..."),
deixa o pacote fora da lista de atualizações e mantém a versão instalada em execução.
