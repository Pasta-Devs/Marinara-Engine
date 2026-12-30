# Visão geral dos lorebooks

O lorebook é um conjunto de fatos do mundo que a IA lê quando as palavras-chave deles aparecem no chat. Use um para lugares, facções, histórias de fundo e regras, para não precisar repeti-los em toda mensagem.

Cada lorebook guarda entradas. A entrada tem palavras-chave de gatilho e um bloco de texto. Quando uma palavra-chave aparece nas mensagens recentes, Marinara acrescenta o texto da entrada ao prompt, o texto enviado ao modelo para uma resposta. Em outras ferramentas, os lorebooks também se chamam World Info.

Por exemplo, uma entrada com a palavra-chave `Eldoria` e o texto abaixo faz a IA conhecer a cidade sempre que alguém a menciona.

```text
Eldoria is a rainy port city ruled by a council of nine merchants.
```

A correspondência por palavra-chave funciona com qualquer modelo e não exige configuração. Para fazer a correspondência pelo sentido, em vez das palavras exatas, veja [Busca semântica para lorebooks](semantic-search.md).

## Como criar um lorebook e adicionar uma entrada

1. Abra o painel **Lorebooks** pela barra superior.
2. Clique em **Add** (adicionar, o ícone de mais). A janela **Create lorebook** (criar lorebook) abre.
3. Digite um **Name** (nome). Esse campo é obrigatório.
4. Acrescente uma **Description** (descrição), se quiser.
5. Escolha uma **Category** (categoria). O padrão é **Other**. Se você vai vincular este lorebook a um personagem, escolha **Character**, porque o seletor do personagem lista só essa categoria.
6. Opcional: ative **Vectors** (vetores) para que as entradas também correspondam por significado depois de vetorizadas. O valor inicial segue **Settings → Advanced → Features → Vectors on for new lorebooks** (Configurações → Avançado → Recursos → Vetores ativados para novos lorebooks), que fica desativado até você mudar. Veja [Busca semântica para lorebooks](semantic-search.md).
7. Clique em **Create lorebook**. O novo lorebook aparece na lista.
8. Clique na linha do lorebook. O editor de página inteira abre.
9. Clique na aba **Entries** (entradas).
10. Clique em **Add entry** (adicionar entrada). Aparece uma linha de entrada nova e vazia.
11. Digite um nome na linha, como `Eldoria`, e clique na linha para abri-la.
12. Em **Primary keys** (chaves primárias), digite `Eldoria` e pressione <kbd>Enter</kbd>.
13. Em **Content** (conteúdo), escreva o texto para a IA.

A entrada é salva automaticamente pouco depois que você para de digitar, e aparece **Saved automatically**. A partir daí, a entrada entra no prompt sempre que a palavra-chave dela corresponde. Para palavras-chave, posição e momento de acionar, veja [Entradas de lorebook: chaves, posição e momento de acionar](entries.md).

Se não funcionou: confira se o lorebook está ativo no chat (veja abaixo), se o botão liga/desliga **Enabled** (ativado) dele está ligado e se a palavra-chave aparece nas últimas mensagens. Marinara varre só a quantidade de mensagens definida em **Scan depth**.

## Como deixar um lorebook ativo em um chat

A IA recebe as entradas de um lorebook só quando o lorebook está ativo no chat aberto. Há três formas.

| Forma | Onde definir | Ativo em |
| --- | --- | --- |
| Global | Botão liga/desliga **Global** na aba **Overview** (visão geral) do lorebook | Todos os chats |
| Vinculado | Aba **Overview** do lorebook, ou o editor de personagem ou de persona | Chats com aquele personagem ou aquela persona |
| Adicionado a um chat | **Chat settings → Lorebooks**, ou o botão de chat em uma linha do painel **Lorebooks** | Só aquele chat |

Um mesmo lorebook não pode ser global e vinculado ao mesmo tempo. Ao ativar **Global**, os vínculos dele com personagens e personas são removidos quando você salva.

Para dar a outro lorebook os mesmos vínculos, clique em **Copy links** (copiar vínculos) na aba **Overview**, abra o outro lorebook, clique em **Paste links** (colar vínculos) e salve. Colar acrescenta vínculos aos que o lorebook já tem.

