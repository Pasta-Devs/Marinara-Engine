# Criando e editando personagens

O card de personagem é o arquivo que define um personagem de IA: quem ele é, como fala, qual é a aparência dele e como começa um chat com ele. Você escreve o card no Character editor (editor de personagem). A IA lê os campos do card a cada resposta, então um texto claro e específico deixa o personagem mais coerente.

## Crie um personagem

1. Clique em **Characters** (personagens) na barra de navegação superior. Se não encontrar esse item, abra **More** (mais) primeiro.
2. Clique em **Add** (adicionar). A janela **Create character** (criar personagem) abre.
3. Digite um nome em **Name \***. O nome é obrigatório.
4. Clique no círculo redondo do avatar para adicionar uma imagem. Essa etapa é opcional.
5. Clique em **Create character**.

O card é salvo com os campos vazios, e o Character editor abre.

6. Abra a seção **Personality & story** (personalidade e história) e escreva a **Description**: quem é o personagem. Depois abra **Greetings & dialogue** (saudações e diálogo) e adicione uma **First message**, que é como um chat de Roleplay começa.
7. Clique em **Save** no cabeçalho.

Se você já tem um arquivo de card, clique em **Import / Export** (importar / exportar) em vez disso. Veja [Importar e exportar cards de personagem](import-export.md).

### Comece um chat com o seu personagem

Escolha o personagem quando começar um chat. Veja [Roleplay mode: primeiros passos](../roleplay/getting-started.md) ou [Conversation mode: primeiros passos](../conversation/getting-started.md).

<a id="the-character-editor-at-a-glance"></a>

## O Character editor de relance

O editor de personagens substitui a área do chat por um espaço de trabalho de página inteira. Um painel lateral lista as seções em cinco grupos. Todas as seções ficam em uma única página que você rola, e um clique em uma seção da lista leva você até ela. Cada seção da lista mostra um status curto, como **Needs a name** ou **3 of 4**. Digite em **Find a setting** (encontrar uma configuração) no topo da lista para encontrar a seção que contém um campo. Em uma tela estreita, a lista fica em um painel recolhido que você abre pelo nome da seção acima do formulário.

| Grupo | Seções |
| --- | --- |
| **Who they are** (quem são) | **Basics** (básico), **Personality & story** |
| **How they look** (como são visualmente) | **Appearance** (aparência), **Colors** (cores), **Images** (imagens) |
| **How they talk** (como falam) | **Greetings & dialogue**, **Player setup**, **Conversation** (conversa), **Voice** (voz) |
| **Their world** (o mundo deles) | **Lorebook**, **Game stats** (estatísticas de jogo) |
| **Behind the scenes** (bastidores) | **Prompts & scripts** (prompts e scripts), **Card details** (detalhes do card) |

O cabeçalho reúne os controles que você mais usa:

- A seta **Back**, o quadro do avatar, um campo de nome e um campo de título ou comentário para uma etiqueta curta, como `Modern AU version`. Uma linha logo abaixo mostra o criador e a versão.
- **Save**. O botão fica desligado até você mudar alguma coisa. Enquanto trabalha, ele mostra **Uploading…** (um avatar está sendo enviado), **Embedding…** (um lorebook está sendo adicionado ao card) ou **Saving…**.
- A estrela **Favorite**.
- O menu **…** (**More actions**, mais ações) reúne:
  - **Ask Professor Mari** (falar com a Professor Mari) abre uma conversa sobre este card.
  - **Export character**. Veja [Importar e exportar cards de personagem](import-export.md).
  - **Update from card file…** (atualizar por arquivo de card…) e, para um card do Card browser, **Check for update** (procurar atualização). Veja [Atualizar um personagem que você já tem](import-export.md#update-a-character-you-already-have).
  - **Move to Personas** (mover para Personas), que move este card para as suas personas. Veja [Mover um card entre Characters e Personas](personas.md#move-a-card-between-characters-and-personas).
  - **Import character as persona**, que copia este card para uma nova persona. Veja [Personas](personas.md).
  - **Duplicate character**.
  - **Delete character**.

Ao sair do editor, as suas mudanças são salvas antes. Se o salvamento falhar, o editor continua aberto com o seu rascunho para você tentar de novo.

Seções que têm guia próprio:

| Seção | Guia |
| --- | --- |
| **Appearance** (a parte **Wardrobe**) | [Guarda-roupa: roupas e transformações](wardrobe.md) |
| **Colors** e **Game stats** | [Cores do personagem e estatísticas de Roleplay](colors-and-stats.md) |
| **Images** | [Sprites de personagem](sprites.md) e [Galerias de personagens e personas](galleries.md). Veja [Imagens](#images) abaixo. |
| **Player setup** | [Player setup](interactive-onboarding.md) |
| **Conversation** | [Perfis do Conversation mode](../conversation/profiles.md) |
| **Lorebook** | [Vincular lorebooks a personagens](../lorebooks/linking-to-characters.md) |

As partes abaixo cobrem as outras seções, além de avatares e histórico de versões.

<a id="metadata-tab"></a>

<a id="basics"></a>

## Básico

A seção **Basics** reúne o avatar e os detalhes que dão nome e organizam um card. A maioria não é enviada à IA.

- O avatar, com a ferramenta de recorte. Veja [Adicione um avatar](#add-an-avatar).
- **Name**. O nome exibido. Nos prompts, ele é `{{char}}`, um marcador que Marinara substitui pelo nome do personagem.
- **Creator**. Quem fez o card, para dar os créditos quando você compartilhar.
- **Title / comment** (título / comentário). Um rótulo curto como `Modern AU version`, mostrado abaixo do nome.
- **Other names** (outros nomes). Apelidos, nomes completos ou títulos pelos quais o personagem também é conhecido, como `Clark Kent, Kal-El, Mr. Kent`. Separe os nomes por vírgulas e pressione <kbd>Enter</kbd> ou clique em **Add**. Nos chats de Roleplay, eles podem aparecer na cor do nome. O Character Tracker também vincula ao card um personagem que acompanha por um desses nomes. Veja [Cores do personagem](colors-and-stats.md#the-three-colors).
- **Tags**. Digite as tags no campo de adicionar tag e pressione <kbd>Enter</kbd> ou clique em **Add**. Separe várias tags com vírgulas. O campo sugere as tags que a sua biblioteca já usa, das mais usadas para as menos usadas. Remova uma tag pelo X dela, ou todas com **Remove all**.
- **Talkativeness**. Um controle deslizante de 0 a 100 por cento. Ele define com que frequência este personagem fala nos chats em grupo. O padrão é 50 por cento.

<a id="card-tab"></a>

<a id="personality--story"></a>

## Personalidade e história

A seção **Personality & story** reúne os campos que definem como o modelo vê e interpreta o personagem. Cada campo mostra o seu tamanho estimado em tokens (pequenos pedaços de texto que o modelo lê).

| Campo | O que escrever | Enviado para a IA |
| --- | --- | --- |
| **Description** | A identidade geral e o papel do personagem. | Em todo prompt |
| **Personality** | Temperamento, hábitos de fala, padrões de comportamento. | Sim |
| **Backstory** | História, origem, relações importantes. | Sim |
| **Scenario** | O cenário padrão dos chats novos com este personagem. | Sim |
| **Public face** (face pública) | O card sem as partes privadas. | Só quando uma macro ou configuração pedir |

**Public face** é o que os outros personagens podem ver ou saber sobre o personagem: aparência, jeito, papel, reputação e relacionamentos que não são segredo. Deixe de fora segredos, pensamentos íntimos, histórico privado e instruções de interpretação. Esse campo nunca é enviado como parte do card. Um prompt só o lê onde você coloca a macro `{{publicFace}}`, ou `{{personaPublicFace}}` para a sua persona. Veja [Macros de prompt](../prompts/macros.md#identity-character-and-persona-macros). Em um chat de grupo de Roleplay no modo Individual, **Others' public faces** envia o conteúdo aos turnos dos outros personagens. Veja [Mais configurações de Individual](../chats/group-chats.md#more-individual-settings). Um agente cuja fonte **Characters** ou **Persona** está definida como **Public face** lê o campo no lugar do card. Veja [Outras configurações](../agents/custom-agents.md#other-settings). Com **Send public faces** ativado, o Impersonate em Roleplay lê esse campo no lugar do card. Veja [Configurações do Impersonate](../chats/guided-and-impersonate.md#the-impersonate-settings). Para a sua persona, a opção **Send public face** (enviar face pública) de um chat de Roleplay envia esse campo no lugar do resto do card da persona. Veja [Envie só a sua face pública](choosing-your-persona.md#send-only-your-public-face).

<a id="appearance"></a>

## Aparência

A seção **Appearance** reúne o campo **Appearance** (aparência física, roupas, detalhes visuais) e o [guarda-roupa](#dress-a-character-with-the-wardrobe). O campo é enviado à IA e também é usado para preencher o prompt de avatar por IA.

**Aparência** tem duas abas, **Prosa** e **Tags de imagem**. **Prosa** é o texto da aparência em si. **Tags de imagem** guarda tags curtas para prompts de imagem, como uma palavra de ativação de LoRA (uma palavra-chave que ativa um estilo de imagem personalizado). Digitar tags marca **Usar nos prompts de imagem**, e um ponto na aba indica que elas estão em uso. Enquanto a opção está marcada e as tags estão preenchidas, os prompts de imagem usam essas tags exatamente como foram escritas, e a prosa é incluída apenas como informação de contexto. Desmarque a opção para manter as tags sem usá-las: os prompts de imagem passam a usar **Prosa**. O prompt de avatar por IA também é preenchido a partir das tags. O narrador sempre vê o texto de **Prosa**. A seção **Imagens** leva até aqui com **Ir para Aparência**. A aba **Tags de imagem** tem sua própria varinha. Veja [Tags de imagem pela varinha](#image-tags-from-the-wand).

Abaixo das tags, **Negative tags** lista aquilo com que o personagem nunca deve ser desenhado, como `bangs` para um personagem cujo cabelo comprido sempre ganha franja nas imagens. Elas compartilham **Usar nos prompts de imagem**: digitá-las também marca a opção. Com as tags acima vazias, os prompts de imagem ainda usam a **Prosa**, mais as tags negativas. O destino delas depende da imagem:

- **NovelAI com os prompts por personagem**: vão para o negativo próprio deste personagem, então os outros personagens mantêm a franja.
- **Só este personagem na imagem** (uma ilustração, uma selfie, um avatar, um retrato do tracker): vão para o prompt negativo da imagem.
- **Vários personagens em outro modelo de imagem**: ficam de fora do prompt negativo compartilhado, que atingiria todos. O Illustrator continua mantendo esses traços fora da imagem.

Para o Illustrator, elas seguem **Attach card appearance**. Veja [Agente Illustrator](../media/illustrator-agent.md).

<a id="images-tab"></a>

<a id="images"></a>

## Imagens

A seção **Images** reúne como o personagem aparece nas imagens. Os botões no topo levam a cada parte:

- **Character sheet**: uma imagem de referência do personagem. Clique em **Manage** para criar, enviar ou escolher uma. Ative **Use as reference for illustrations** (usar como referência para ilustrações), abaixo dela, para enviá-la no lugar do avatar em ilustrações, selfies e clipes. Veja [Character sheet](sprites.md#character-sheet).
- **Selfie instructions** (instruções para selfies) são orientações opcionais para as selfies do personagem no modo Conversation, como o estilo da câmera ou as expressões. Noodle e Slurp também podem usá-las se você ativar a opção nas configurações deles. Veja [Selfies](../conversation/selfies.md).
- **Sprites** reúne expressões, sprites de corpo inteiro e clipes de chamadas. Veja [Sprites de personagem](sprites.md).
- **Gallery** (galeria) guarda imagens e vídeos vinculados ao personagem. Veja [Galerias de personagem e de persona](galleries.md).

A seção **Images** de uma persona tem as mesmas partes, exceto **Selfie instructions**.

## Saudações e diálogo

A seção **Greetings & dialogue** define como um chat começa e como o personagem soa:

- **First message**. A mensagem de abertura de um chat novo de Roleplay. Os chats de Conversation e de Game não começam com uma saudação.
- **Alternate greetings**. Mensagens de abertura extras. Quando você começa um chat de Roleplay, pode escolher qual delas usar. Use os controles de subir e descer para reordená-las e o X para remover uma.
- **Example dialogue**. Trocas de exemplo que ensinam a voz do personagem. Use `<START>` para separar as trocas, e `{{user}}` e `{{char}}` como marcadores.

```text
<START>
{{user}}: Hello!
{{char}}: *waves excitedly* Hey there!
```

As saudações e as mensagens de exemplo podem mostrar imagens da Gallery do personagem. Veja [Reutilizar uma imagem da galeria em mensagens e saudações](galleries.md#reuse-a-gallery-image-in-messages-and-greetings). Quando as saudações mostram imagens de outros sites, **Save images locally** (salvar imagens localmente) guarda uma cópia delas na Gallery. Veja [Salvar imagens da web das saudações](galleries.md#save-web-images-from-greetings).

<a id="write-a-card-field-with-the-wand"></a>

## Escreva um campo do card com a varinha

**Summary**, **Description**, **Personality**, **Backstory**, **Appearance** (nas duas abas), **Scenario**, **Public face**, **Example dialogue**, **First message** e cada **Alternate greeting** têm um botão só com o ícone de varinha acima do campo. A dica do botão mostra o nome do campo que ele escreve.

Antes de começar: configure uma conexão de texto que funcione. Veja [Conectando a um provedor de IA](../connections/connecting-to-a-provider.md).

1. Escreva no campo as ideias que deseja manter, como `smart, scientist, handsome`, ou deixe-o vazio.
2. Preencha os outros campos do card que a IA deve usar como referência. Você não precisa salvar antes.
3. Clique na varinha do campo. Marinara escreve esse campo, usando o seu texto como ponto de partida. O tamanho depende de quanto o seu texto e o card dizem. Se o campo tiver um formato, como tópicos ou linhas com rótulos, ou se o texto dele pedir um, a varinha mantém esse formato.
4. Edite o resultado e clique em **Save**. Para recuperar o texto anterior, clique em **Undo** (desfazer) na mensagem que aparece quando a varinha termina.

Algumas varinhas escrevem outra coisa:

| Campo | O que a varinha escreve |
| --- | --- |
| **Summary** (resumo) | Uma ou duas frases a partir do nome do card e dos campos **Description**, **Personality**, **Backstory** e **Scenario**. Elas substituem o texto do campo. |
| **Example dialogue** | Duas ou três trocas curtas de exemplo. |
| **First message** e **Alternate greeting** | Uma mensagem de abertura de um a três parágrafos que deixa a sua resposta em aberto. Em um **Alternate greeting** vazio, ela começa em uma situação diferente das outras saudações. |
| **Public face** | O restante do card sem as partes privadas. |
| **Image tags** (Tags de imagem) em **Appearance** (Aparência) | Uma linha de tags de imagem. Veja [Tags de imagem pela varinha](#image-tags-from-the-wand). |

A varinha usa o modelo que tem a tarefa **Agents** (agentes) em **Connections** (conexões) ou, se não houver um, o modelo **Main** (principal). Se esse modelo falhar, entra o que você definiu em **If it fails** (se falhar).

A varinha substitui apenas o campo escolhido no seu rascunho não salvo. Se a geração falhar, o seu texto continua lá. Se você editar esse campo enquanto espera, ou mudar para outro card, um resultado atrasado não sobrescreve o seu trabalho. **Undo** também não mexe em um campo que você mudou depois de usar a varinha. Você não precisa da Professor Mari para usar a varinha.

<a id="image-tags-from-the-wand"></a>

### Tags de imagem pela varinha

A varinha na aba **Tags de imagem** de **Aparência** escreve as tags a partir do texto de aparência do card, principalmente do próprio campo **Aparência**. Ela marca **Usar nos prompts de imagem**.

- As tags que já estão na caixa e que o texto de aparência não explica, como uma palavra de ativação de LoRA, ficam exatamente como você as escreveu, no início da linha.
- Depois vêm as novas tags: `1girl`, `1boy` ou `1other`, seguidas dos traços permanentes: corpo, cabelo, olhos, pele, rosto e marcas. Sem tags mantidas, a linha começa com `1girl`, `1boy` ou `1other`.
- As novas tags são em inglês, em minúsculas, no estilo que os modelos de imagem conhecem do Danbooru (um site de imagens de anime cujas tags muitos modelos aprenderam), separadas por vírgulas.
- As novas tags usam apenas traços que o card informa. Roupas, expressões, poses e lugares ficam de fora, porque mudam de cena para cena.

As tags vêm do modelo, não de uma lista de tags reais do Danbooru, então uma tag pode ser escrita de um jeito que o seu modelo de imagem não conhece. Confira a linha e edite antes de salvar.

<a id="add-an-avatar"></a>

## Adicione um avatar

O avatar é a imagem exibida para o personagem no chat e na sua biblioteca.

### Faça upload de uma imagem

1. Clique no quadro do avatar, no cabeçalho do editor.
2. Escolha um arquivo de imagem. A nova imagem aparece na hora.

Você também pode enviar, gerar, editar ou remover o avatar na seção **Basics**. Para recortá-lo, clique na imagem ali, arraste o quadrado ou os cantos dele e depois clique em **Done** (concluir).

### Gere um avatar com IA

Antes de começar: adicione uma conexão de geração de imagens. O botão de avatar por IA só aparece quando você tem uma. Veja [Conectando a um provedor de IA](../connections/connecting-to-a-provider.md).

1. Passe o mouse sobre o quadro do avatar e clique no botão de varinha. A janela **Generate character avatar** abre.
2. Escolha uma **Image generation connection** (conexão de geração de imagens).
3. Confira ou edite o **Avatar prompt**. Ele parte das **Tags de imagem** de **Appearance** quando **Usar nos prompts de imagem** está marcado e elas estão preenchidas. Caso contrário, usa **Appearance**, depois **Description** e depois **Personality**, o primeiro que tiver texto.
4. Se o card já tiver um avatar, você pode marcar **Use current avatar as a reference**. Se ele tiver uma [Character sheet](sprites.md#character-sheet), você pode marcar **Use the character sheet as a reference** (usar a ficha de personagem como referência) e deixar o prompt vazio.
5. Clique em **Generate**. Para tentar de novo, clique em **Regenerate**.
6. Clique em **Use avatar** quando gostar do resultado.

O tamanho da imagem vem do tamanho de imagem **Portraits**, nas configurações de geração de imagens. O padrão é 1024 por 1024. Se **Review image and video prompts** (mostrar os prompts de mídia antes de enviar) estiver ativado, uma etapa de revisão do prompt aparece antes de cada pedido.

<a id="voice-tab"></a>

## Voz

A seção **Voice** define como o personagem soa quando o Text to speech lê as falas dele em voz alta.

- **Voice**. A voz deste personagem. Uma mudança é salva na hora, sem **Save**. É a mesma configuração da linha deste personagem nas configurações da tarefa **Voice** em **Connections**. Deixe em branco para usar a voz padrão. Se outro card com nome correspondente tem uma voz (por exemplo, se este card é uma cópia dele em um universo alternativo, ou AU), o campo vazio mostra o nome dessa voz, porque este card também a usa.
- **Preview** (ouvir). Toca uma frase curta com essa voz. A frase diz o nome do personagem, ou o **Phonetic name**, quando houver um definido.
- **Phonetic name**. Uma grafia opcional, usada apenas para corrigir a pronúncia. Ele faz parte do card, então clique em **Save** para mantê-lo.

Se o Text to speech estiver desligado, ou se todos os personagens compartilharem uma única voz, uma observação curta substitui o campo **Voice**. Com uma única voz compartilhada, a observação oferece **Use a voice per character** (usar uma voz por personagem). **Open Text to speech settings** (abrir as configurações de Text to speech) abre as configurações da tarefa **Voice** em **Connections**. Veja [Configuração de Text to speech (TTS)](../media/tts-setup.md).

<a id="advanced-tab"></a>

## Prompts e scripts

A seção **Prompts & scripts** reúne controles de prompt. Deixe-os vazios em um personagem comum. Eles valem nos modos Conversation, Roleplay e Game. Um preset de Conversation ou de Game muda o prompt ao redor, mas não desativa o Post-history instructions nem o Depth prompt do personagem.

- **System prompt**. Instruções específicas do personagem, acrescentadas pelo bloco de personagem do preset ativo, pelo contexto de personagem de Conversation ou pelo card de personagem de Game. Isso não substitui o prompt de sistema principal do chat.
- **Post-history instructions**. Texto colocado depois do histórico do chat, logo antes de a IA escrever, como "Stay in character".
- **Depth prompt**. Texto inserido no histórico do chat. **Depth** é quantas mensagens para trás: 0 fica logo depois da mensagem mais recente. O padrão é 4. **Role** é **System**, **User** ou **Assistant**. O padrão é System.

A seção **Regex scripts** guarda scripts de busca e substituição só deste personagem. Veja [Scripts de regex](../extending/regex-scripts.md).

<a id="use-an-alternative-field-in-selected-chats"></a>

## Use um campo alternativo em chats selecionados

Um campo alternativo dá ao mesmo personagem outra descrição, aparência, história ou outro detalhe nos chats escolhidos, enquanto todos os outros mantêm o original. Os campos **Description**, **Personality**, **Backstory**, **Scenario**, **Public face**, **Appearance** (Aparência) e **Example dialogue** têm **Add alternative field** (adicionar campo alternativo) abaixo deles.

1. Clique em **Add alternative field** abaixo do campo que deseja variar. Marinara copia o texto do campo para uma nova alternativa.
2. Opcional: clique no título dela, como **Backstory alternative 1** (Alternativa 1 de História do personagem), e digite um nome, como `Young`. Os nomes têm até 60 caracteres. Deixe o nome vazio para manter o título numerado.
3. Edite a alternativa. Ela tem a própria varinha, que usa o texto e o nome da alternativa como ponto de partida e não muda o campo original. Sem texto e sem nome, ela escreve uma versão diferente do original e das suas outras alternativas.
4. Abra **Active in 0 chats** (ativo em 0 chats) e marque os chats que devem usá-la. Só aparecem os chats que incluem este personagem.
5. Clique em **Save**.

Você também pode escolher de dentro de um chat. Abra **Chat settings** (configurações do chat) e expanda **Card field alternatives** (alternativas dos campos do card). A seção lista a persona do chat e cada personagem do chat que tenha alternativas, com um menu por campo. Escolha **Original** ou uma alternativa pelo nome. O card é salvo na hora, e a escolha vale a partir da próxima resposta. A seção fica escondida quando nada no chat tem alternativas.

Regras:

- Um chat só pode usar uma alternativa por campo. Marcar um chat em outra alternativa, ou escolher outra em Chat settings, move o chat para lá.
- Sem chats marcados, a alternativa fica inativa para depois.
- Uma alternativa vazia limpa esse campo nos chats dela.
- Uma alternativa de **Aparência** tem suas próprias abas **Prosa** e **Tags de imagem**, com as próprias **Negative tags**. Nos chats dela, suas tags e tags negativas substituem as do card. Com as tags vazias ou desmarcadas, os prompts de imagem usam a prosa da alternativa, nunca as tags do card. Uma nova alternativa também copia as tags do card. Sua aba **Tags de imagem** tem uma varinha própria, que lê a prosa e as tags da alternativa.
- As substituições de cenário e de aparência para imagens específicas do chat continuam tendo prioridade.
- **Summary** não tem alternativas. As que você criou em uma versão anterior do aplicativo continuam no card e nas exportações dele, mas nada as usa.
- Se o personagem sair de um chat, a atribuição naquele chat fica suspensa e volta a valer quando você adicionar o personagem de novo.
- Exportar, importar e duplicar cards e converter entre personagens e personas mantém o texto alternativo, mas limpa as marcações de chats. Backups do perfil completo mantêm as marcações.

Para remover uma alternativa, clique no botão de lixeira dela, confirme com **Delete** e depois clique em **Save**. Os chats dela voltam ao campo original. O campo original nunca é excluído junto com uma alternativa.

<a id="dress-a-character-with-the-wardrobe"></a>

## Vista um personagem com o guarda-roupa

O **Wardrobe** fica abaixo do campo **Appearance**, na seção **Appearance**. Ele guarda roupas, que acrescentam à aparência, e transformações, que a substituem, para que um chat possa mudar o visual de um personagem sem copiar o card inteiro. Escolha o que um personagem veste em **Chat settings → Wardrobe**. Veja [Guarda-roupa: roupas e transformações](wardrobe.md).

## Detalhes do card

A seção **Card details** reúne as informações que você usa para acompanhar e compartilhar um card. Nada disso é enviado à IA nos chats.

- **Character ID**. Somente leitura. Aparece depois que o card é salvo. Clique em **Copy** para copiá-lo.
- **Version**. Um número de versão que você define, como `1.0`. O botão liga/desliga **Automatic versioning** ao lado mantém as versões anteriores e aumenta esse número quando o card muda. Salvamentos comuns só adicionam um instantâneo ao histórico de versões enquanto esse botão está ligado.
- **Split description into fields** (dividir descrição em campos). Um botão que move o texto identificado por rótulos (personalidade, aparência, história do personagem, cenário, regras, diálogo de exemplo) de **Description** para os campos próprios. Você vê um resumo curto primeiro, e aplicar a mudança salva o card como uma nova versão. O botão fica desativado enquanto **Description** está vazio.
- **Summary** (resumo). Uma ou duas frases sobre o personagem, para você. O resumo aparece na tela inicial, na prévia do card e nos resultados de busca. A varinha do campo o escreve a partir do card. Veja [Escreva um campo do card com a varinha](#write-a-card-field-with-the-wand).
- **Creator notes**. Notas sobre o card, como dicas de uso. Elas nunca são enviadas à IA.
- O painel **Version history**. Veja [Histórico de versões](#version-history).

<a id="version-history"></a>

## Histórico de versões

Enquanto **Automatic versioning** estiver ativado, cada salvamento pode acrescentar um instantâneo ao painel **Version history** da seção **Card details**. Até lá, o painel mostra `Previous card states will appear here after the next edit.` Um contador mostra quantos instantâneos estão salvos. Atualizar o personagem a partir de um card mais novo sempre salva um instantâneo antes, mesmo com o botão desligado. Veja [Atualizar um personagem que você já tem](import-export.md#update-a-character-you-already-have).

Para comparar uma versão salva com o card atual:

1. Abra a seção **Card details**.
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

Em um chat de Roleplay, um agente opcional pode sugerir pequenas edições nos campos do card com base na cena. A janela **Review character card updates** abre para você decidir o que fica. Para cada edição proposta:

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
- [Guarda-roupa: roupas e transformações](wardrobe.md)
- [Importar e exportar cards de personagem](import-export.md)
- [Organizando a biblioteca de personagens](library-organization.md)
