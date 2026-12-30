# Organizando a biblioteca de personagens

O painel **Characters** (personagens) é a lista do painel lateral com todos os personagens que você criou ou importou. Use o painel para buscar, ordenar, agrupar personagens em pastas, marcar favoritos, filtrar por tags e exportar ou excluir vários de uma vez.

## O painel Characters

No topo do painel, você pode:

- Clicar em **Download** (baixar) para abrir o [Card browser](bot-browser.md) e encontrar personagens em sites públicos.
- Clicar em **Add** (adicionar) para abrir a janela **Create character** (criar personagem).
- Clicar em **Import / Export** (importar / exportar) para importar arquivos de personagem ou exportar vários personagens. Veja [Importar e exportar cards de personagem](import-export.md).
- Clicar em **More actions** (mais ações, o botão **⋯** ao lado do menu de ordenação) e escolher **Select characters** (selecionar personagens) para ligar o modo de seleção e agir em lote.

Cada linha mostra o avatar, o nome, uma linha de título opcional, o criador e a versão, até 3 tags e uma estimativa aproximada de tokens. Um pequeno selo de estrela marca um favorito. Passe o mouse sobre uma linha para ver **Duplicate** (duplicar) e **Delete** (excluir). Se você tiver muitos personagens, clique em **Load more** (carregar mais), no rodapé, para carregar a próxima página.

### Visualização em grade

Os botões **List view** (visualização em lista) e **Grid view** (visualização em grade) ficam no fim do título **Characters**, acima da lista. O Marinara lembra sua escolha em cada painel.

A grade mostra uma imagem de cada personagem, com mais colunas quanto mais largo o painel. Arraste o controle deslizante **Picture size** (tamanho das imagens), ao lado dos botões, para deixar as imagens menores ou maiores, de 10% a 300%. O botão **Full screen** (tela cheia) no cabeçalho do painel abre a grade na janela inteira. No celular esse botão não aparece. Pressione **Escape** ou o botão de fechar para voltar. Abrir um editor também a fecha. Clique em uma imagem para ver o card maior. Ali, **Edit character** (editar personagem) abre o editor e **Chat now** (conversar agora) inicia um chat.

### Deixar o painel Characters flutuando (computador)