Um lorebook ativo ainda precisa do botão **Enabled** ligado. Para os vínculos, veja [Vincular lorebooks a personagens e personas](linking-to-characters.md).

## As configurações da aba **Overview**

Abra um lorebook e clique em **Overview** para definir o comportamento do lorebook inteiro.

| Configuração | O que faz | Padrão |
| --- | --- | --- |
| **Scan depth** | Quantas mensagens recentes Marinara verifica em busca de palavras-chave. 0 varre o chat inteiro. | 2 |
| **Token budget** | O máximo de tokens que este lorebook pode acrescentar a uma resposta. 0 significa sem limite. | 2048 |
| **Entry limit** | O máximo de entradas que este lorebook pode acrescentar a uma resposta. Faixa de 1 a 1000. | 100 |
| **Max depth** | Passagens extras de recursão. Só aparece com **Recursive** ativado. Faixa de 1 a 10. | 3 |

Os tokens são pedacinhos de texto que os modelos contam; em inglês, cerca de três quartos de uma palavra. Para saber o que cada limite faz e o que significa recursão, veja [Orçamento de tokens e recursão em lorebooks](token-budgets.md).

A aba também tem estes botões liga/desliga.

- **Enabled** liga ou desliga o lorebook inteiro. Vem ligado por padrão.
- **Global** deixa o lorebook ativo em todos os chats.
- **Recursive** permite que o texto de uma entrada ativada acione outras entradas. Vem desligado por padrão.
- **Vectors** permite que as entradas também correspondam por significado. Um lorebook novo começa com o valor de **Vectors on for new lorebooks** em **Settings → Advanced → Features** (desativado por padrão), ou com a escolha que você fez na janela **Create lorebook**. As palavras-chave continuam funcionando nos dois casos.

O painel **Semantic search (embeddings)**, abaixo dos botões liga/desliga, é tratado em [Busca semântica para lorebooks](semantic-search.md).

## Adicione uma imagem ao lorebook

A imagem aparece no painel **Lorebooks** e nos seletores de lorebooks.

1. Abra o lorebook e fique na aba **Overview**. **Image** (imagem) é a primeira seção.
2. Clique em **Upload image** (enviar imagem) e escolha um arquivo, ou clique em **Generate with AI** (gerar com IA) para criar uma capa com sua conexão de geração de imagens. **Generate with AI** fica desativado até você configurar uma conexão.
3. Arraste o quadrado sobre a imagem para escolher a parte que aparece e arraste os cantos dele para redimensioná-lo. A prévia circular mostra o resultado.
4. Clique em **Save** (salvar).

Uma imagem nova começa sem recorte. Para remover a imagem, clique em **Remove** (remover).

## O painel **Lorebooks**

