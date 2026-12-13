# Criando e editando personagens

O card de personagem é o arquivo que define um personagem de IA: quem ele é, como fala, qual é a aparência dele e como começa um chat com ele. Você escreve o card no Character Editor (editor de personagem). A IA lê os campos do card a cada resposta, então um texto claro e específico deixa o personagem mais coerente.

## Crie um personagem

1. Clique em **Characters** (personagens) na barra de navegação superior. Se não encontrar esse item, abra **More** (mais) primeiro.
2. Clique em **New** (o ícone de mais). A janela **Create Character** abre.
3. Digite um nome em **Name \***. O nome é obrigatório.
4. Clique no círculo redondo do avatar para adicionar uma imagem. Essa etapa é opcional.
5. Clique em **Create**.

O card é salvo com os campos vazios, e o Character Editor abre.

6. Abra a aba **Card** e escreva a **Description**: quem o personagem é. Adicione uma **First Message** em **Dialogue & Greetings**. É com ela que um chat de Roleplay começa.
7. Clique em **Save** no cabeçalho.

Se você já tem um arquivo de card, clique em **Import** em vez disso. Veja [Importar e exportar cards de personagem](import-export.md).

### Comece um chat com o seu personagem

Escolha o personagem quando começar um chat. Veja [Roleplay Mode: primeiros passos](../roleplay/getting-started.md) ou [Conversation Mode: primeiros passos](../conversation/getting-started.md).

## O Character Editor de relance

O Character Editor substitui a área do chat por um espaço de trabalho que ocupa a página inteira. Em uma tela larga, as abas ficam em uma fileira de botões no cabeçalho. Em algumas larguras intermediárias, os botões exibem só os ícones. Passe o ponteiro sobre um botão para ver o nome dele. Em uma tela estreita, elas ficam em um menu abaixo do nome. As abas, na ordem, são **Metadata**, **Card**, **Player Setup**, **Convo**, **Lorebook**, **Images** (imagens), **Colors**, **Voice**, **Stats** e **Advanced**. Cada aba leva à sua seção de um único formulário longo, então você também pode rolar a página.

O cabeçalho reúne as partes que você mais usa:

- A seta **Back**, o quadro do avatar, um campo de nome e um campo de título ou comentário para uma etiqueta curta, como `Modern AU version`. Uma linha logo abaixo mostra o criador e a versão.
- **Save**. O botão fica desligado até você mudar alguma coisa. Enquanto trabalha, ele mostra **Uploading…** (um avatar está sendo enviado), **Embedding…** (um lorebook está sendo adicionado ao card) ou **Saving…**.
- A estrela **Favorite**.
- O menu **…** (**More actions**, mais ações) reúne:
  - **Ask Professor Mari** (falar com a Professor Mari) abre uma conversa sobre este card.
  - **Export character**. Veja [Importar e exportar cards de personagem](import-export.md).
  - **Move to Personas** (mover para Personas), que coloca este mesmo card entre as suas personas. Veja [Mover um card entre Characters e Personas](personas.md#move-a-card-between-characters-and-personas).

  - **Import character as persona**, que copia este card para uma nova persona. Veja [Personas](personas.md).
  - **Duplicate character**.
  - **Delete character**.

Ao sair do editor, as suas mudanças são salvas antes. Se o salvamento falhar, o editor continua aberto com o seu rascunho para você tentar de novo.

Abas que têm guia próprio:

| Aba | Guia |
| --- | --- |
| **Player Setup** | [Player Setup](interactive-onboarding.md) |
| **Convo** | [Perfis do Conversation Mode](../conversation/profiles.md) |
| **Lorebook** | [Vincular lorebooks a personagens](../lorebooks/linking-to-characters.md) |
| **Images** | [Sprites de personagem](sprites.md) e [Galerias de personagem e de persona](galleries.md). Veja [A aba Images](#images-tab) abaixo. |
| **Colors** e **Stats** | [Cores do personagem e Status de Roleplay](colors-and-stats.md) |

As seções abaixo explicam **Metadata**, **Card**, **Images**, **Voice** e **Advanced**, além dos avatares e do histórico de versões.


<a id="images-tab"></a>

## A aba Images

A aba **Images** reúne as opções de aparência do personagem nas imagens. Os botões no topo levam a cada seção.

- **Character Sheet** (ficha do personagem) é uma imagem de referência do personagem. Clique em **Manage** (gerenciar) para criar, enviar ou escolher uma ficha. Ative **Use as reference image** (usar como imagem de referência) para dar preferência à ficha sobre o avatar na geração de imagens. Veja [Ficha do personagem](sprites.md#character-sheet).
- **Selfie instructions** (instruções para selfies) são orientações opcionais para as selfies do personagem no modo Conversation, como o estilo da câmera ou as expressões. Noodle e Slurp também podem usá-las se você ativar a opção nas configurações deles. Veja [Selfies](../conversation/selfies.md).
- **Sprites** reúne expressões, sprites de corpo inteiro e clipes de chamadas. Veja [Sprites de personagem](sprites.md).
- **Gallery** (galeria) guarda imagens e vídeos vinculados ao personagem. Veja [Galerias de personagem e de persona](galleries.md).

A aba **Images** da persona tem as mesmas seções, exceto **Selfie instructions**.

<a id="metadata-tab"></a>

## A aba Metadata

A aba **Metadata** guarda os dados de identidade e organização. Eles ajudam a ordenar, compartilhar e acompanhar um card. A maioria deles não é enviada para a IA.

- **Character ID**. Somente leitura. Aparece depois que o card é salvo. Clique em **Copy** para copiá-lo.
- **Name**. O nome exibido. Nos prompts, ele é `{{char}}`, um marcador que Marinara substitui pelo nome do personagem.
- **Other names** (outros nomes). Apelidos, nomes completos ou títulos pelos quais o personagem também é conhecido, como `Clark Kent, Kal-El, Mr. Kent`. Separe os nomes por vírgulas e pressione <kbd>Enter</kbd> ou clique em **Add** (adicionar). Nos chats de Roleplay, eles podem aparecer na cor do nome. O Character Tracker também vincula ao card um personagem que acompanha por um desses nomes. Veja [Cores do personagem](colors-and-stats.md#the-three-colors).
- **Creator**. Quem fez o card, para dar os créditos quando você compartilhar.
- **Version**. Um número de versão definido por você, como `1.0`. O botão liga/desliga **Automatic versioning** (versionamento automático), ao lado, guarda as versões anteriores e aumenta esse número quando o card muda. O histórico de versões só salva instantâneos enquanto esse botão liga/desliga estiver ativado.
- **Talkativeness**. Um controle deslizante de 0 a 100 por cento. Ele define com que frequência este personagem fala nos chats em grupo. O padrão é 50 por cento.
- **Tags**. Digite as tags no campo de adicionar tag e pressione <kbd>Enter</kbd> ou clique em **Add**. Separe várias tags com vírgulas. O campo sugere as tags que a sua biblioteca já usa, das mais usadas para as menos usadas. Remova uma tag pelo X dela, ou todas com **Remove All**.
- **Creator Notes**. Anotações privadas que nunca são enviadas para a IA.

**Split description into fields** (dividir a descrição em campos) é um botão abaixo de **Version**. Ele tira de **Description** o texto marcado com rótulos (personalidade, aparência, história, cenário, regras, diálogo de exemplo) e o coloca nos campos próprios. Primeiro você vê um resumo curto, e aplicar a divisão salva o card como uma nova versão. O botão fica desligado enquanto **Description** estiver vazio.

O painel **Version history** também fica nesta aba. Veja [Histórico de versões](#version-history).

<a id="card-tab"></a>

## A aba Card

A aba **Card** é o espaço principal de escrita. Os links no topo levam a qualquer seção, e cada campo tem um contador de caracteres atualizado em tempo real.

| Campo | O que escrever | Enviado para a IA |
| --- | --- | --- |
| **Summary** | Uma visão geral curta para a sua biblioteca e para a prévia do card. | Não |
| **Description** | A identidade geral e o papel do personagem. | Em todo prompt |
| **Personality** | Temperamento, hábitos de fala, padrões de comportamento. | Sim |
| **Backstory** | História, origem, relações importantes. | Sim |
| **Appearance** | Aparência física, roupas, detalhes visuais. Também serve de base para o prompt de avatar gerado por IA. | Sim |
| **Scenario** | O cenário padrão dos chats novos com este personagem. | Sim |
| **Public Face** (face pública) | O card sem as partes privadas. | Só quando uma macro ou configuração pedir |

**Public Face** é o que os outros personagens podem ver ou saber sobre o personagem: aparência, jeito, papel, reputação e relacionamentos que não são segredo. Deixe de fora segredos, pensamentos íntimos, histórico privado e instruções de interpretação. Esse campo nunca é enviado como parte do card. Um prompt só o lê onde você coloca a macro `{{publicFace}}`, ou `{{personaPublicFace}}` para a sua persona. Veja [Macros de prompt](../prompts/macros.md#identity-character-and-persona-macros). Em um chat de grupo de Roleplay no modo Individual, **Others' Public Faces** envia o conteúdo aos turnos dos outros personagens. Veja [Mais configurações de Individual](../chats/group-chats.md#more-individual-settings). Um agente cuja fonte **Characters** ou **Persona** está definida como **Public Face** lê o campo no lugar do card. Veja [Outras configurações](../agents/custom-agents.md#other-settings). Com **Send Public Faces** ativado, o Impersonate em Roleplay lê esse campo no lugar do card. Veja [Configurações do Impersonate](../chats/guided-and-impersonate.md#the-impersonate-settings). Para a sua persona, a opção **Send Public Face** (enviar face pública) de um chat de Roleplay envia esse campo no lugar do resto do card da persona. Veja [Envie só a sua face pública](choosing-your-persona.md#send-only-your-public-face).

**Aparência** tem duas abas, **Prosa** e **Tags de imagem**. **Prosa** é o texto da aparência em si. **Tags de imagem** guarda tags curtas para prompts de imagem, como uma palavra de ativação de LoRA (uma palavra-chave que ativa um estilo de imagem personalizado). Digitar tags marca **Usar nos prompts de imagem**, e um ponto na aba indica que elas estão em uso. Enquanto a opção está marcada e as tags estão preenchidas, os prompts de imagem usam essas tags exatamente como foram escritas, mantendo a prosa como contexto. Desmarque a opção para manter as tags sem usá-las: os prompts de imagem passam a usar **Prosa**. O prompt de avatar por IA também parte das tags. O narrador sempre vê o texto de **Prosa**. A aba **Imagens** leva até aqui com **Ir para Aparência**. A aba tem sua própria varinha. Veja [Tags de imagem pela varinha](#image-tags-from-the-wand).

Abaixo das tags, **Negative tags** lista aquilo com que o personagem nunca deve ser desenhado, como `bangs` para um personagem cujo cabelo comprido sempre ganha franja nas imagens. Elas compartilham **Usar nos prompts de imagem**: digitá-las também marca a opção. Com as tags acima vazias, os prompts de imagem ainda usam a **Prosa**, mais as tags negativas. O destino delas depende da imagem:

- **NovelAI com os prompts por personagem**: vão para o negativo próprio deste personagem, então os outros personagens mantêm a franja.
- **Só este personagem na imagem** (uma ilustração, uma selfie, um avatar, um retrato do tracker): vão para o prompt negativo da imagem.
- **Vários personagens em outro modelo de imagem**: ficam de fora do prompt negativo compartilhado, que atingiria todos. O Illustrator continua mantendo esses traços fora da imagem.

Para o Illustrator, elas seguem **Attach Card Appearance**. Veja [Agente Illustrator](../media/illustrator-agent.md).

A seção **Dialogue & Greetings** define como um chat começa e como o personagem soa:

- **First Message**. A mensagem de abertura de um chat novo de Roleplay. Os chats de Conversation e de Game não começam com uma saudação.
- **Alternate Greetings**. Mensagens de abertura extras. Quando você começa um chat de Roleplay, pode escolher qual delas usar. Use os controles de subir e descer para reordená-las e o X para remover uma.
- **Example Dialogue**. Trocas de exemplo que ensinam a voz do personagem. Use `<START>` para separar as trocas, e `{{user}}` e `{{char}}` como marcadores.

```text
<START>
{{user}}: Hello!
{{char}}: *waves excitedly* Hey there!
```

As saudações e as mensagens de exemplo podem mostrar imagens da Gallery do personagem. Veja [Reutilizar uma imagem da galeria em mensagens e saudações](galleries.md#reuse-a-gallery-image-in-messages-and-greetings). Quando as saudações mostram imagens de outros sites, **Save images locally** (salvar imagens localmente) guarda uma cópia delas na Gallery. Veja [Salvar imagens da web das saudações](galleries.md#save-web-images-from-greetings).

<a id="write-a-card-field-with-the-wand"></a>

### Escreva um campo do card com a varinha

**Summary**, **Description**, **Personality**, **Backstory**, **Appearance** (nas duas abas), **Scenario**, **Public Face**, **Example Dialogue**, **First Message** e cada **Alternate Greeting** têm um botão só com o ícone de varinha acima do campo. A dica do botão mostra o nome do campo que ele escreve.

Antes de começar: configure uma conexão de texto que funcione. Veja [Conectando a um provedor de IA](../connections/connecting-to-a-provider.md).

1. Escreva no campo as ideias que deseja manter, como `smart, scientist, handsome`, ou deixe-o vazio.
2. Preencha os outros campos do card que a IA deve usar como referência. Você não precisa salvar antes.
3. Clique na varinha do campo. Marinara pede de 100 a 300 palavras para esse campo, usando o seu texto como ponto de partida. Example Dialogue pede trocas de exemplo. **First Message** e cada **Alternate Greeting** pedem uma mensagem de abertura que deixa a sua resposta em aberto. O **Public Face** não tem faixa de palavras: a varinha reescreve o restante do card sem as partes privadas, então o tamanho depende do card. Na aba **Tags de imagem** de **Aparência**, a varinha transforma a aparência do card em uma linha de tags de imagem. Veja [Tags de imagem pela varinha](#image-tags-from-the-wand).
4. Edite o resultado e clique em **Save**.

A varinha usa a sua conexão de texto padrão para agentes ou, se não houver uma, a sua conexão de texto padrão. Uma conexão de reserva de agentes configurada continua valendo.

A varinha substitui apenas o campo escolhido no seu rascunho não salvo. Se a geração falhar, o seu texto continua lá. Se você editar esse campo enquanto espera, ou mudar para outro card, um resultado atrasado não sobrescreve o seu trabalho. Você não precisa da Professor Mari para usar a varinha.

<a id="image-tags-from-the-wand"></a>

#### Tags de imagem pela varinha

A varinha na aba **Tags de imagem** de **Aparência** escreve as tags a partir do texto de aparência do card, principalmente do próprio campo **Aparência**. Ela marca **Usar nos prompts de imagem**.

- As tags que já estão na caixa e que o texto de aparência não explica, como uma palavra de ativação de LoRA, ficam exatamente como você as escreveu, no início da linha.
- Depois vêm as novas tags: `1girl`, `1boy` ou `1other`, seguidas dos traços permanentes: corpo, cabelo, olhos, pele, rosto e marcas. Sem tags mantidas, a linha começa com `1girl`, `1boy` ou `1other`.
- As novas tags são em inglês, em minúsculas, no estilo que os modelos de imagem conhecem do Danbooru (um site de imagens de anime cujas tags muitos modelos aprenderam), separadas por vírgulas.
- As novas tags usam apenas traços que o card informa. Roupas, expressões, poses e lugares ficam de fora, porque mudam de cena para cena.

As tags vêm do modelo, não de uma lista de tags reais do Danbooru, então uma tag pode ser escrita de um jeito que o seu modelo de imagem não conhece. Confira a linha e edite antes de salvar.

## Adicione um avatar

O avatar é a imagem exibida para o personagem no chat e na sua biblioteca.

### Faça upload de uma imagem

1. Clique no quadro do avatar, no cabeçalho do editor.
2. Escolha um arquivo de imagem. A nova imagem aparece na hora.

Assim que o personagem tem um avatar, uma ferramenta de recorte do avatar aparece na aba **Metadata**. Use-a para mover ou ampliar a imagem dentro do círculo, ou para remover o avatar.

### Gere um avatar com IA

Antes de começar: adicione uma conexão de geração de imagens. O botão de avatar por IA só aparece quando você tem uma. Veja [Conectando a um provedor de IA](../connections/connecting-to-a-provider.md).

1. Passe o mouse sobre o quadro do avatar e clique no botão de varinha. A janela **Generate Character Avatar** abre.
2. Escolha uma **Image Generation Connection** (conexão de geração de imagens).
3. Confira ou edite o **Avatar Prompt**. Ele parte das **Tags de imagem** de **Appearance** quando **Usar nos prompts de imagem** está marcado e elas estão preenchidas. Caso contrário, usa **Appearance**, depois **Description** e depois **Personality**, o primeiro que tiver texto.
4. Se o card já tiver um avatar, você pode marcar **Use current avatar as a reference**.
5. Clique em **Generate**. Para tentar de novo, clique em **Regenerate**.
6. Clique em **Use Avatar** quando gostar do resultado.

O tamanho da imagem vem do tamanho de imagem **Portraits**, nas configurações de geração de imagens. O padrão é 1024 por 1024. Se **Expose media prompts before sending** estiver ativado, uma etapa de revisão do prompt aparece antes de cada pedido.

## A aba Voice

A aba **Voice** define como o personagem soa quando o Text to Speech lê as falas dele em voz alta.

- **Voice**. A voz deste personagem. Uma mudança é salva na hora, sem **Save**. É a mesma configuração da linha deste personagem nas configurações da tarefa **Voice** em **Connections**. Deixe em branco para usar a voz padrão. Quando um card com nome correspondente tem uma voz, como o original de uma cópia AU, o campo vazio mostra o nome dessa voz, porque este card também a usa.
- **Preview** (ouvir). Toca uma frase curta com essa voz. A frase diz o nome do personagem, ou o **Phonetic name**, quando houver um definido.
- **Phonetic name**. Uma grafia opcional, usada apenas para corrigir a pronúncia. Ele faz parte do card, então clique em **Save** para mantê-lo.

Se o Text to Speech estiver desligado, ou se todos os personagens compartilharem uma única voz, uma observação curta substitui o campo **Voice**. Com uma única voz compartilhada, a observação oferece **Use a voice per character** (usar uma voz por personagem). **Open Text to Speech settings** (abrir as configurações de Text to Speech) abre as configurações da tarefa **Voice** em **Connections**. Veja [Configuração de Text to Speech (TTS)](../media/tts-setup.md).

## A aba Advanced

A aba **Advanced** reúne controles de prompt. Deixe-os vazios em um personagem comum. Eles valem nos modos Conversation, Roleplay e Game. Um preset de Conversation ou de Game muda o prompt ao redor, mas não desativa o Post-History Instructions nem o Depth Prompt do personagem.

- **System Prompt**. Instruções específicas do personagem, acrescentadas pelo bloco de personagem do preset ativo, pelo contexto de personagem de Conversation ou pelo card de personagem de Game. Isso não substitui o prompt de sistema principal do chat.
- **Post-History Instructions**. Texto colocado depois do histórico do chat, logo antes de a IA escrever, como "Stay in character".
- **Depth Prompt**. Texto inserido no histórico do chat. **Depth** é quantas mensagens para trás: 0 fica logo depois da mensagem mais recente. O padrão é 4. **Role** é **System**, **User** ou **Assistant**. O padrão é System.

A seção **Regex Scripts** guarda scripts de busca e substituição só deste personagem. Veja [Scripts de regex](../extending/regex-scripts.md).

<a id="use-an-alternative-field-in-selected-chats"></a>

## Use um campo alternativo em chats selecionados

Um campo alternativo dá ao mesmo personagem outra descrição, aparência, história ou outro detalhe nos chats escolhidos, enquanto todos os outros mantêm o original. Cada um dos sete campos do card tem **Add Alternative Field** (adicionar campo alternativo) abaixo dele.

1. Clique em **Add Alternative Field** abaixo do campo que deseja variar. Marinara copia o texto do campo para uma nova alternativa.
2. Opcional: clique no título dela, como **Backstory alternative 1** (Alternativa 1 de História do personagem), e digite um nome, como `Young`. Os nomes têm até 60 caracteres. Deixe o nome vazio para manter o título numerado.
3. Edite a alternativa. Ela tem a própria varinha, que usa o texto da alternativa como ponto de partida e não muda o campo original.
4. Abra **Active in 0 chats** (ativo em 0 chats) e marque os chats que devem usá-la. Só aparecem os chats que incluem este personagem.
5. Clique em **Save**.

Você também pode escolher de dentro de um chat. Abra **Chat Settings** (configurações do chat) e expanda **Card Field Alternatives** (alternativas dos campos do card). A seção lista a persona do chat e cada personagem do chat que tenha alternativas, com um menu por campo. Escolha **Original** ou uma alternativa pelo nome. O card é salvo na hora, e a escolha vale a partir da próxima resposta. A seção fica escondida quando nada no chat tem alternativas.

Regras:

- Um chat só pode usar uma alternativa por campo. Marcar um chat em outra alternativa, ou escolher outra em Chat Settings, move o chat para lá.
- Sem chats marcados, a alternativa fica inativa para depois.
- Uma alternativa vazia limpa esse campo nos chats dela.
- Uma alternativa de **Aparência** tem suas próprias abas **Prosa** e **Tags de imagem**, com as próprias **Negative tags**. Nos chats dela, suas tags e tags negativas substituem as do card. Com as tags vazias ou desmarcadas, os prompts de imagem usam a prosa da alternativa, nunca as tags do card. Uma nova alternativa também copia as tags do card. Sua aba **Tags de imagem** tem uma varinha própria, que lê a prosa e as tags da alternativa.
- As substituições de cenário e de aparência para imagens específicas do chat continuam tendo prioridade.
- Alternativas de **Summary** continuam sendo metadados e não são enviadas para a IA.
- Se o personagem sair de um chat, a atribuição naquele chat fica suspensa e volta a valer quando você adicionar o personagem de novo.
- Exportar, importar e duplicar cards e converter entre personagens e personas mantém o texto alternativo, mas limpa as marcações de chats. Backups do perfil completo mantêm as marcações.

Para remover uma alternativa, clique no botão de lixeira dela, confirme com **Delete** e depois clique em **Save**. Os chats dela voltam ao campo original. O campo original nunca é excluído junto com uma alternativa.

<a id="dress-a-character-with-the-wardrobe"></a>

## Vista um personagem com o guarda-roupa

O **Wardrobe** (guarda-roupa) fica logo abaixo de **Appearance**, na aba **Card**. Ele guarda visuais que um chat pode usar sem copiar toda a Appearance:

- Uma **roupa** complementa Appearance. Nos chats em que ela é usada, a IA lê Appearance seguida de `Outfit (name): …`.
- Uma **transformação** substitui Appearance, como uma forma de lobisomem, um aumento de poder ou um disfarce. A IA lê `Form (name): …` no lugar de Appearance, e a roupa padrão também é retirada. Uma roupa escolhida no chat ainda pode ser usada por cima.

Um item sem prosa também conta. A IA lê a descrição dele, ou, sem ela, as tags de imagem marcadas, como `Outfit (Pyjamas): striped flannel pyjamas`, ou `Current outfit: name` quando ele não tem nenhuma dessas coisas. Uma transformação sem prosa não substitui Appearance: a Appearance e a roupa padrão do card continuam, com a linha da transformação depois delas. Um visual que só tem nome e pasta de sprites não se perde.

Nada muda até um chat escolher um item, então o uso normal continua igual. A única exceção é uma **roupa padrão**, abaixo.

1. Clique em **Add outfit** (adicionar roupa) ou **Add transformation** (adicionar transformação).
2. Opcional: clique no título dele, como **Outfit 1** (roupa 1), e digite um nome como `Pyjamas`. Os nomes têm até 60 caracteres.
3. Opcional: digite uma **Description** de uma linha, como `white terry bathrobe`, com até 120 caracteres. Ela aparece abaixo do menu do item em **Chat Settings › Wardrobe** (configurações do chat › guarda-roupa), e o Character Tracker a lê para escolher o item. A história a vê no lembrete curto `<current_wardrobe>` enquanto o item está em uso, ou quando uma tag de palavra-chave o menciona (veja **Tags de palavra-chave** abaixo).
4. Descreva o visual na aba **Prose** (prosa) ou escreva algumas palavras e deixe a varinha completar o item (veja **Complete um item com a varinha** abaixo). Alterne entre **Outfit** (roupa) e **Transformation** (transformação) a qualquer momento. O **?** ao lado do seletor explica as duas opções.
5. Opcional: abra **Image tags** (tags de imagem) e adicione tags e **Negative tags** (tags a evitar) para prompts de imagem, como em Appearance.
6. Opcional: escolha uma pasta de sprites em **Sprites**, como uma pasta `Pyjamas`. O menu lista pastas de expressões e de corpo inteiro; uma pasta de rostos e uma de corpo inteiro com o mesmo nome são uma escolha só, e uma pasta com apenas um tipo informa isso, como `Beach (full-body only)`. Crie pastas na aba **Images**, em **Sprites**.
7. Opcional: abra **Images** e clique em **Add image** (adicionar imagem) para acrescentar até quatro imagens do visual, cada uma com uma legenda, ou em **Generate with AI** (gerar com IA) para criar uma (veja **Gere uma imagem do item** abaixo).
8. Opcional: em **Tags**, digite rótulos como `date, sportswear` e pressione Enter ou clique em **Add**. A lista abaixo do campo sugere tags dos outros itens do card. Clique em uma tag para torná-la uma **palavra-chave**: ela brilha e mostra uma chave. Veja **Tags de palavra-chave** abaixo.
9. Opcional, só para roupas: clique na estrela ao lado do botão de excluir para tornar a roupa a **roupa padrão** do card. Só uma roupa pode ser o padrão; marcar outra com a estrela transfere o padrão para ela.
10. Clique em **Save**.

**Complete um item com a varinha**: a varinha no fim da linha de **Prose** e **Image tags** de um item aberto reescreve esse item. Ela não cria outro. Crie um item, esboce algumas informações, como o nome `outfit a for beach` e uma linha de prosa, e clique na varinha. Em **Prose**, ela escreve o nome, a **Description** e a prosa com base no que já está no item, usando a **Description** e a **Appearance** do card como referência. Uma roupa recebe só o que o personagem veste e carrega. Uma transformação recebe o visual alterado inteiro. Um nome que já parece definitivo, como `Beach bikini set`, é mantido. Um nome provisório é substituído. Em **Image tags**, ela escreve as tags do item: só as da roupa, pois as do card já descrevem o corpo, ou as do visual inteiro de uma transformação, que substituem as do card. Tags existentes que o texto do item não explica, como um gatilho de LoRA, ficam no começo. As **Negative tags** ficam como estão. A varinha usa a mesma conexão da varinha do card (veja [Escreva um campo do card com a varinha](#write-a-card-field-with-the-wand)) e só altera seu rascunho não salvo. Se você editar esses campos durante a execução ou mudar de card, o resultado atrasado não sobrescreve seu trabalho.

**Gere uma imagem do item**: em **Images** do item, clique em **Generate with AI**. O gerador de avatares abre com um enquadramento da cabeça aos pés, para mostrar a roupa inteira. O prompt é preenchido como se viesse de um chat que usa só aquele item: **Appearance** seguida da roupa, ou apenas a transformação, em tags de imagem quando o card as usa, com as respectivas tags negativas. O avatar do card aparece como referência de semelhança. Clique em **Add to Pictures** (adicionar às imagens) para incluir o resultado nas imagens do item. Ali você pode colocar uma legenda ou marcar **Avatar while worn**.

**A roupa padrão** é o que o personagem usa em um chat que não escolhe nenhuma roupa, como a roupa habitual dele. Ela funciona como uma roupa escolhida: a IA a lê depois de Appearance, e as tags de imagem, a pasta de sprites e as imagens de referência dela se aplicam. Mas ela é discreta: uma roupa escolhida também é repetida para a IA depois do histórico do chat para o narrador não esquecê-la; a padrão não, para a história poder mudar de roupa livremente. Escolher outra roupa em um chat a substitui; escolher **Default (name)** (padrão: nome) de novo a traz de volta. **None** (nenhuma) retira a roupa por completo, inclusive a padrão, então o chat lê a Appearance do card como está escrita. Uma transformação em uso que tem prosa também retira a padrão, já que traz o próprio visual, com ou sem roupa. O menu também lista a roupa padrão pelo próprio nome: escolhê-la ali a usa como uma roupa completa, com lembrete, e ela continua sob qualquer transformação.

**Tags de palavra-chave** mencionam roupas e transformações que o personagem tem, mas não está usando, quando a história se aproxima delas. Quando uma das duas últimas mensagens cita uma palavra-chave (como palavra inteira, sem distinguir maiúsculas de minúsculas), a nota `<current_wardrobe>` lista esse item com a descrição dele, como `Saved outfits Miyu owns that fit the scene, to use only if the story calls for a change` ou `Forms Miyu can take that fit the scene, to use only if the story calls for one`. Ela lista no máximo três itens por personagem a cada turno; quando mais correspondem, como várias roupas `casual`, eles se revezam. Os itens já em uso nunca são listados, e as próprias tags nunca chegam à IA.

Para escolher o que um personagem usa em um chat, abra **Chat Settings** (configurações do chat) e expanda **Wardrobe**. Cada personagem e a persona que têm itens de guarda-roupa recebem um menu **Outfit**, e um menu **Form** (forma) quando o card tem uma transformação. Escolha **None** para tirar a roupa, ou **Original** para desfazer a transformação. Quando o card tem uma roupa padrão, o menu também tem **Default (name)**, que é o que o chat usa até você escolher outra coisa, e lista a mesma roupa pelo nome como uma escolha completa. Enquanto uma transformação com prosa está escolhida, o menu começa em **None**, já que a transformação retira a padrão discreta. Cada menu limpa só a própria escolha, então o card volta ao que está escrito assim que as duas são limpas. A escolha é salva no chat, não no card, e vale a partir da próxima resposta.

O Character Tracker pode mudar a roupa e a forma para você. Ative **Change outfits and forms from the story** (mudar roupas e formas conforme a história) nas configurações de **Wardrobe** dele. Quando uma resposta faz um personagem trocar de roupa ou se transformar, o tracker escolhe a roupa ou forma correspondente do guarda-roupa desse personagem, e uma nota curta informa o que mudou. Ele também pode retirar uma roupa quando nenhuma descreve o que o personagem veste (um roupão depois do banho): o personagem passa a usar o que o tracker escreve no campo **Outfit** dele, sem a roupa padrão também. Citar a roupa padrão a traz de volta discretamente ou, sobre uma transformação com prosa, a coloca como uma escolha. Encerrar uma transformação traz de volta a forma original. Ele nunca muda a persona. Para mudar a roupa e a forma dela da mesma maneira, ative a mesma opção em **Persona Stats**. Se a persona também for um dos personagens do chat, o Character Tracker continua responsável por ela. Um nome que não corresponde a nenhum item mantém a escolha como está. Trave o campo **Outfit** de um personagem no tracker para manter a roupa dele, ou o campo **Appearance** para manter a forma. O narrador vê a nova roupa a partir da próxima resposta. Um swipe ou uma resposta regenerada não desfaz a mudança; escolha a roupa de novo em **Wardrobe** se quiser voltar a ela.

Como os prompts de imagem usam isso:

- Quando o card usa **Image tags**, as tags marcadas de uma roupa vêm depois delas. Sem tags marcadas, a prosa dela é adicionada no lugar. As **Negative tags** dela são adicionadas às do card.
- As tags marcadas e as tags negativas de uma transformação substituem as do card. Sem elas, os prompts de imagem usam a prosa da transformação, nunca as tags do card. Uma transformação sem prosa nem tags marcadas mantém as tags do card.
- O que a cena descreve, inclusive a linha de roupa do Character Tracker, continua tendo prioridade sobre o guarda-roupa.

Como os sprites usam isso: enquanto um chat usa um item com pasta de sprites, o chat mostra os sprites dessa pasta, e da pasta do outro tipo (expressões ou corpo inteiro) com o mesmo nome, assim que o item é colocado. O **Expression Engine** também escolhe entre eles. Para uma roupa, uma expressão que falta na pasta vem dos sprites fora de pastas ou, na falta deles, de outra pasta. Uma transformação mostra só os sprites da própria pasta; apenas quando ela não tem rostos, ou não tem sprites de corpo inteiro, esse tipo vem dos demais. Com uma transformação e uma roupa em uso, a pasta da transformação tem prioridade. Uma pasta excluída conta como nenhuma. Um avatar 2D feito de sprites segue a mesma pasta, e uma configuração salva de PNGTuber mostra a versão de cada rosto dessa pasta quando ela tem uma.

Como o narrador usa isso: em um chat em que algum item está em uso, o prompt termina com uma nota curta `<current_wardrobe>` depois do histórico do chat. Ela dá a cada transformação e roupa em uso uma linha curta, com a descrição ou o começo da prosa (como `Raven has taken the "Possessed" form: white hair, red glowing eyes, horns, dark aura.`), para os personagens e a persona, e diz que uma forma muda a aparência do personagem e uma roupa substitui o vestuário dela. O visual completo continua em Appearance. Os itens mencionados por **Tags de palavra-chave** vêm depois. Chats que não usam nada e não correspondem a nenhuma palavra-chave não recebem a nota. Para colocar a nota em outro lugar no Roleplay, adicione um marcador **Current Wardrobe** ao seu preset (veja [Editor de presets e gerenciador de prompts](../prompts/presets.md)) e arraste-o até lá; oculte o marcador para deixar a nota de fora.

Enquanto um item não está em uso, a pasta dele fica fora das escolhas simples do Expression Engine: um `neutral` simples mostra o seu `neutral` fora de pastas, não o `neutral_white` da roupa. O motor ainda vê esses sprites e pode escolher um pelo nome completo, e uma expressão que só essa pasta tem continua sendo usada. Pastas que nenhum item vincula funcionam como antes. Em **Images › Sprites** (imagens › sprites), uma pasta vinculada mostra um selo como **Outfit · White Raven** (roupa · White Raven); clique nele para abrir esse item no Wardrobe. De volta ao item, **Show White Raven in Sprites** (mostrar White Raven em Sprites), abaixo do seletor de pasta, abre a pasta.

Como as imagens de referência usam isso: com **Send Avatar References** (enviar avatares como referência) ativado, o Illustrator, as selfies e os clipes (exceto um clipe que começa pelo avatar) enviam as imagens de referência de uma roupa em uso depois do avatar ou da Character Sheet, e a primeira imagem de referência de uma transformação em uso no lugar deles. Uma imagem com **Reference for image generation** (referência para geração de imagens) desativado nunca é enviada (veja abaixo). Para o Illustrator, elas seguem **Reference pictures go to** (destino das imagens de referência), para que o redator do prompt dele também possa vê-las (veja [Agente Illustrator](../media/illustrator-agent.md)); selfies sempre as enviam ao modelo de imagem, como o avatar. A imagem própria de cada personagem vem primeiro; as imagens de roupa preenchem os espaços restantes. Um serviço de imagens que começa a imagem pela primeira referência, como Stability AI, recebe só a primeira imagem de referência de uma transformação. Um clipe cujo primeiro quadro é o avatar não envia imagens de guarda-roupa: ele começa pelo avatar, ou por um sprite quando não há avatar. Regenerar uma imagem envia as mesmas imagens de novo, na medida em que a conexão usada para regenerar as aceita: uma que começa pela primeira referência recebe só as imagens de transformação. Os cards exportados levam as imagens. No NovelAI V5, marque **Only the outfit** (só a roupa) abaixo de uma imagem de roupa quando outra pessoa veste a roupa nela: a NovelAI usa a roupa, não o rosto dessa pessoa (veja [Provedores de geração de imagens e configuração](../media/image-providers.md)).

**Uma imagem como avatar**: abra as **Images** de uma roupa ou transformação. Você também pode clicar na imagem redonda na linha do item para abri-las. Abaixo de uma imagem, marque **Avatar while worn** (avatar enquanto estiver em uso). Para enquadrá-la como avatar, clique em **Adjust crop** (ajustar o recorte). Em um chat que usa o item, essa imagem substitui o avatar do personagem ou da persona. Ela aparece ao lado das mensagens (inclusive as antigas), no cabeçalho do chat e nos retratos do tracker. O card mantém o próprio avatar: a biblioteca mostra o simples, e cada outro chat segue as próprias escolhas de guarda-roupa. Uma transformação em uso decide. Ela mostra a própria imagem marcada, ou o avatar simples se não tiver nenhuma, mesmo quando a roupa sob ela tem uma. Algumas coisas ainda têm prioridade. Sprites de expressão têm, onde substituem avatares (**Expression Avatars**, **Use expression sprites for tracker portraits**). Um retrato de cena definido no tracker também tem. A lista de chats e as notificações mantêm o avatar simples.

**Avatar ou referência, por imagem**: cada imagem também tem **Reference for image generation**, ativado por padrão. Desmarque-o para uma imagem que deve ser só o avatar: ela nunca vai para a geração de imagens. As duas opções são separadas, então um retrato simples pode ser o avatar enquanto uma ficha de personagem com várias vistas é a referência. Para uma transformação, a primeira imagem dela que é referência é a que substitui o avatar ou a Character Sheet na geração de imagens.

Como as tags são usadas: elas rotulam os itens para você e para os agentes (não mudam a ordem), e nunca são enviadas à IA nem aos prompts de imagem. Um item recolhido mostra as tags abaixo do nome. Um item aceita até 20 tags de até 40 caracteres; uma tag que só difere de outra por maiúsculas e minúsculas é descartada. Pacotes de agentes podem listar itens com as tags deles e escolher um pela tag, como uma roupa com a tag `date`, e podem mudar as tags de um item sem tocar no resto do card. **Professor Mari** também pode lê-las e escrevê-las.

Presets podem posicionar a roupa sozinha com `{{outfit}}` e `{{personaOutfit}}`. Elas ficam vazias quando nada está em uso. Appearance já inclui a roupa, então a maioria dos presets não precisa de nenhuma das duas.

Para remover um item, clique no botão de lixeira dele, confirme com **Delete** e depois **Save**. Chats que o escolheram deixam de usá-lo; a outra escolha deles continua.

<a id="version-history"></a>

## Histórico de versões

Enquanto **Automatic versioning** estiver ativado, cada salvamento pode acrescentar um instantâneo ao painel **Version history** da aba **Metadata**. Até lá, o painel mostra `Previous card states will appear here after the next edit.` Um contador mostra quantos instantâneos estão salvos. Atualizar o personagem a partir de um card mais novo sempre salva um instantâneo antes, mesmo com o botão desligado. Veja [Atualizar um personagem que você já tem](import-export.md#update-a-character-you-already-have).

Para comparar uma versão salva com o card atual:

1. Abra a aba **Metadata**.
2. Em **Version history**, clique em uma versão salva. Uma janela de comparação lista os campos do card lado a lado e marca cada um que mudou.

Para voltar a uma versão mais antiga:

1. Abra a janela de comparação dessa versão ou clique no ícone de restauração dela na lista.
2. Clique em **Restore this version** e confirme.

Marinara salva primeiro o seu card atual no histórico de versões (a não ser que ele já seja igual àquela versão), para você poder voltar a ele depois.

Outros controles do painel:

- O ícone de lápis muda o número de versão do card em um instantâneo, sem restaurá-lo.
- O ícone de lixeira exclui um instantâneo. O seu card atual não muda.
- **Reset** exclui todos os instantâneos salvos e define a versão do card como 1.0. Marinara pede confirmação, e não é possível desfazer. **Reset** fica desligado enquanto houver edições não salvas.

## Revise as atualizações de card propostas por um agente

Em um chat de Roleplay, um agente opcional pode sugerir pequenas edições nos campos do card com base na cena. A janela **Review Character Card Updates** abre para você decidir o que fica. Para cada edição proposta:

- **Approve** aplica a edição, aumenta o número de versão e acrescenta uma entrada ao histórico de versões.
- **Regenerate** pede ao agente que tente de novo.
- **Reject** descarta a edição.

Se o texto mudou depois que a proposta foi feita, o aplicativo avisa antes de deixar você forçar a edição. Para ativar ou desativar esses agentes, veja [Agentes: ajudantes de IA para os seus chats](../agents/agents-overview.md).

## Se não funcionou

- **A varinha não faz nada ou falha.** Confira se você tem uma conexão de texto que funcione. O seu rascunho nunca é sobrescrito quando há falha.
- **Não aparece o botão de avatar por IA.** Adicione primeiro uma conexão de geração de imagens.
- **A Professor Mari não pode ser excluída.** Ela é uma personagem embutida que Marinara restaura a cada inicialização. Veja [Professor Mari, a assistente dentro do aplicativo](../home/professor-mari.md).

## Guias relacionados

- [Personas](personas.md)
- [Importar e exportar cards de personagem](import-export.md)
- [Organizando a biblioteca de personagens](library-organization.md)
