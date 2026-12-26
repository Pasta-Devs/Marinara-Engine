# Guarda-roupa: roupas e transformações

O guarda-roupa guarda visuais que um chat pode aplicar a um personagem ou a uma persona sem copiar toda a **Appearance** (aparência): roupas do dia a dia, roupa de banho, uma forma de lobisomem ou um disfarce. Nada muda até que um chat escolha um item, então o uso normal continua igual. A única exceção é uma [roupa padrão](#set-a-default-outfit).

Há dois tipos de item:

- Uma **roupa** complementa a aparência. Nos chats que a usam, a IA lê a aparência seguida de `Outfit (name): …`.
- Uma **transformação** substitui a aparência, como uma forma de lobisomem, uma forma mais poderosa ou um disfarce. A IA lê `Form (name): …` no lugar da aparência, e a roupa padrão também sai. Uma roupa escolhida no chat ainda pode ser usada por cima.

Um item sem prosa ainda conta. A IA lê a descrição dele ou, se não houver, as tags de imagem marcadas, como `Outfit (Pyjamas): striped flannel pyjamas`, ou `Current outfit: name` quando ele não tem nenhuma dessas informações. Uma transformação sem prosa não substitui a aparência: a aparência e a roupa padrão do card continuam, com a linha da transformação depois delas. Um visual que só tem nome e uma pasta de sprites não se perde.

## Adicionar uma roupa ou transformação

O **Wardrobe** (guarda-roupa) fica abaixo do campo **Appearance**, na seção **Appearance** do editor de personagens ou do editor de personas. Veja [Criar e editar personagens](creating-and-editing-characters.md).

1. Clique em **Add outfit** (adicionar roupa) ou **Add transformation** (adicionar transformação).
2. Opcional: clique no título, como **Outfit 1** (roupa 1), e digite um nome como `Pyjamas`. Os nomes podem ter até 60 caracteres.
3. Opcional: digite uma **Description** (descrição) de uma linha, como `white terry bathrobe`, com até 120 caracteres. Ela aparece abaixo do menu do item em **Chat Settings → Wardrobe** (Configurações do chat → Guarda-roupa), e o Character Tracker a lê para escolher o item. A história a recebe no lembrete curto `<current_wardrobe>` enquanto o item está em uso ou quando uma [tag de palavra-chave](#bring-up-an-item-with-keyword-tags) o menciona.
4. Escreva a aparência dele na aba **Prose** (prosa), ou esboce algumas palavras e deixe a varinha terminar. Veja [Finalizar um item com a varinha](#finish-an-item-with-the-wand). Alterne entre **Outfit** (roupa) e **Transformation** (transformação) a qualquer momento; o **?** ao lado do botão explica os dois.
5. Opcional: abra **Image tags** (tags de imagem) e adicione tags e **Negative tags** (tags a evitar) para os prompts de imagem, como em Appearance.
6. Opcional: escolha uma pasta de sprites em **Sprites**, como uma pasta `Pyjamas`. O menu lista pastas de expressões e de corpo inteiro; uma pasta de rostos e uma de corpo inteiro com o mesmo nome são uma única opção, e uma pasta com apenas um tipo informa isso, como `Beach (full-body only)`. Crie pastas na seção **Images** (imagens), em **Sprites**. Veja [Sprites de personagem](sprites.md#folders-and-selection).
7. Opcional: abra **Images** e clique em **Add image** (adicionar imagem) para adicionar até quatro imagens do visual, cada uma com uma legenda, ou em **Generate with AI** (gerar com IA) para desenhar uma. Veja [Gerar uma imagem de um item](#generate-a-picture-of-an-item).
8. Opcional: em **Tags**, digite rótulos como `date, sportswear` e pressione <kbd>Enter</kbd> ou clique em **Add** (adicionar). A lista abaixo do campo sugere tags dos outros itens do card. Clique em uma tag para torná-la uma palavra-chave: ela brilha e mostra uma chave. Veja [Sugerir um item com tags de palavra-chave](#bring-up-an-item-with-keyword-tags).
9. Opcional, só para roupas: clique na estrela ao lado do botão de excluir para torná-la a roupa padrão do card. Só uma roupa pode ser a padrão; marcar outra com a estrela transfere essa função.
10. Clique em **Save** (salvar).

Um guarda-roupa comporta até 100 itens.

Para remover um item, clique no botão de lixeira dele, confirme em **Delete** (excluir) e depois em **Save**. Os chats que o escolheram deixam de usá-lo; a outra escolha deles continua.

<a id="wear-an-item-in-a-chat"></a>

## Usar um item em um chat

1. Abra **Chat Settings** (Configurações do chat) e expanda **Wardrobe**.
2. Encontre o personagem ou a persona. Cada um que tem itens no guarda-roupa recebe um menu **Outfit** e, quando o card tem uma transformação, um menu **Form** (forma).
3. Escolha um item. Escolha **None** (nenhuma) para tirar a roupa, ou **Original** para desfazer a transformação.

Quando o card tem uma roupa padrão, o menu também tem **Default (name)** (padrão: nome), que é o que o chat usa até você escolher outra coisa, e lista a mesma roupa pelo nome como uma escolha explícita. Enquanto uma transformação com prosa está escolhida, o menu começa em **None**, pois a transformação tira a roupa padrão implícita. Cada menu limpa só a própria escolha, então o card volta ao que está escrito quando as duas são limpas. A escolha é salva no chat, não no card, e vale a partir da próxima resposta.

<a id="let-the-character-tracker-change-outfits"></a>

### Deixar o Character Tracker trocar as roupas

O Character Tracker pode mudar a roupa e a forma para você. Ative **Change outfits and forms from the story** (mudar roupas e formas conforme a história) nas configurações de **Wardrobe** dele. Quando uma resposta faz um personagem trocar de roupa ou se transformar, o tracker escolhe a roupa ou forma correspondente no guarda-roupa desse personagem, e uma nota curta informa o que mudou.

- Ele também pode tirar uma roupa quando nenhuma descreve o que o personagem veste (um roupão depois do banho): o personagem passa a usar o que o tracker escreve no campo **Outfit**, também sem a roupa padrão.
- Nomear a roupa padrão a coloca de volta de forma implícita ou, sobre uma transformação com prosa, a coloca como uma escolha explícita. Encerrar uma transformação devolve a forma original.
- Ele nunca muda a persona. Para isso, ative a mesma configuração em **Persona Stats**, que passa a mudar a roupa e a forma da persona do mesmo jeito. Uma persona que também é um dos personagens do chat fica a cargo do Character Tracker.
- Um nome que não corresponde a nenhum item mantém a escolha como está.
- Bloqueie o campo **Outfit** de um personagem no tracker para manter a roupa, ou o campo **Appearance** para manter a forma.

O narrador vê a nova roupa a partir da próxima resposta. Um swipe ou uma resposta regenerada não desfaz a mudança; escolha a roupa de novo em **Wardrobe** se quiser voltar a usá-la. Veja [Referência de agentes para download](../agents/built-in-agents.md).

<a id="set-a-default-outfit"></a>

## Definir uma roupa padrão

A roupa padrão é o que o personagem veste em um chat que não escolhe uma roupa, como as roupas habituais dele. Para defini-la, clique na estrela de uma roupa.

Ela funciona como uma roupa escolhida: a IA a lê depois da aparência, e as tags de imagem, a pasta de sprites e as imagens de referência dela se aplicam. Mas ela é implícita: uma roupa escolhida também é repetida para a IA depois do histórico do chat para que o narrador não a perca de vista, e a padrão não, para que a história possa trocar de roupa livremente.

- Escolher outra roupa em um chat a substitui; escolher **Default (name)** de novo a traz de volta.
- **None** tira a roupa por completo, incluindo a padrão, então o chat lê a aparência do card como está escrita.
- Uma transformação com prosa em uso também tira a padrão, pois traz o próprio visual, com roupas ou sem elas.
- O menu também lista a roupa padrão pelo próprio nome: escolhê-la ali a usa como uma roupa explícita, com lembrete e tudo, e ela continua por baixo de qualquer transformação.

<a id="finish-an-item-with-the-wand"></a>

## Finalizar um item com a varinha

A varinha no fim da linha de **Prose** e **Image tags** de um item aberto reescreve esse item; ela nunca cria um novo. Crie um item, esboce algumas coisas, como o nome `outfit a for beach` e uma linha de prosa, e clique na varinha.

- Em **Prose**, ela escreve o nome, a **Description** e a prosa a partir do que o item tem até então, com a **Description** e a **Appearance** do card como referência. Uma roupa recebe só o que é vestido e carregado; uma transformação recebe todo o visual alterado. Um nome que já parece definitivo, como `Beach bikini set`, continua; um nome de rascunho é substituído.
- Em **Image tags**, ela escreve as tags do item: tags de vestuário para uma roupa, pois as tags do próprio card já cobrem o corpo, e o visual inteiro para uma transformação, cujas tags substituem as do card. Tags já presentes que o texto do item não explica, como um gatilho de LoRA, ficam primeiro, e as **Negative tags** permanecem intactas.

Ela usa a mesma conexão da varinha do card (veja [Escrever um campo do card com a varinha](creating-and-editing-characters.md#write-a-card-field-with-the-wand)) e muda só o rascunho ainda não salvo. Se você editar esses campos enquanto ela roda, ou trocar de card, o resultado que chegar depois não sobrescreve o seu trabalho.

<a id="generate-a-picture-of-an-item"></a>

## Gerar uma imagem de um item

Em **Images** de um item, clique em **Generate with AI**. O gerador de avatar abre, com enquadramento da cabeça aos pés para mostrar toda a roupa. O prompt é preenchido como um chat que usa só esse item o enviaria: **Appearance** com a roupa depois dela, ou só a transformação, como tags de imagem quando o card as usa, com as tags a evitar. O avatar do card é oferecido como referência de semelhança. Clique em **Add to Pictures** (adicionar às imagens) para adicionar o resultado às imagens do item, onde você pode colocar uma legenda ou marcar **Avatar while worn** (avatar enquanto estiver em uso).

## Usar uma imagem como avatar enquanto o item estiver em uso

1. Abra **Images** de uma roupa ou transformação. Você também pode clicar na imagem redonda na linha do item, que abre essa seção.
2. Abaixo de uma imagem, marque **Avatar while worn**.
3. Opcional: clique em **Adjust crop** (ajustar o recorte) para enquadrá-la como um avatar.

Em um chat que usa o item, essa imagem substitui o avatar do personagem ou da persona. Ela aparece ao lado das mensagens (inclusive as antigas), no cabeçalho do chat e nos retratos do tracker. O card mantém o próprio avatar: a biblioteca mostra o normal, e cada outro chat segue as próprias escolhas de guarda-roupa.

- Uma transformação em uso decide. Ela mostra a própria imagem marcada, ou o avatar normal se não tiver nenhuma, mesmo quando a roupa por baixo tem uma.
- Os sprites de expressão continuam tendo prioridade onde substituem avatares (**Expression Avatars**, **Use expression sprites for tracker portraits**). O mesmo vale para um retrato de cena definido no tracker.
- A lista de chats e as notificações mantêm o avatar normal.

Cada imagem também tem **Reference for image generation** (referência para geração de imagens), ativado por padrão. Desmarque para uma imagem que deve ser apenas o avatar: assim ela nunca vai para a geração de imagens. As duas opções são independentes, então um retrato limpo pode ser o avatar enquanto uma folha de personagem com várias vistas é a referência. Para uma transformação, a primeira imagem dela que é uma referência substitui o avatar ou a Character Sheet na geração de imagens.

<a id="bring-up-an-item-with-keyword-tags"></a>

## Sugerir um item com tags de palavra-chave

As tags de palavra-chave sugerem roupas e transformações que o personagem tem, mas não está usando, quando a história caminha nessa direção. Quando uma das duas últimas mensagens menciona uma palavra-chave (como palavra inteira, sem distinguir maiúsculas de minúsculas), a nota `<current_wardrobe>` lista esse item com a descrição, como `Saved outfits Miyu owns that fit the scene, to use only if the story calls for a change` ou `Forms Miyu can take that fit the scene, to use only if the story calls for one`.

Ela lista no máximo três itens por personagem a cada turno; quando mais itens correspondem, como várias roupas `casual`, eles se revezam. Itens já em uso nunca são listados, e as tags em si nunca chegam à IA.

Outras tags só rotulam os itens para você e para os agentes. Elas não mudam a ordem e nunca são enviadas à IA nem aos prompts de imagem. Um item recolhido mostra as tags abaixo do nome. Um item aceita até 20 tags de até 40 caracteres; uma tag que só difere de outra já presente em maiúsculas e minúsculas é descartada. Pacotes de agentes podem listar itens com as tags e escolher um pela tag, como uma roupa marcada com `date`, e podem mudar as tags de um item sem tocar no resto do card. A **Professor Mari** também pode ler e escrever essas tags.

## Importar ou exportar um guarda-roupa

Clique em **Import / Export** (importar / exportar) no **Wardrobe** para abrir **Import / Export wardrobe** (importar / exportar guarda-roupa).

- **Export JSON** (exportar JSON) baixa as roupas e transformações do card em um único arquivo JSON. Marque **Include N pictures** (incluir N imagens; N é o número de imagens) para colocar as imagens de referência e de avatar dentro do arquivo, o que o deixa maior.
- **Import JSON** (importar JSON) carrega itens de uma exportação de guarda-roupa do Marinara, de um guarda-roupa do Slurp, de um JSON de card de personagem ou de uma lista de roupas. Solte os arquivos na caixa ou cole JSON e clique em **Preview items** (prévia dos itens). Marque os itens que quiser e clique em **Import N items** (importar N itens). Ative **Replace current wardrobe** (substituir o guarda-roupa atual) para substituir os itens em vez de adicionar depois deles.

Itens acima do limite de 100 ficam de fora. Clique em **Save** para manter os itens importados.

## Como o guarda-roupa é usado

Esta seção serve de referência sobre o que cada parte do Marinara faz com um item em uso.

### O narrador

Em um chat onde algum item está em uso, o prompt termina com uma nota curta `<current_wardrobe>` depois do histórico do chat. Ela apresenta cada transformação e roupa em uso em uma linha curta, com a descrição ou, na falta dela, o começo da prosa (como `Raven has taken the "Possessed" form: white hair, red glowing eyes, horns, dark aura.`), para os personagens e a persona, e diz que uma forma muda a aparência do personagem e uma roupa substitui o vestuário nela. O visual completo fica em Appearance. Itens sugeridos por tags de palavra-chave vêm depois. Chats que não usam nada e não correspondem a nenhuma palavra-chave não recebem essa nota.

Para colocar a nota em outro lugar no Roleplay, adicione um marcador **Current Wardrobe** ao [preset](../prompts/presets.md) e arraste-o até lá; oculte o marcador para deixar a nota de fora. Os presets também podem colocar a roupa sozinha com `{{outfit}}` e `{{personaOutfit}}`. Eles ficam vazios quando nada está em uso. A aparência já inclui a roupa, então a maioria dos presets não precisa de nenhum dos dois.

### Prompts de imagem

- Quando o card usa **Image tags**, as tags marcadas de uma roupa vêm depois delas. Sem tags marcadas, a prosa dela é adicionada no lugar. As **Negative tags** dela são adicionadas às do card.
- As tags marcadas e as tags a evitar de uma transformação substituem as do card. Sem elas, os prompts de imagem usam a prosa da transformação, nunca as tags do card. Uma transformação sem prosa nem tags marcadas mantém as tags do card.
- O que a cena descreve, incluindo a linha de roupa do Character Tracker, continua tendo prioridade sobre o guarda-roupa.

### Sprites

Enquanto um chat usa um item com uma pasta de sprites, ele mostra os sprites dessa pasta e os da pasta do outro tipo (expressões ou corpo inteiro) com o mesmo nome, assim que o item entra em uso. O **Expression Engine** também escolhe entre eles.

- Para uma roupa, uma expressão que falta na pasta vem dos sprites sem pasta ou, se não houver, de outra pasta.
- Uma transformação mostra só os sprites da própria pasta; só quando ela não tem rostos ou sprites de corpo inteiro é que eles vêm do restante.
- Com uma transformação e uma roupa em uso ao mesmo tempo, a pasta da transformação tem prioridade. Uma pasta excluída conta como nenhuma.
- Um avatar 2D montado com sprites segue a mesma pasta, e uma configuração salva de PNGTuber mostra a versão de cada rosto dessa pasta quando ela tem uma.

Enquanto um item não está em uso, a pasta dele fica fora das escolhas normais do Expression Engine: um `neutral` simples mostra o `neutral` sem pasta, não o `neutral_white` da roupa. O agente ainda vê esses sprites e pode escolher um pelo nome completo, e uma expressão que só essa pasta tem continua sendo usada. Pastas que nenhum item vincula funcionam como antes.

Em **Images → Sprites** (imagens → Sprites), uma pasta vinculada mostra um selo como **Outfit · White Raven** (roupa · White Raven); clique nele para abrir esse item no Wardrobe. De volta ao item, **Show White Raven in Sprites** (mostrar White Raven em Sprites), abaixo do seletor de pasta, abre a pasta.

<a id="reference-pictures"></a>

### Imagens de referência

Com **Send Avatar References** (enviar avatares como referência) ativado, o Illustrator, as selfies e os clipes (exceto um clipe que começa pelo avatar) enviam as imagens de referência de uma roupa em uso depois do avatar ou da Character Sheet, e a primeira imagem de referência de uma transformação em uso no lugar deles. Uma imagem com **Reference for image generation** desativado nunca é enviada.

- Para o Illustrator, elas seguem **Reference pictures go to** (destino das imagens de referência), então o redator de prompts dele também pode vê-las. Veja [Illustrator](../media/illustrator-agent.md). As selfies sempre as enviam ao modelo de imagem, como o avatar.
- A imagem própria de cada personagem vem primeiro; as imagens de roupa preenchem os lugares restantes.
- Um serviço de imagens que começa a imagem a partir da primeira referência, como Stability AI, recebe só a primeira imagem de referência de uma transformação.
- Um clipe cujo primeiro quadro é o avatar não envia imagens do guarda-roupa: ele começa pelo avatar ou, se não houver, por um sprite.
- Regenerar uma imagem envia as mesmas imagens de novo, até onde a conexão usada para regenerar aceita: uma que começa pela primeira referência recebe só as imagens de transformação.
- Cards exportados levam as imagens.
- No NovelAI V5, marque **Only the outfit** (só a roupa) abaixo de uma imagem de roupa quando outra pessoa veste as roupas nela: o NovelAI usa as roupas, não o rosto dessa pessoa. Veja [Provedores de imagem](../media/image-providers.md).

## Guias relacionados

- [Criar e editar personagens](creating-and-editing-characters.md)
- [Personas](personas.md)
- [Sprites de personagem](sprites.md)
- [Configurações do chat](../chats/chat-settings.md)
- [Illustrator](../media/illustrator-agent.md)