Clique em **Float Characters** (deixar Characters flutuando) no cabeçalho do painel (o botão de picture-in-picture), ou puxe o cabeçalho com firmeza, para abrir o painel em uma janela própria ao lado do seu trabalho. Com o painel esticado na largura, a lista mostra as linhas em duas colunas, e em três numa janela muito larga. Mover, encaixar e fechar funcionam como em Settings: veja [Deixar um painel flutuando ao lado do seu trabalho](../chats/windows-and-layouts.md#float-a-panel-beside-your-work-computer).

<a id="search"></a>

## Busca

Digite na caixa de busca no topo. O texto de exemplo é **Search characters/tags** (buscar personagens/tags). O texto simples é comparado com o nome, o título, a descrição e as tags do personagem, sem diferenciar maiúsculas de minúsculas. Digitar `knight` mostra todos os personagens com "knight" em qualquer um desses campos.

| Busca | O que encontra |
| --- | --- |
| `male genshin` ou `male,genshin` | Cards que têm as duas tags exatas. |
| `male "Modern AU"` | Coloque entre aspas uma tag que tenha espaços ou vírgulas. |
| `-tag:"slow burn"` | Esconde todo card com essa tag, mesmo que o resto da busca corresponda. |
| `-vampire` | O mesmo, para uma tag de uma palavra só. As aspas podem ficar de fora. |
| `mage -tag:"villain"` | Cards que correspondem a "mage", sem os que têm a tag "villain". |

A busca comum por frases continua funcionando. A mesma busca funciona para personas.

## Ordenação

Escolha uma ordem no menu suspenso de ordenação, ao lado da caixa de busca.

| Opção | O que faz |
| --- | --- |
| **Manual order** (ordem manual) | A ordem que você mesmo definiu. |
| **A-Z** | Nomes de A a Z. |
| **Z-A** | Nomes de Z a A. |
| **Newest** | Os criados mais recentemente primeiro. |
| **Oldest** | Os criados há mais tempo primeiro. |
| **Favorites** | Favoritos primeiro, depois o resto. |
| **Most tokens** (mais tokens) | Primeiro os cartões maiores, pelo tamanho estimado exibido em cada linha. As pastas são ordenadas pelo total dos seus cartões. |
| **Fewest tokens** (menos tokens) | Primeiro os cartões menores. |

A ordenação por tamanho ajuda a encontrar cartões para encurtar ou ampliar. A contagem estima o tamanho do texto do próprio cartão, sem usar o tokenizador do modelo. Personas, lorebooks e presets de prompt oferecem as mesmas duas opções.

Para definir uma ordem manual, arraste uma linha para cima ou para baixo, ou pressione <kbd>Alt</kbd>+<kbd>Up</kbd> ou <kbd>Alt</kbd>+<kbd>Down</kbd> em uma linha com foco. Qualquer um dos dois muda a ordenação para **Manual order**.

## Pastas

As pastas agrupam personagens relacionados, por exemplo por história ou série, para que uma lista longa fique mais fácil de percorrer. O uso é opcional.

1. Clique em **New folder** (nova pasta), digite um nome e clique em **Create** (criar).
2. Para renomear a pasta depois, dê um duplo clique ou um toque duplo nela, ou selecione-a e pressione <kbd>F2</kbd>. Digite o novo nome e pressione <kbd>Enter</kbd>.
3. Arraste a linha de um personagem para cima da pasta para colocá-lo dentro dela. Assim que existir uma pasta, uma linha de ajuda mostra **Drag and drop characters to folders, double-click or double-tap to rename**.

Para tirar um personagem, passe o mouse sobre a linha dele dentro da pasta e clique no botão de remover da pasta, ou arraste-o para fora. Clique em uma pasta para expandir ou recolher. O número ao lado do nome indica quantos personagens ela tem.

Em uma tela sensível ao toque, mantenha uma linha pressionada para pegá-la e depois arraste. Um swipe normal continua rolando a lista.

Para mover vários de uma vez, segure uma linha e toque em outras linhas com um segundo dedo para adicioná-las a uma pilha. Depois, arraste a pilha para uma pasta.

Para excluir uma pasta, passe o mouse sobre ela e clique no botão de lixeira dela. Uma pasta com personagens pede confirmação: **Delete "name"? Its N characters will stay in the library and move out of the folder.** Uma pasta vazia é removida na hora. Excluir uma pasta nunca exclui os personagens que estão dentro dela.

<a id="folders-inside-folders"></a>

### Pastas dentro de pastas

Uma pasta pode conter outras pastas, até seis níveis de profundidade. Por exemplo, uma pasta **Fantasia** pode ter uma pasta para cada série. As pastas se aninham do mesmo jeito nos painéis Characters, Personas, Lorebooks, Agents e Presets, em **Connections** (Conexões) e na lista de chats.

- Para criar uma pasta dentro de outra, passe o mouse sobre a pasta, clique em **New subfolder** (nova subpasta) e digite um nome. Em **Connections**, **New subfolder** e **Move folder** (mover pasta) ficam no menu **⋯** da pasta.
- Para colocar uma pasta dentro de outra, arraste-a para cima do nome dessa pasta. Se, em vez disso, você soltá-la acima ou abaixo de uma pasta, ela fica ao lado dessa pasta, no mesmo nível.
- Ou passe o mouse sobre a pasta, clique em **Move folder** e escolha para onde ela vai. **Top level** (nível superior) tira a pasta de todas as pastas. Você só pode mover pastas de regex, de ferramentas e de perfis com **Move folder**.

Fechar uma pasta esconde as pastas que estão dentro dela. O número ao lado de uma pasta conta os itens nela e nas subpastas dela. Uma busca abre todas as pastas no caminho até um resultado. Os seletores, como os de presets e de lorebooks nas configurações de um chat, também mostram as subpastas abaixo da pasta a que pertencem.

Excluir uma pasta que fica dentro de outra move o que ela continha, inclusive as subpastas, para essa outra pasta. Excluir uma pasta do nível superior move as subpastas dela para o nível superior.

Uma pasta não pode ficar dentro de si mesma nem de uma das próprias subpastas, nem passar de seis níveis. Marinara diz o motivo quando você tenta.

### Usar uma pasta como equipe de chat em grupo

Cada pasta também é uma equipe salva para chats em grupo. Quando você monta um chat com mais de um personagem, **Add all** (adicionar todos) em uma pasta no seletor de personagens adiciona todos os personagens dela em uma única etapa. Veja [Chats em grupo e conversas em grupo](../chats/group-chats.md).

## Favoritos e tags

### Favoritos

Abra um personagem e clique na estrela **Favorite** (favorito) para ativar ou desativar. Não é possível marcar pela lista do painel. Os favoritos mostram um pequeno selo de estrela. Abaixo da caixa de busca, três botões filtram a lista:

- **All** mostra todos os personagens.
- **Favs** mostra só os favoritos.
- **Non-favs** mostra só os personagens que não são favoritos.

Você também pode escolher **Favorites** no menu suspenso de ordenação para levar os favoritos para o topo.

### Tags

As tags são etiquetas como `fantasy` ou `slow burn`. Você as adiciona no editor de personagem. Veja [Informações básicas](creating-and-editing-characters.md#basics). No painel, clique em um chip de tag em qualquer linha para filtrar a lista aos personagens que compartilham essa tag.

Quando os seus personagens têm tags, aparece um botão **Tags** com uma contagem, como **Tags (12)**. Clique nele para abrir a lista completa:

- Clique em uma tag para incluí-la como filtro. Clique de novo para excluí-la do resultado e uma terceira vez para limpar.
- Com várias tags incluídas, **All (AND)** (o padrão) mostra os personagens que têm todas elas. **Any (OR)** mostra os que têm pelo menos uma.
- Clique no botão de lixeira de uma tag para excluí-la de todos os personagens que a têm. Marinara pede confirmação: **Remove tag "name" from all characters?**
- **Clear** (limpar) aparece assim que um filtro de tag está ativo. Clique nele para limpar os filtros de tag.

Você também pode excluir uma tag do resultado com `-tag:` na caixa de busca, como mostrado em [Busca](#search).

<a id="export-or-delete-many-characters"></a>

## Exportar ou excluir vários personagens

1. Clique em **More actions** (o botão **⋯** ao lado do menu de ordenação) e depois em **Select characters**. Uma caixa de seleção aparece em cada linha.
2. Clique nos personagens que você quer. O cabeçalho do painel mostra quantos estão selecionados.
3. Use a barra de ações no rodapé.

A barra de ações tem estes botões:

- **Move** (mover) coloca os personagens selecionados em uma pasta.
- **Tags** adiciona, remove ou renomeia tags em todos eles.
- **Export** (exportar) abre a janela **Export character** (exportar personagem), onde você escolhe um formato. Marinara baixa um zip com um arquivo por personagem, ou apenas o arquivo daquele personagem quando só um está selecionado. Veja [Exportar vários personagens de uma vez](import-export.md#export-many-characters-at-once).
- **Delete** remove os personagens selecionados. Marinara pede confirmação antes: **Delete N characters?**

No modo de seleção, você também pode arrastar juntos os personagens selecionados para dentro de uma pasta. Para os formatos de arquivo, veja [Importar e exportar cards de personagem](import-export.md).

## Guias relacionados

- [Importar e exportar cards de personagem](import-export.md)
- [Criando e editando personagens](creating-and-editing-characters.md)
- [Chats em grupo e conversas em grupo](../chats/group-chats.md)
