# Como gerenciar a lista de chats

O painel **Chats** guarda todos os seus chats. Use-o para começar, encontrar, ordenar, organizar e excluir chats. Para abri-lo, clique em **Chats** na barra superior. Se ele não aparecer, abra **Mais** primeiro.

No computador, **Chats** abre na barra lateral, no mesmo lugar que **Personagens** e os outros painéis. Só um painel aparece por vez: abrir um painel substitui **Chats**, e clicar em **Chats** traz a lista de volta. A barra lateral fica à direita, a menos que você defina **Lado da barra lateral** como **Esquerda** (veja [Configurações de aparência](../appearance/appearance-settings.md#other-app-style-controls)). No celular ou tablet, ela abre como um painel em tela cheia.

No computador, **Chats** também pode flutuar em uma janela própria ao lado do chat, para continuar aberto enquanto um painel usa a barra lateral: clique em **Float Chats** (deixar os Chats flutuando) no cabeçalho dele ou arraste o cabeçalho para fora. Um chat que você escolhe na janela abre atrás dela, e a janela continua aberta. Veja [Deixar um painel flutuando ao lado do seu trabalho](windows-and-layouts.md#float-a-panel-beside-your-work-computer).

## A lista de chats e as abas de modo

No topo do painel há três abas de modo. Cada aba lista apenas os chats daquele modo.

| Aba | Modo |
| --- | --- |
| **CONVO** | Conversation: um chat no estilo de aplicativo de mensagens. |
| **RP** | Roleplay: uma cena com personagens e acompanhamento do mundo. |
| **GM** | Game: um RPG para um só jogador, conduzido pela IA. |

Cada linha mostra o nome do chat e os avatares dos personagens dele. Nos chats de Conversation, um ponto colorido em um avatar mostra o status daquele personagem. Um selo vermelho é a quantidade de mensagens não lidas. Uma linha com um pequeno ícone de ramificação e um número é um chat com várias ramificações, agrupadas em uma só linha. Veja [Ramificações de chat](branches.md).

## Começar um chat

Antes de começar: adicione pelo menos uma conta em **Connections** (Conexões). Veja [Conectando a um provedor de IA](../connections/connecting-to-a-provider.md).

1. Clique na aba do modo que você quer.
2. Toque em **Add** (adicionar, o botão **+**) no topo do painel.

Marinara cria e abre o chat. **Chat Settings** (configurações do chat) e um assistente de configuração abrem ao lado dele. O chat começa com o nome **New Conversation**, **New Roleplay** ou **New Game**. Se você salvou um perfil de configurações padrão marcado com estrela para Conversation ou Roleplay, Marinara o aplica ao chat novo. Veja [Perfis de configurações](settings-profiles.md).

Se não funcionou: sem nenhuma conta salva, a janela **Add account** (adicionar conta) abre no lugar de um chat. Escolha um serviço, clique em **Connect** (conectar) e depois escolha um modelo. O passo a passo completo está em [Conectando a um provedor de IA](../connections/connecting-to-a-provider.md).

## Importar um chat

**Import / Export** (importar / exportar) no topo do painel abre a janela **Import / Export Chats** (importar / exportar chats). Ela importa chats `.jsonl` do SillyTavern ou do Marinara, ou um `.zip` deles, e exporta chats em um único `.zip`. Veja [Importar um chat como um novo chat](export-import.md#import-a-chat-as-a-new-chat) e [Exportar vários chats de uma vez](export-import.md#export-several-chats-at-once).

## Renomear um chat

O nome do chat é só para você. Ele não é enviado ao modelo.

1. Abra o chat e depois abra **Chat Settings**.
2. Em **Chat Name** (nome do chat), clique no nome atual.
3. Digite o nome novo e pressione <kbd>Enter</kbd> ou clique na marca de seleção.

Veja [Chat Settings](chat-settings.md) para saber como abrir o painel.

<a id="delete-a-chat"></a>

## Excluir um chat

1. Toque no botão de lixeira na linha do chat. No computador, ele aparece quando você aponta o mouse para a linha.
2. Na caixa de diálogo **Delete chat** (excluir chat), clique em **Delete** (excluir).

A exclusão é definitiva. Ela também interrompe qualquer resposta que ainda esteja sendo escrita para aquele chat.

Se o chat tiver várias ramificações, a janela informa quantas e oferece **Delete This Branch Only** (excluir só esta ramificação) ou **Delete All N branches** (excluir todas as N ramificações). Para gerenciar ramificações sem excluir o chat, veja [Excluir uma ramificação](branches.md#delete-a-branch).

A configuração geral do aplicativo **Confirm before deleting** (confirmar antes de excluir) controla essas caixas de diálogo. Ela vem ativada por padrão e fica em **Settings → General** (Configurações → Geral).

## Pastas de chats

As pastas agrupam chats dentro de uma aba de modo.

1. Abra uma aba que tenha pelo menos um chat. Só então **New Folder** (nova pasta) aparece abaixo das abas.
2. Clique em **New Folder**. A pasta recebe o nome **unnamed** (depois **unnamed 2**, **unnamed 3**).

| Para fazer isto | Faça isto |
| --- | --- |
| Renomear uma pasta | Dê um clique duplo ou um toque duplo nela, ou coloque o foco nela e pressione <kbd>F2</kbd>. Um nome vazio é ignorado. |
| Excluir uma pasta | Clique no botão de lixeira na linha da pasta. Uma caixa de diálogo **Delete folder** (excluir pasta) aparece quando a pasta tem chats ou pastas. Os chats vão para a pasta onde ela estava, ou para o nível superior, e não são excluídos. |
| Criar uma pasta dentro de outra | Clique em **New subfolder** (nova subpasta) na linha da pasta. As pastas se aninham até seis níveis: veja [Pastas dentro de pastas](../characters/library-organization.md#folders-inside-folders). |
| Mover uma pasta para dentro de outra | Arraste a pasta para cima do nome da outra pasta, ou clique em **Move folder** (mover pasta) na linha dela. |
| Reordenar as pastas | Arraste uma pasta para cima ou para baixo. O menu de ordenação passa para **Custom** (personalizado). |
| Mover um chat para uma pasta | Arraste a linha do chat até a pasta. Em tela sensível ao toque, primeiro pressione e segure o chat por cerca de meio segundo. |
| Tirar um chat de uma pasta | Arraste o chat até a área vazia abaixo das pastas. |

Com vários chats selecionados, arrastar um deles move a seleção inteira. Os chats que estão fora das pastas aparecem abaixo das pastas.

## Buscar, ordenar e filtrar

### Encontrar um chat pelo nome

Cada aba tem uma caixa de busca. O texto de exemplo dela é **Search conversations**, **Search roleplays** ou **Search games**. Digite uma palavra. A busca considera os nomes dos chats, as tags e os nomes dos personagens, não o texto das mensagens.

### Encontrar uma mensagem em todos os chats

1. Toque em **Search all chats** (buscar em todos os chats), o botão ao lado do menu de ordenação.
2. Digite as suas palavras.

A busca procura em todos os chats e pode filtrar por modo, personagem, remetente e data.

O menu de ordenação (**Sort chats**) tem estas opções:

| Opção | Ordem |
| --- | --- |
| **Custom** | A ordem das suas pastas. |
| **Manual order** (ordem manual) | Os chats na ordem em que você os arrasta. Pelo teclado, coloque o foco em um chat e pressione <kbd>Alt</kbd>+<kbd>Up</kbd> ou <kbd>Alt</kbd>+<kbd>Down</kbd>. |
| **Recent** (recentes) | A atividade mais recente primeiro. Este é o padrão. |
| **Newest** (mais novos) | Os criados mais recentemente primeiro. |
| **Oldest** (mais antigos) | Os mais antigos primeiro. |
| **A-Z** e **Z-A** | Por nome. |

Quando algum chat da aba tem uma tag, aparece um botão **Tags (N)**. Clique nele para abrir a lista de tags:

- Clique em uma tag para mostrar só os chats com ela. Clique de novo para ocultar os chats com ela (a tag aparece como **− tag**). Um terceiro clique a remove do filtro.
- Com várias tags, escolha **Any (OR)** (qualquer: OU) para mostrar chats com qualquer uma delas, ou **All (AND)** (todas: E) para chats com todas elas.
- Clique em **Clear** (limpar) para remover todos os filtros de tags.

Este painel não pode acrescentar tags a um chat.

<a id="selecting-multiple-chats"></a>

## Como selecionar vários chats

1. Clique em **More actions** (mais ações, o botão **⋯** ao lado do menu de ordenação) e depois em **Select chats** (selecionar chats).
2. Clique em cada chat que você quer. As linhas mostram uma caixa de seleção em vez de abrir o chat.
3. Use a barra na parte de baixo, que mostra quantos chats estão selecionados.

**Export** baixa os chats selecionados em um único arquivo `.zip` de arquivos `.jsonl` (veja [Exportar vários chats de uma vez](export-import.md#export-several-chats-at-once)). **Delete** pede confirmação na janela **Delete Chats** (excluir chats) e depois os remove. **Move** coloca os chats em uma pasta que você escolhe. Para sair do modo de seleção, clique em **Done** na barra ou escolha **More actions → Cancel selection** (mais ações → cancelar seleção). Mudar de aba também limpa a seleção.

<a id="applying-a-profile-to-several-chats"></a>

### Aplique um perfil a vários chats

Nas abas Conversation e Roleplay, **Profile** (perfil) aplica um [perfil de configurações](settings-profiles.md) a todos os chats selecionados. Escolha **Default** (padrão) para devolvê-los às configurações padrão, o que desativa as mensagens autônomas. A consciência entre chats vem ativada por padrão, então aplicar **Default** a mantém ativada. Para desativar as duas em vários chats de uma vez, salve um perfil com as duas desativadas e aplique esse.

1. Selecione os chats e depois clique em **Profile**.
2. Escolha um perfil na lista.
3. Confirme na caixa de diálogo.

Os chats adotam as configurações do perfil e passam a usar esse perfil. Suas mensagens, personagens, modelo, preset de prompt e persona continuam como estão. Para trocar também o modelo, o preset de prompt e a persona pelos do perfil, marque **Also switch their Model, prompt preset and persona to the profile's** antes de confirmar. Os lorebooks do perfil são adicionados a cada chat.

Se um chat não puder ser alterado, ele continua selecionado e uma mensagem informa quantos chats foram alterados, para você tentar de novo.

## Chats recentes na tela inicial

A tela inicial tem um widget **Recent Chats** (chats recentes) com os seus chats mais recentes. Cada um mostra o nome, um selo do modo e a última mensagem. Clique em um chat para abri-lo. Sem nenhum chat, o widget mostra **Your chats will show here** (os seus chats vão aparecer aqui). Veja [Widgets da tela inicial](../home/welcome.md#home-widgets).

## Guias relacionados

- [Exportar e importar chats](export-import.md): formatos de arquivo, importação e exportação em lote.
- [Ramificações de chat](branches.md): grupos de ramificações e exclusão de ramificações.
- [Perfis de configurações](settings-profiles.md): os perfis que você pode aplicar a muitos chats.
- [Janelas, painéis e layouts](windows-and-layouts.md#float-a-panel-beside-your-work-computer): abrir **Chats** em sua própria janela flutuante.
