# Visão geral do painel Chat settings

**Chat settings** (configurações do chat) é o painel de opções do chat que está aberto: o modelo, os personagens, os agentes, a busca, os resumos, as ramificações e a galeria. A maioria das configurações pertence só a esse chat.

<a id="opening-chat-settings"></a>

## Como abrir Chat settings

1. Abra um chat.
2. Toque no botão **Chat settings** (o ícone de controles deslizantes). Um painel se abre. No celular, **Help** (o **?**) mostra um guia dos ícones.
3. Toque no título de uma seção para abri-la. Toque no título de novo para recolhê-la.

Chat settings abre automaticamente quando você cria um chat. Para fechar, toque no **X** dele ou no botão de controles deslizantes de novo.

No celular, o botão flutua sobre o chat, e você pode arrastá-lo para onde quiser. Para colocá-lo na barra superior, ao lado do botão **More** (mais), ative **Chat settings in the top bar** (configurações do chat na barra superior) em **Settings → Appearance → App style**.

No computador, o botão de controles deslizantes começa no canto superior direito do chat. Com o Tracker panel exibido à direita, ele começa à esquerda desse painel. O Tracker panel é um painel lateral do Roleplay que mostra o que os agentes (ajudantes que rodam junto com as respostas) acompanham, como os personagens que estão na cena.