No topo do painel, **Download** (baixar) abre o Card browser com lorebooks para baixar (veja [Importar e exportar lorebooks](import-export.md#download-a-lorebook-from-chub)).

Abaixo deles há dois botões.

- **Add** abre a janela **Create lorebook**.
- **Import / Export** (importar / exportar) importa arquivos de lorebook ou exporta lorebooks. Veja [Importar e exportar lorebooks](import-export.md).
- **More actions** (mais ações, os três pontos) tem **Select lorebooks** (selecionar lorebooks), que liga a seleção múltipla, para você ativar (**Enable**), desativar (**Disable**), mover (**Move**), exportar (**Export**) ou excluir (**Delete**) vários lorebooks de uma vez.

Abaixo dos botões:

- **Search lorebooks** (buscar lorebooks) filtra por nome, descrição, nomes de personagem ou persona vinculados e tags.
- **Sort order** (ordem de exibição) oferece **Manual order**, **A-Z**, **Z-A**, **Newest**, **Oldest**, **Most tokens** (mais tokens) e **Fewest tokens** (menos tokens). A ordenação por tamanho usa o tamanho estimado de todas as entradas do lorebook, inclusive as desativadas. Cada linha também mostra essa estimativa. Com **Manual order** (ordem manual), arraste os lorebooks para o lugar, ou use <kbd>Alt</kbd>+<kbd>Up</kbd> e <kbd>Alt</kbd>+<kbd>Down</kbd>.
- **New folder** (nova pasta) cria uma pasta de biblioteca. Arraste um lorebook para cima dela. No celular, segure o lorebook e depois arraste. Essas pastas são diferentes das pastas de entradas dentro de um lorebook. As pastas podem conter pastas: veja [Pastas dentro de pastas](../characters/library-organization.md#folders-inside-folders).

Cada linha tem um botão que adiciona o lorebook ao chat aberto, **Copy** (duplica o lorebook) e **Delete** (excluir). Eles aparecem quando você passa o mouse sobre a linha e ficam sempre visíveis no celular. Um lorebook desativado mostra o selo **OFF**. Clique na imagem para enviar uma ou substituí-la.

### Visualização em grade

Os botões **List view** (visualização em lista) e **Grid view** (visualização em grade) ficam no fim do título **Lorebooks**, acima da lista. A grade mostra uma imagem de cada lorebook, com mais colunas quanto mais largo o painel. Arraste o controle deslizante **Picture size** (tamanho das imagens), ao lado dos botões, para deixar as imagens menores ou maiores, de 10% a 300%. O botão **Full screen** (tela cheia) no cabeçalho do painel abre a grade na janela inteira. No celular esse botão não aparece. Pressione **Escape** ou o botão de fechar para voltar. Abrir um editor também a fecha.

Clique em uma imagem para ver o lorebook maior. **Edit lorebook** (editar lorebook) abre o editor. **Active** (ativo) liga ou desliga o lorebook em todos os chats, assim como o botão **Enabled**.

### Deixar o painel Lorebooks flutuando (computador)

Clique em **Float Lorebooks** (deixar Lorebooks flutuando) no cabeçalho do painel, o botão de picture-in-picture, ou arraste o cabeçalho com firmeza, para abrir o painel em uma janela própria ao lado do seu trabalho. Com o painel esticado na largura, a lista mostra as linhas em duas colunas, e em três numa janela muito larga. Mover, encaixar e fechar funcionam como em Settings: veja [Deixar um painel flutuando ao lado do seu trabalho](../chats/windows-and-layouts.md#float-a-panel-beside-your-work-computer).

### Categorias

A categoria é um rótulo para a sua biblioteca. Ela não muda quando o lorebook é acionado. As abas são **All**, **Active** (lorebooks relevantes para o chat aberto), **World**, **Character**, **NPC**, **Spellbook** e **Other**. Você pode trocar a categoria de um lorebook na aba **Overview** dele, onde **Other** se chama **Uncategorized**.

## Salve um conjunto de lorebooks

Um conjunto de lorebooks é um grupo nomeado de lorebooks que você usa juntos, como os lorebooks de um cenário. Você escolhe o grupo inteiro de uma vez, em vez de cada lorebook. Um conjunto faz referência aos seus lorebooks e não os copia.

1. No painel **Lorebooks**, clique em **New set** (novo conjunto). O conjunto novo abre em **Lorebook sets** (conjuntos de lorebooks).
2. Digite um nome em **Set name** (nome do conjunto).
3. Clique em **Choose lorebooks** (escolher lorebooks) e marque os lorebooks do conjunto. Cada mudança é salva automaticamente.

Para editar um conjunto depois, clique nele em **Lorebook sets**. O botão **Delete set** (excluir conjunto) dele remove o conjunto, e os lorebooks dele continuam na sua biblioteca. Um lorebook que você exclui sai de todos os conjuntos.

Escolha um conjunto em **Use a saved set** (usar um conjunto salvo), acima de **Choose lorebooks**. O campo aparece quando você tem um conjunto, nestes lugares:

- A etapa **Attach lorebooks** (anexar lorebooks) de um novo roleplay.
- Os lorebooks de fonte fixos de um agente, como os do Knowledge Router. Veja [Fontes de conhecimento: agentes Retrieval e Router](../agents/knowledge-sources.md#choose-the-sources).

Escolher um conjunto substitui os lorebooks escolhidos ali. Depois você pode acrescentar ou remover lorebooks para aquele chat ou agente, e o conjunto salvo não muda.

## Guias relacionados

- [Entradas de lorebook: chaves, posição e momento de acionar](entries.md)
- [Orçamento de tokens e recursão em lorebooks](token-budgets.md)
- [Busca semântica para lorebooks](semantic-search.md)
- [Vincular lorebooks a personagens e personas](linking-to-characters.md)
- [Importar e exportar lorebooks](import-export.md)
- [Fontes de conhecimento: agentes Retrieval e Router](../agents/knowledge-sources.md)
