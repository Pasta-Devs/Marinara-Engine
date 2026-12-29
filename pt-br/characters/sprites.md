# Sprites de personagem (expressões e corpo inteiro)

O sprite é uma imagem do seu personagem para um humor, como feliz ou triste. Marinara mostra o sprite sobre a cena do chat. Faça upload dos seus próprios sprites, gere sprites com IA, limpe o plano de fundo deles e controle como eles aparecem.

Antes de começar: dê a cada arquivo o nome do humor, como `happy.png`, para que Marinara consiga escolhê-lo. Em um chat de Roleplay, os sprites também precisam do agente **Expression Engine** (um ajudante que escolhe o sprite) ativado. Veja [Como os sprites aparecem no chat](#how-sprites-show-up-in-your-chat).

Existem dois tipos de sprite:

- **Facial Expressions** (expressões faciais) são retratos para humores como feliz, triste ou bravo.
- **Full-body** (corpo inteiro) são imagens do corpo todo para poses como parado, andando ou em posição de combate.

Os sprites aparecem na tela no Roleplay Mode e no Game Mode, não nos chats de Conversation. Você pode fazer upload deles em qualquer modo, porque os sprites de um personagem estão disponíveis em todos os chats. A persona tem a mesma parte **Sprites**, e ela funciona do mesmo jeito.

## Encontre os sprites

1. Abra um personagem (ou uma persona) no editor dele.
2. Abra a seção **Images** e clique em **Sprites** no topo dela.
3. No topo, escolha uma categoria: **Facial Expressions**, **Full-body** ou **Clips**.

As seções abaixo explicam **Facial Expressions** e **Full-body**. **Clips** faz parte do recurso de chamadas e aparece quando ele está instalado. Veja [Chamadas de áudio e vídeo no Conversation](../conversation/calls.md).

<a id="upload-your-own-sprites"></a>

## Faça upload dos seus próprios sprites

Você pode fazer upload de imagens PNG, JPEG, GIF, WebP, AVIF e SVG. Arquivos PNG com transparência ficam melhores, porque a área vazia em volta do personagem continua transparente. Uma imagem de substituição inválida é recusada, e o sprite salvo continua.

### Faça upload de um ou mais sprites

1. Abra **Images → Sprites** e escolha **Facial Expressions** ou **Full-body**.
2. Clique em **Add sprites** (adicionar sprites).
3. Clique em **Upload images** (fazer upload de imagens), entre na sua pasta e selecione as imagens dela. Você pode selecionar várias juntas.
4. Na janela **Import images** (importar imagens), clique em **Import** (importar). **Cancel** (cancelar) não adiciona nada.

<a id="upload-a-whole-folder"></a>

O nome de cada arquivo vira o nome do sprite (o rótulo dele). Abra um sprite para renomeá-lo depois. Os novos sprites aparecem na grade, fora de qualquer pasta. Subpastas não são analisadas, então, para enviar uma pasta inteira, abra-a no seletor de arquivos e selecione todas as imagens dela. Use **New folder** (nova pasta) para organizar os sprites importados.

Para acrescentar um sprite de uma expressão comum, clique em um nome ao lado de **Quick add:** (adição rápida:) em **Add sprites** e escolha a imagem.

Se não funcionou: uma importação com falha ou parcial informa a falha, em vez de mostrar sucesso com zero imagens. Confira os tipos de arquivo acima.

<a id="name-variants"></a>

### Variantes de nome

| Nome do arquivo | O que significa |
| --- | --- |
| `happy_01.png`, `happy_blush.png` | Duas imagens felizes. Comece os dois nomes com `happy_`. |
| `happy_pajamas.png` | Feliz, de pijama. Coloque o humor primeiro e depois a roupa. |
| `angry_formalwear_soaked_01.png` | Bravo, com roupa formal, encharcado. Um número no final só marca outra versão da mesma imagem. |

O Expression Engine vê tanto a expressão (`happy`) quanto o nome completo (`happy_pajamas`). Se nenhum sprite corresponder a todas as palavras, a última palavra é descartada primeiro. Assim, se não houver `happy_pajamas_wounded`, é usado `happy_pajamas` e, depois, qualquer sprite happy.

<a id="how-sprites-show-up-in-your-chat"></a>

## Como os sprites aparecem no chat

Você escolhe quando e como os sprites aparecem nas configurações do chat, não no editor de personagem.

### Roleplay Mode

O agente Expression Engine comanda os sprites no Roleplay. O agente é um ajudante que roda junto com as respostas. Veja [Agentes: ajudantes de IA para os seus chats](../agents/agents-overview.md). Ele lê o humor de cada mensagem e escolhe um sprite de expressão correspondente. Adicione-o ao chat e instale-o em **Agent Organizer** (organizador de agentes) se ainda não o tiver. Veja [Referência dos agentes para download](../agents/built-in-agents.md#expression-engine).

Para os sprites aparecerem, tudo isto precisa ser verdade:

- O agente Expression Engine está ativado para o chat.
- Pelo menos um personagem, ou a persona, está escolhido como dono dos sprites.
- Pelo menos uma origem de sprite está ativada.

Abra **Chat Settings → Agents** (configurações do chat → agentes) e localize o cartão **Expression Engine**:

- **Sprite Source** (origem do sprite) é **Expressions**, **Full-body** ou as duas. As duas vêm ativadas por padrão, e pelo menos uma precisa continuar ativada.
- **Expression Avatars** substitui o pequeno avatar da mensagem pelo sprite de expressão correspondente. Vem desativado por padrão e só funciona no Roleplay.
- **Only show active sprites** (mostrar só os sprites ativos) mostra só os personagens do último resultado concluído e mantém os sprites atuais visíveis enquanto o próximo resultado é gerado.

### Game Mode

No Game Mode, um sprite de corpo inteiro aparece automaticamente para quem estiver falando ou lutando. Você não precisa do Expression Engine, só de sprites de corpo inteiro para aquele personagem. Veja [Game Mode: primeiros passos](../game/getting-started.md).

Um NPC com exatamente o mesmo nome de um dos seus cards de personagem também mostra os sprites desse card, sem entrar na sua equipe. Isso só funciona quando um único card tem esse nome. Um NPC que está na sua equipe como o personagem do próprio jogo não mostra nenhum. Veja [Recrutar e remover integrantes da equipe](../game/party-and-npcs.md#recruit-and-remove-party-members).

### Mova e redimensione os sprites

Assim que um dono de sprites está ativado, o cartão **Expression Engine** mostra **Sprite Layout** (disposição dos sprites).

1. Clique em **Arrange** e arraste cada sprite para onde quiser.
2. Clique em **Done**.

**Reset** limpa as suas posições e volta à disposição automática. **Default Side** é **Left** ou **Right** e começa em Left. Mudar essa opção inverte a disposição atual. **Apply to** permite definir a disposição para todos os personagens ou para um só.

Quatro controles deslizantes definem o tamanho e o nível de transparência. **Expression Size** e **Full-body Size** vão de 5% a 200%. **Expression Opacity** e **Full-body Opacity** vão de 0% a 100%. Os tamanhos e as opacidades começam em 100%.

<a id="generate-sprites-with-ai"></a>

## Gere sprites com IA

Antes de começar: adicione uma conexão de geração de imagens. Para sprites animados, você também precisa de uma conexão de vídeo. Veja [Conectando a um provedor de IA](../connections/connecting-to-a-provider.md).

1. Abra **Add sprites** e clique em **Generate Sprite**. A janela **Generate Sprites** abre.
2. Escolha uma origem no topo: **Expressions (Portrait)** ou **Full-body**.
3. Escolha uma **Image Generation Connection** (conexão de geração de imagens).
4. Se quiser, adicione **Reference Images** (imagens de referência), ou marque uma caixa para usar o avatar atual ou a [ficha de personagem](#character-sheet) como referência. Até quatro imagens são enviadas, e cada caixa marcada conta como uma. Quando o personagem já tem sprites, **Usar um sprite salvo como imagem de referência** fica ativado: o rosto em repouso (neutro, quando houver) é enviado com a requisição, para que os novos sprites se pareçam com os que você já tem.
5. Escreva uma **Appearance Description** (descrição da aparência). Ela é obrigatória, a menos que **Use the character sheet as a reference** (usar a ficha de personagem como referência) esteja marcada.
6. Se quiser, ative **Transparent sprite background** (fundo transparente do sprite). Marinara deixa o plano de fundo transparente. Um modelo que desenha imagens transparentes recebe esse pedido, e as bordas são mantidas exatamente como foram desenhadas. Qualquer outro modelo desenha um fundo liso verde, magenta ou ciano, diferente das cores da **Appearance Description**, e Marinara o remove. A linha abaixo da caixa informa qual caso se aplica. A conexão define quais modelos desenham imagens transparentes: veja [Fundos transparentes](../media/image-providers.md#transparent-backgrounds).
7. Defina **Expression Count** (ou **Pose Count**, para corpo inteiro) e escolha quais expressões ou poses criar.
8. Opcional, para expressões: marque **Flag faces that don't match their expression** (sinalizar rostos que não correspondem à expressão). Um [modelo de decisão que lê imagens](../connections/decision-models.md#features-that-look-at-pictures) analisa cada rosto depois de desenhado e marca com **Check** (verificar) os que talvez não mostrem a expressão esperada, para você desmarcar ou redesenhar. Cada rosto leva um instante. Sem um modelo assim, a caixa fica desativada.
9. Clique em **Generate**.

Quando as imagens chegarem, ative ou desative cada uma, renomeie e corte. Depois, salve as imagens selecionadas nos sprites do personagem. Se exatamente um sprite salvo naquela categoria tiver o rótulo gerado, salvar substitui a imagem dele e mantém a pasta e o identificador. Um sprite que você renomeou para outro rótulo não é substituído. Com rótulos duplicados em pastas diferentes, substitua à mão o sprite que você quer.

Na origem **Full-body**, se o personagem já tiver expressões em retrato, marque **Match existing expression sprites** para criar poses de corpo inteiro correspondentes a cada nome de expressão.

A geração pode levar alguns minutos, mais em serviços lentos. Espere em vez de começar de novo. Em alguns dispositivos, como certas instalações Android, a geração de sprites com IA e a limpeza do plano de fundo não estão disponíveis. O botão fica desativado e Marinara mostra o motivo.

### Retratos animados

Na origem **Expressions (Portrait)**, **Generate animated portraits** cria clipes curtos em movimento e transforma cada um em um sprite GIF em loop. O GIF é um arquivo de imagem que reproduz uma animação curta. Essa opção usa uma conexão de vídeo, não uma conexão de imagem. Veja [Expressões animadas](../media/animated-expressions.md).

## Limpe o plano de fundo dos sprites

O sprite fica melhor quando só o personagem aparece. Os sprites gerados usam transparência nativa quando o modelo tem suporte a ela. Caso contrário, Marinara remove uma cor de fundo uniforme e adaptativa, com borda suave, e limpa essa cor do cabelo, do tecido e de outros pixels parcialmente transparentes. Sprites antigos com fundo branco continuam funcionando.

Uma imagem que já tem fundo transparente nunca passa pela limpeza de novo: remover o fundo de novo só borraria bordas que já estão limpas. Quando um modelo que desenha imagens transparentes ainda assim retorna uma com fundo sólido, Marinara a mantém como foi desenhada e informa isso na etapa de revisão. Clique em **Aplicar a limpeza** para remover esse fundo, ou mantenha as imagens como estão.

### Limpe um sprite à mão

Abra a prévia do sprite e clique no botão da varinha para limpá-lo. O editor de limpeza permite apagar o plano de fundo, pintar áreas de volta e conferir o resultado sobre fundos escuro, claro e xadrez. Você pode desfazer, voltar ao original e aplicar quando terminar.

### Limpe vários sprites de uma vez

1. Clique em **Select** e escolha os sprites.
2. Clique em **Clean Backgrounds**.
3. Ajuste o controle deslizante **Cleanup strength** (intensidade da limpeza), de **Soft** a **Aggressive**, de 0 a 100. Ele começa em 35. Um valor maior remove mais plano de fundo, mas pode cortar parte do personagem.
4. Clique em **Clean N sprites** (limpar N sprites, em que N é a quantidade selecionada).

Marinara guarda uma cópia de proteção. Uma linha mostra "Last cleanup has a restore point" com **Undo Cleanup**. Clique nele para devolver cada sprite afetado ao estado anterior.

A limpeza funciona em PNG, JPG, JPEG, WEBP e AVIF. Não funciona em GIF nem em SVG.

A limpeza automática analisa a imagem primeiro. A limpeza integrada e rápida cuida de cores uniformes e dos fundos brancos antigos. Se a borda não for uniforme, Marinara pode recorrer ao removedor de fundo por IA opcional, quando ele está instalado. Para uma cena cheia de elementos, ou para um personagem com cores iguais às do plano de fundo, o editor manual é a escolha mais segura.

## Gerencie os sprites

Abra um sprite para ver a prévia e suas ações.

- **Frame** (enquadrar) corta a imagem para deixar o personagem onde você quiser.
- **Download** salva o arquivo do sprite.
- **Replace** (substituir) faz upload de uma nova imagem com o mesmo nome.
- **Rename** (renomear) muda o rótulo, com até 160 caracteres, e mantém o identificador do arquivo e a URL, então as referências à imagem que já existem continuam funcionando.
- **Folder** (pasta) escolhe uma pasta, ou **No folder** (sem pasta), sem arrastar.
- **Delete** remove esse sprite depois que você confirma. Para excluir vários, use **Select** e depois **Delete selected** (excluir selecionados).

<a id="folders-and-selection"></a>

### Pastas e seleção

Clique em **New folder** para criar uma pasta recolhida chamada **unnamed**. Dê dois cliques ou dois toques no nome para renomeá-la e use a seta para expandi-la. Expressões e sprites de corpo inteiro têm pastas separadas. As pastas ficam acima dos sprites soltos e podem ser arrastadas para mudar a ordem.

Arraste sprites para uma pasta, ou arraste um sprite que está numa pasta para a área solta para tirá-lo da pasta. No celular, mantenha um bloco pressionado para começar a arrastar. Deslizar o dedo normalmente continua rolando a tela. As pastas servem apenas para organizar. Elas não escolhem quais sprites ficam ativos nem ocultam imagens dos chats ou agentes. Se você excluir uma pasta, os sprites dela são mantidos fora de qualquer pasta.

Clique em **Select** para mostrar as caixas de seleção e **Select all sprites** (selecionar todos os sprites). Depois, arraste juntos os sprites selecionados ou use a limpeza e a exclusão. **Cancel** sai do modo de seleção. A busca filtra os sprites visíveis. Uma busca sem resultados não significa que a biblioteca está vazia.

### Character Sheet

A **Character Sheet** (ficha de personagem) fica no topo da seção **Images**, acima dos sprites. É uma imagem que mostra aos modelos de imagem como o personagem é, muitas vezes de vários lados. Clique em **Manage** (gerenciar) para criar, enviar ou escolher uma.

**Use as reference for illustrations** (usar como referência para ilustrações), abaixo da ficha, a envia no lugar do avatar nas imagens do [Illustrator](../media/illustrator-agent.md), nas [selfies](../conversation/selfies.md) e nos clipes. O Illustrator e as selfies a enviam mesmo com **Send Avatar References** (enviar avatares como referência) desativado. Os clipes seguem essa configuração. O serviço de imagens precisa aceitar imagens de referência, e alguns cobram por cada uma: a NovelAI cobra Anlas.

Ao gerar um avatar, uma imagem de roupa, stickers, emojis ou sprites, marque **Use the character sheet as a reference** para desenhá-los a partir da ficha. Aí você pode deixar a descrição vazia. A caixa começa marcada quando **Use as reference for illustrations** está ativado, e nesse caso a do avatar começa desmarcada. Você pode marcar as duas.

Se a caixa estiver esmaecida, a conexão não pode receber imagens de referência. Escolha outra conexão ou escreva uma descrição.

## Exporte os sprites

1. Abra **Images → Sprites**.
2. Clique em **Export** acima da grade de sprites.
3. Escolha **Expressions only** ou **Full-body only** para exportar a categoria atual, ou **All sprites** para exportar tudo.

Você recebe um zip com os arquivos dos sprites e um `catalog.json` com os rótulos e as pastas. As exportações nativas de personagens e personas e os backups de perfil também mantêm esses dados.

## Guias relacionados

- [Criando e editando personagens](creating-and-editing-characters.md)
- [Personas](personas.md)
- [Roleplay Mode: primeiros passos](../roleplay/getting-started.md)
- [Game Mode: primeiros passos](../game/getting-started.md)
- [Chamadas de áudio e vídeo no Conversation](../conversation/calls.md)
- [Expressões animadas](../media/animated-expressions.md): transforme sprites em retratos animados em loop.
- [Avatares 2D e 3D](../agents/avatars.md#making-an-avatar-from-a-sprite): crie um avatar 2D que fala a partir dos sprites.
- [Guarda-roupa: roupas e transformações](wardrobe.md): ligue uma pasta de sprites a uma roupa.
- [Referência dos agentes para download](../agents/built-in-agents.md)

<a id="reference-for-developers-sprite-api-and-links"></a>

## Para desenvolvedores: API de sprites e links

Esta seção é para quem escreve ferramentas ou extensões. Você não precisa dela para usar sprites.

`GET /api/sprites/:ownerId` retorna todos os sprites, em pastas ou soltos. `GET /api/sprites/:ownerId/catalog` acrescenta as pastas e quais sprites estão em cada uma, para ferramentas que importam uma pasta por vez. Cada sprite tem um identificador estável `expression`, um `label` editável, um `folderId` e uma URL. Use os IDs de pasta para saber em qual pasta está cada sprite. O array `folders` é a ordem salva, que o editor mostra invertida para que as pastas novas apareçam primeiro. A ordem das pastas não define a prioridade nem a disponibilidade para os agentes.

A caixa de busca da **Gallery** (galeria) do chat mostra os rótulos editados, mas insere links concretos `card://sprites/<ownerId>/<filename>`, que continuam funcionando depois de uma renomeação. Links do escopo do chat, como `card://sprites/facial/joy.png`, também podem resolver o rótulo editado. Um nome de arquivo correspondente que já existe tem prioridade.

Metadados opcionais ausentes ou ilegíveis não escondem imagens utilizáveis. As edições recusam metadados danificados em vez de substituí-los. Listagens somente leitura pulam bibliotecas inacessíveis, e os caminhos de exportação e gravação recusam diretórios de dono vinculados.