Você pode arrastar o botão de controles deslizantes para um lugar melhor. Ele se alinha automaticamente aos botões próximos do chat enquanto você arrasta. No computador, segure <kbd>Alt</kbd> para posicioná-lo livremente. Cada chat lembra a posição. Um pontinho no botão indica que os agentes estão trabalhando. Em um chat de Roleplay com o Advanced memory recall, um pontinho fixo no outro canto indica que algumas memórias de cena precisam de atenção. Veja [Corrigir problemas de memória](../agents/advanced-memory.md#fixing-memory-problems).

Na primeira vez que você abre um chat, um vídeo curto mostra como organizar os botões e as janelas. Clique em **Got it** (entendi). O vídeo continua dispensado nos seus outros chats e depois de recarregar a página. Para manter as dicas de layout ocultas em um chat, clique no **X** ao lado delas (**Hide these tips for this chat**).

## Encontrar uma configuração

O campo de busca no topo de Chat settings encontra seções e as configurações dentro delas, mesmo em seções fechadas.

1. Digite algumas palavras em **Search settings…** (buscar nas configurações), como `recollections`.
2. Escolha um resultado. Embaixo de cada um aparece a seção em que ele está.

O que você vê: a seção abre, Chat settings rola até a configuração e um contorno a destaca por um instante. Se a configuração estiver oculta porque um botão liga/desliga está desligado, o contorno marca esse botão, e uma nota diz qual botão ligar. A busca nunca muda uma configuração.

Com o teclado, pressione <kbd>↓</kbd> para chegar aos resultados e <kbd>Enter</kbd> para escolher um. <kbd>Esc</kbd> limpa a busca.

## Manter seções no Quick access

1. Clique no alfinete ao lado do nome de uma seção, como **Pin Translation to Quick access** (fixar tradução no acesso rápido).
2. A seção aparece como um botão abaixo do campo de busca. Clique nele para abrir essa seção.

Para mudar a ordem ou tirar uma seção, clique em **Edit** (editar) ao lado dos botões e use as setas ou o **X**. Clique em **Done** (concluir) quando terminar. O Quick access é salvo junto com as suas outras configurações, então continua lá depois de recarregar a página. Cada chat mostra só as seções fixadas que ele tem.

## As seções em resumo

As seções que você vê dependem do modo do chat. A seção **Impersonate** é explicada em [Geração guiada e Impersonate](guided-and-impersonate.md).

- Barra de perfil de configurações: aplica ou salva um pacote de configurações de chat. Veja [Perfis de configurações](settings-profiles.md). (Conversation, Roleplay.)
- **Search messages** (buscar mensagens): encontra mensagens por palavras, ou por `#` e um número de mensagem. As abas **Bookmarks** (favoritos) e **Trash** (lixeira) listam as mensagens marcadas e as excluídas. (Exceto Game.)
- **Chat name** (nome do chat): o nome que aparece na lista de chats. Clique nele para renomear. O nome nunca é enviado ao modelo.
- **Chat branches** (ramificações do chat): troque, renomeie, exporte e importe ramificações. Veja [Ramificações de chat](branches.md).
- **Connection** (conexão): qual modelo responde neste chat. Veja abaixo.
- **Card field alternatives** (alternativas dos campos do card): escolhe uma versão alternativa de um campo do card para este chat. Veja [Usar um campo alternativo em chats selecionados](../characters/creating-and-editing-characters.md#use-an-alternative-field-in-selected-chats).
- **Prompt preset** (preset de prompt): a estrutura de prompt salva para este chat. Em um jogo, também guarda o estilo da história, a violência, os limites de conteúdo e as diretrizes da classificação. Veja [Mudar durante um jogo](../game/story-settings.md#change-them-during-a-game).
- **Preset variables** (variáveis de preset): as escolhas das variáveis do preset de prompt neste chat. Veja [Variáveis de preset](../prompts/preset-variables.md). (Roleplay, quando o preset tem variáveis.)
- **Advanced parameters** (parâmetros avançados): substitui configurações de geração, como a temperatura, neste chat. Veja [Parâmetros de geração](../prompts/generation-parameters.md).
- **Persona**: quem você interpreta. Veja [Escolhendo a persona de um chat](../characters/choosing-your-persona.md). (Conversation, Roleplay.)
- **Characters** (personagens): os personagens do chat. (Conversation, Roleplay.)
- **Wardrobe** (guarda-roupa): a roupa e a Form (forma) que cada personagem e a sua persona usam neste chat. O menu de cada item mostra a descrição dele. Se você não escolher uma roupa, o personagem usa a roupa padrão do card e o menu mostra **Default (name)** (padrão: nome). Escolha **None** (nenhuma) para removê-la. Uma Form com texto próprio também remove a roupa padrão. A roupa padrão também é listada pelo nome. Se você a escolher pelo nome, ela é aplicada como roupa completa, com lembrete depois do histórico do chat, sobre qualquer Form. O botão de expandir ao lado de um item em uso o mostra por completo, e **Edit in card** (editar no card) abre o card nesse item. Veja [Guarda-roupa: roupas e transformações](../characters/wardrobe.md#wear-an-item-in-a-chat). (Aparece só quando um card do chat tem guarda-roupa.)
- **Ruleset** (Conjunto de regras): joga o chat com um conjunto de regras de mesa, com testes de dados e fichas de personagem. Veja [Roleplay: jogar com um conjunto de regras](../roleplay/rulesets.md). (Roleplay.)
- **Party** (equipe): substitui **Persona** e **Characters** e junta as duas em um lugar só. (Game.)
- **Group chat** (chat em grupo): quem fala em um grupo. Veja [Chats em grupo](group-chats.md). (Chats com mais de um personagem.)
- **Chat scenario override** (cenário próprio do chat): dá a este chat o próprio cenário no lugar do cenário do personagem. Veja [Chat scenario override](group-chats.md#chat-scenario-override-roleplay). (Roleplay com um só personagem. Em um grupo, a caixa fica em **Group chat**.)
- **Scoped regex scripts**: controle por chat dos scripts de regex que pertencem a um personagem. Veja [Scripts de regex](../extending/regex-scripts.md#the-per-chat-scoped-regex-scripts-setting). (Aparece só quando um personagem do chat tem scripts com escopo.)
- **Chat variables** (variáveis do chat): texto com nome que você reutiliza com `{{name}}`. Veja abaixo.
- **Connected chats** (chats conectados): liga um chat a outro. Veja [Chats conectados](connected-chats.md).
- **Lorebooks**: anexa informações do mundo. Veja [Visão geral dos lorebooks](../lorebooks/overview.md).
- **Chat summary** (resumo do chat): revisa e cria resumos. Veja [Memory recall e resumos do chat](../agents/memory.md#chat-summary-roleplay). (Onde os resumos se aplicam.)
- **Active context** (contexto ativo): mostra os lorebooks, as entradas do Chat summary e o restante do contexto ativos neste chat. Veja [Orçamento de tokens e recursão](../lorebooks/token-budgets.md#seeing-skipped-entries-in-active-context) e [Ver quais resumos uma resposta usou](../agents/memory.md#see-which-summaries-a-reply-used).
- **Agents** (agentes): ativa os ajudantes. Veja [Agentes: ajudantes de IA para os seus chats](../agents/agents-overview.md).
- **Agent activity** (atividade dos agentes): mostra o que os agentes fizeram. Execute os trackers de novo, repita ou pare agentes e limpe os trackers. Veja [Agent activity](../roleplay/getting-started.md#agent-activity). (Roleplay, com agentes ou Advanced memory ativados.)
- **Author's notes** (notas do autor): uma nota que o modelo lê a cada turno. Veja [Author's notes](../roleplay/getting-started.md#authors-notes). (Roleplay.)
- **Background** (plano de fundo): a imagem de fundo do chat. (Roleplay, Game.)
- **Gallery** (galeria): as imagens e os vídeos do chat. Veja [Planos de fundo de cena e a galeria](../media/scene-backgrounds.md).
- **Widgets**: quais widgets do HUD aparecem no jogo. (Game.)
- **Combat style** (estilo de combate) e **Icon packs** (pacotes de ícones): como as lutas acontecem e a arte usada nos ícones deste jogo. (Game.)
- **Scene instructions** (instruções da cena): as instruções de um chat de cena. Veja [Cenas: ramificar um Roleplay](../roleplay/scenes.md). (Chats de cena.)
- **Impersonate**: configurações do comando `/impersonate`. (Roleplay.)
- **Memory recall**: lembra partes anteriores do chat. Veja [Memory recall e resumos do chat](../agents/memory.md). (Não existe na versão Lite.)
- **Function calling** (chamada de funções): permite que o modelo use ferramentas (funções) neste chat.
- **Translation** (tradução): tradução automática das mensagens. Veja [Tradução de mensagens](../integrations/message-translation.md).

Os chats de Conversation também têm as seções Autonomous messaging (os personagens mandam mensagem para você primeiro), Commands (ações que os personagens fazem por conta própria) e **Automatic summarization** (resumo automático). Elas são explicadas em [Conversation mode: primeiros passos](../conversation/getting-started.md).

## Escolha o modelo de um chat

A seção **Connection** escolhe o modelo que responde neste chat. Uma escolha muda só este chat.

1. Abra **Chat settings** e a seção **Connection**.
2. Toque no campo **Model** (modelo). Ele mostra o modelo atual.
3. Confira se ele diz que o chat segue o **Main** (principal). O Main é o modelo padrão que você define em **Connections** (Conexões).
4. Escolha um modelo. O seletor é o mesmo do botão de modelo na caixa de mensagem. O modelo atual fica no topo quando há espaço na tela, com os modelos com estrela e os recentes logo abaixo. Busque entre modelos e contas, ou clique em uma conta para ver os modelos dela. Uma lista longa começa recolhida em **Browse all N models** (ver todos os N modelos).

**Follow Main** (seguir o principal) desfaz a escolha própria do chat, então o chat muda quando você muda o Main. **Shuffle** (sortear) escolhe um modelo diferente do seu conjunto a cada resposta. Veja [Shuffle](../connections/organizing-connections.md#shuffle). Se uma conta precisa de chave ou está desligada, escolher o modelo dela leva você ao local onde pode corrigir isso. Para adicionar uma conta, veja [Conectando a um provedor de IA](../connections/connecting-to-a-provider.md).

## Use as variáveis do chat

Uma variável do chat é um nome para um trecho de texto. Por exemplo, adicione `char1` com o valor `Mary` e depois escreva `{{char1}} walks in.` em uma mensagem. O modelo lê "Mary walks in."

1. Abra **Chat settings** e a seção **Chat variables**.
2. Toque em **Add variable** (adicionar variável) e preencha o **name** (nome) e o **value** (valor) da linha.
3. Pressione <kbd>Enter</kbd> ou clique fora do campo para salvar. O botão de lixeira remove uma variável.

A sua mensagem continua mostrando a etiqueta que você digitou. Só o modelo vê o valor. Para as regras de nomes e como as variáveis funcionam com `{{setvar}}`, veja [Variáveis do chat](../prompts/macros.md#chat-variables).

Com muitas variáveis, clique em **Search and edit all in the State editor** (buscar e editar tudo no State editor). Ele lista todas as variáveis para você buscar, editar, colar várias de uma vez como JSON e revisar as alterações antes de salvar. Veja [O State editor](../roleplay/hud-and-trackers.md#the-state-editor).

<a id="settings-profiles"></a>

## Perfis de configurações

Um perfil de configurações é um pacote salvo de configurações de chat que você pode aplicar a outros chats. A barra de perfil fica no topo do painel e não aparece em Game. Como salvar, aplicar, importar, exportar e escolher um padrão está explicado em [Perfis de configurações](settings-profiles.md).

## Ajuda, trackers e Reset view

Estes botões ficam na barra de título.

- **Help** (o **?**) mostra etiquetas que explicam os controles do chat. No celular, ele fecha Chat settings primeiro. Para ocultá-lo, desative **Settings → General → App behavior → Chat Help button** (Configurações → Geral → Comportamento do aplicativo → botão de ajuda do chat).
- **Reset view** (a seta circular) pede confirmação e depois restaura o layout inicial deste chat. Veja [Cada chat guarda seu próprio layout](windows-and-layouts.md#each-chat-keeps-its-own-layout).
- **Favorite layout** (a estrela) salva esta disposição para novos chats. Veja [Escolher um layout para novos chats](windows-and-layouts.md#choose-a-layout-for-new-chats).
- **Tracker panel** (o dado) liga ou desliga o painel em um chat de Roleplay que usa agentes ou Advanced memory. No computador, ele abre ao lado do chat. No celular ou no tablet, um botão móvel o abre. Ele também muda a preferência de Tracker panel em **Settings → Appearance** (Configurações → Aparência).

Quando o Tracker panel não está visível, os trackers do computador usam a [janela Trackers](../roleplay/hud-and-trackers.md#the-trackers-window). Com pouco espaço ao lado das mensagens, ela começa como um pequeno botão **Trackers**. Use o dado para mostrar o Tracker panel de novo.

## Janelas e layouts

<a id="popping-a-section-out-into-its-own-window"></a>
<a id="control-windows-and-their-buttons"></a>
<a id="choosing-a-layout-for-new-chats"></a>
<a id="moving-pinning-and-locking-the-window"></a>
<a id="each-chat-keeps-its-own-window-layout"></a>
<a id="the-phones-chat-tools-menu"></a>
<a id="changing-how-chat-windows-look"></a>

No computador, Chat settings é uma janela que você pode [mover, redimensionar, fixar e travar](windows-and-layouts.md#move-pin-and-lock-a-chat-window), e você pode [destacar qualquer seção](windows-and-layouts.md#pop-a-section-out-into-its-own-window) em uma janela própria. [Cada chat lembra seu layout](windows-and-layouts.md#each-chat-keeps-its-own-layout), e a estrela ao lado de **Reset view** salva um [layout favorito para novos chats](windows-and-layouts.md#choose-a-layout-for-new-chats). Veja [Janelas, painéis e layouts](windows-and-layouts.md), incluindo [O menu Ferramentas do chat do celular](windows-and-layouts.md#the-phones-chat-tools-menu) e [Mudar a aparência das janelas de chat](windows-and-layouts.md#change-how-chat-windows-look).

## Guias relacionados

- [Janelas, painéis e layouts](windows-and-layouts.md): mover, fixar e destacar janelas de chat, e salvar um layout.
- [Perfis de configurações](settings-profiles.md): salvar configurações de chat e aplicá-las a outros chats.
- [Ramificações de chat](branches.md): a seção **Chat branches**.
- [Chats em grupo e conversas em grupo](group-chats.md): a seção **Group chat**.
- [Conectar uma Conversation a um Roleplay ou Game](connected-chats.md): a seção **Connected chats**.
