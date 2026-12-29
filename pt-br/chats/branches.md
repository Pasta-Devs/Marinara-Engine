# Ramificações de chat

Uma ramificação é uma cópia de um chat até uma mensagem. Use-a para testar um caminho diferente enquanto o original fica a salvo.

Todas as ramificações de um chat ficam agrupadas. Na lista de chats, o chat mantém uma única linha e mostra um contador de ramificações. Quando pelo menos uma ramificação do grupo registra de qual chat veio, clique no contador para abrir a árvore; uma ramificação sem esse registro fica diretamente abaixo do chat. Se nenhuma ramificação do grupo tem o registro (ramificações antigas ou importadas), o grupo continua em uma só linha; abra as ramificações dele em **Chat branches** (ramificações do chat). Uma ramificação criada a partir de outra ramificação aparece aninhada abaixo dela na árvore. Cada ramificação tem um nome de exibição e a hora em que esteve ativa pela última vez, então você pode rotulá-las como "final feliz" e "final sombrio". O nome de exibição é independente do nome do chat. Um grupo de Game mantém uma só linha, porque suas entradas são sessões numeradas de Game, não ramificações.

## Ramificar a partir daqui

1. Toque na mensagem (no computador, aponte o mouse para ela) para mostrar a barra de ações da mensagem.
2. Clique em **Branch from here** (ramificar a partir daqui), o pequeno ícone de ramificação.

Marinara copia o chat até aquela mensagem, incluindo ela, para uma nova ramificação. Em Conversation e Roleplay, a janela **Create a new branch?** (criar uma nova ramificação?) primeiro sugere um nome baseado na mensagem. Mantenha o nome ou digite outro e clique em **Create branch** (criar ramificação). Em Game, a nova ramificação se chama **New Branch**. Você pode renomeá-la depois.

A ramificação:

- Mantém o mesmo modo, os mesmos personagens, a persona, o preset de prompt e a conexão.
- Usa as mesmas **Card field alternatives** (alternativas dos campos do card) do chat de origem. Mudar uma delas na ramificação não altera o chat de origem. Veja [Use um campo alternativo em chats selecionados](../characters/creating-and-editing-characters.md#use-an-alternative-field-in-selected-chats).
- Copia todas as mensagens, com todos os swipes e a informação de qual swipe estava ativo. Veja [Ações de mensagem](messages.md).
- Copia o estado de tracker e de jogo ligado às mensagens copiadas.
- Mantém os dados do Advanced memory em um chat de Roleplay. As memórias de cenas anteriores já concluídas ainda podem ser recuperadas. A cena a partir da qual você ramifica volta a ser a cena em andamento, e as memórias antigas dela são descartadas. Veja [Advanced memory recall](../agents/advanced-memory.md#prepare-existing-history).
- Fica na mesma pasta de chats que o chat de origem.

Os resumos diários e semanais não são copiados. Os resumos contínuos que abrangem apenas mensagens copiadas são copiados. Os resumos que cruzam o ponto da ramificação, e os resumos antigos sem dados de mensagem, ficam de fora, e a ramificação cria novos resumos.

Se não funcionou: **Branch from here** não aparece em um chat de cena. Os chats de cena têm **Clone from here** (clonar a partir daqui) no lugar. Veja [Cenas: criando uma ramificação do roleplay](../roleplay/scenes.md).

## A seção Chat branches

Abra **Chat settings** (configurações do chat) e expanda **Chat branches**, abaixo de **Chat name** (nome do chat). O cabeçalho da seção mostra o número de ramificações. No computador, você pode destacá-la em uma janela própria. Veja [Destacar uma seção em uma janela própria](windows-and-layouts.md#pop-a-section-out-into-its-own-window).

A seção lista todas as ramificações do chat, com a que você está vendo em primeiro lugar. Cada linha mostra o nome de exibição e a hora da última atualização. Clique em uma linha para trocar para aquela ramificação.

Botões acima da lista:

| Botão | O que faz |
| --- | --- |
| **Branch graph** (gráfico de ramificações) | Abre a janela do gráfico. Veja abaixo. |
| **JSONL**, **Text** (texto), **Markdown**, **Story** (história) | Exportam a ramificação que você está vendo. Veja [Exportar e importar chats](export-import.md). |
| **Export a range** (exportar um intervalo) | Exporta uma parte do chat. Não aparece no Game. Veja [Exportar e importar chats](export-import.md#export-part-of-a-chat). |
| **Import** (importar) | Adiciona um arquivo `.jsonl` como nova ramificação. Veja [Importar um chat como nova ramificação](export-import.md#import-a-chat-as-a-new-branch). |
| **Stats** (estatísticas) | Abre as estatísticas do chat para a ramificação que você está vendo. |

### Ver o gráfico de ramificações

O gráfico mostra onde cada ramificação se separou, algo que a lista não mostra.

1. Abra **Chat branches** e clique em **Branch graph**. Clique nele de novo para fechar o gráfico.

O gráfico abre em uma janela própria, que você pode mover e redimensionar. No celular, ele abre como um painel. Cada chat do grupo ganha uma linha, na mesma ordem da lista de chats. As mensagens seguem da esquerda para a direita, um ponto por mensagem.

- Pontos cinza são as suas mensagens, pontos na cor de destaque são respostas dos personagens e círculos vazados são mensagens do narrador ou do sistema.
- A linha de uma ramificação mostra apenas as próprias mensagens. Uma linha a liga à mensagem a partir da qual ela foi criada.
- Uma ramificação sem ponto de separação registrado é desenhada a partir do chat do topo, com uma linha tracejada, e a legenda mostra **Fork not recorded** (ponto de ramificação não registrado). Isso vale para ramificações antigas e para ramificações cujo chat de origem foi excluído.
- Trechos longos sem nenhuma separação são recolhidos em um marcador **··· N ···**, em que N é o número de mensagens ocultas. Clique nele para mostrá-las. **Expand all** (expandir tudo) abre todos os trechos, e **Collapse long runs** (recolher trechos longos) os recolhe de novo.
- Os pontos de separação e a mensagem mais recente de cada ramificação têm um círculo. Toque nele, aponte o mouse para ele ou coloque o foco nele com o teclado para ver o número da mensagem, quem a escreveu e o começo do texto.
- Clique no nome ou na linha de uma ramificação para trocar para ela. A ramificação que você está vendo fica destacada.

O gráfico se atualiza quando você cria uma ramificação, renomeia ou exclui um chat, e logo depois que novas mensagens chegam.

### Renomear uma ramificação

1. Em **Chat branches**, clique no botão de lápis na linha da ramificação.
2. Na caixa de diálogo **Rename branch** (renomear ramificação), com o texto "Set a display name for this chat branch.", digite um nome novo.
3. Clique em **Rename** (renomear).

Um nome vazio ou não alterado é ignorado.

<a id="delete-a-branch"></a>

### Excluir uma ramificação

1. Em **Chat branches**, clique no botão de lixeira na linha da ramificação.
2. Na caixa de diálogo **Delete branch** (excluir ramificação), que pergunta "Delete this branch? Messages will be lost.", clique em **Delete** (excluir).

Isso remove apenas essa ramificação e as mensagens dela. As outras ramificações continuam lá.

Com duas ou mais ramificações, **Delete all branches** (excluir todas as ramificações) aparece na parte de baixo da seção. Ele pergunta "Delete all N branches? This cannot be undone." Confirme com **Delete all** (excluir tudo). Você também pode começar pela lista de chats, em que excluir um chat com ramificações oferece **Delete this branch only** (excluir só esta ramificação) e **Delete all N Branches** (excluir todas as N ramificações). Veja [Como gerenciar a lista de chats](managing-chats.md#delete-a-chat).

### Importar um arquivo como nova ramificação

**Import** em **Chat branches** adiciona um arquivo `.jsonl` do SillyTavern ou do Marinara ao chat aberto como uma nova ramificação. Veja [Importar um chat como nova ramificação](export-import.md#import-a-chat-as-a-new-branch).

## Como as ramificações são ligadas

Esta seção é para quem desenvolve sobre os dados das ramificações.

- Cada ramificação registra o chat de origem imediato e a mensagem em que a ramificação foi criada. Tanto o ID da mensagem de origem quanto o ID da cópia dela são mantidos, então as integrações conseguem encontrar o limite da ramificação mesmo que as mensagens copiadas recebam novos IDs.
- Ramificar uma ramificação registra essa ramificação como a ramificação pai, não a raiz original.
- Assim que pelo menos uma ramificação de um grupo registra a origem, clicar no contador na lista de chats abre a árvore. Uma ramificação de origem desconhecida fica diretamente abaixo do chat. Um grupo sem nenhuma origem conhecida mantém uma só linha, e as ramificações dele são acessadas por **Chat branches**.
- Excluir um chat pai não muda a origem registrada dos filhos dele. Excluir o grupo inteiro exclui todos os chats do grupo.

## Guias relacionados

- [Exportar e importar chats](export-import.md): exportar uma ramificação ou importar uma de um arquivo.
- [Como gerenciar a lista de chats](managing-chats.md): grupos de ramificações na lista de chats.
- [Cenas: ramificar um Roleplay](../roleplay/scenes.md): **Clone from here** em chats de cena.
- [Ações de mensagem](messages.md): swipes, que uma ramificação copia.
