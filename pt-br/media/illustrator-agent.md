# Agente Illustrator

O **Illustrator** (ilustrador) é um agente para download que desenha imagens das suas cenas enquanto você conversa. Este guia mostra como ativá-lo, escolher um estilo de arte e um modelo de imagem e criar clipes. Um agente é um pequeno ajudante de IA que roda automaticamente em um chat.

## O que o Illustrator faz

O Illustrator é um agente de pós-processamento, então roda depois que a IA termina cada resposta. Ele lê a resposta mais recente e decide se o momento merece uma imagem. Se merecer, escreve um prompt de imagem (o texto que diz ao modelo de imagem o que desenhar) e o envia ao seu serviço de imagens. Toda imagem que ele cria é salva na **Gallery** (galeria) do chat.

Ele não desenha a cada mensagem. Depois de criar uma imagem, por padrão ele espera 5 mensagens aceitas do usuário e do assistente antes de poder criar outra. Cada chat de Roleplay pode mudar esse número. Dar swipe ou regenerar uma resposta não faz a contagem avançar. Se ele decidir que um momento não vale uma imagem, pula esse momento.

Ele funciona em chats de Roleplay e de Game mode. Instalá-lo também adiciona as selfies e as [mensagens em vídeo](../conversation/selfies.md#video-messages) do Conversation. A configuração deste guia é para Roleplay. O Game mode tem um botão liga/desliga e opções próprios (veja [Game mode](#game-mode-the-game-illustrator-toggle)).

## Antes de começar

O Illustrator escreve o prompt, mas quem desenha a imagem é um modelo de imagem separado. Você precisa de um. Veja [Provedores de geração de imagens e configuração](image-providers.md).

Há alguns jeitos de dar um modelo de imagem a ele.

1. Defina a tarefa **Images** na aba **Jobs** (tarefas), no painel **Connections** (conexões).
2. Ou dê ao Illustrator um modelo de imagem próprio na tela **Open setup** (abrir a configuração) dele.
3. Ou escolha um só para este chat na lista **Image model** (modelo de imagem) do cartão do Illustrator, em **Chat settings**.

Se nenhum modelo de imagem for encontrado, a imagem falha e o aplicativo pede que você escolha um.

## Como ativar o Illustrator

Antes de começar: instale o **Illustrator** pelo **Agent organizer** (organizador de agentes). Veja [Agentes: ajudantes de IA para os seus chats](../agents/agents-overview.md).

1. Abra o chat de Roleplay que você quer ilustrar.
2. Abra **Chat settings** (configurações do chat) e encontre **Agents**.
3. Ative **Enable agents**.
4. No grupo **Misc agents**, encontre o **Illustrator** e adicione-o com o botão de mais.

Aparece um cartão do **Illustrator** com opções próprias. Os agentes consomem tokens extras e podem acrescentar chamadas ao modelo a cada turno. As estimativas de tokens cobrem só as instruções dos agentes.

<a id="game-mode-the-game-illustrator-toggle"></a>

### Game mode: o botão Game Illustrator

O Game mode não tem o seletor **Prompt mode**. Abra o **Chat settings** do jogo, encontre **Illustrator** em **Agents** (agentes) e ative **Game Illustrator**. Ele cria ilustrações de cena, retratos de personagens e planos de fundo de lugares enquanto você joga. As outras opções dele, como **Automatic visuals** (visuais automáticos) e **Prompt model** (modelo de prompt), aparecem então logo abaixo.

## Escolha um estilo de arte

O seletor **Prompt mode** (que aparece como **Prompt** no cartão) define o estilo de arte de todo prompt que o Illustrator escreve. Um Illustrator novo começa em **Illustration**.

| Estilo | O que desenha |
|---|---|
| **Illustration** | Uma única imagem de cena bem acabada. É o estilo geral. |
| **Comic page** | Uma página de quadrinhos com quadros, balões de fala, legendas e efeitos sonoros. |
| **Colored manga** | Uma cena de mangá colorido, com balões estilizados e efeitos sonoros. |
| **B&W manga** | Uma página de mangá em preto e branco, com traço a nanquim e sombreado em retícula. |
| **Background** | Um cenário ou plano de ambientação, sem personagens. |
| **Selfie** | Uma selfie feita pelo personagem ou um retrato informal. |

A aparência final também depende do seu perfil de estilo. Veja [Perfis de estilo de imagem](style-profiles.md).

Para desenhar uma imagem em outro estilo sem mudar a escolha do chat, digite `/illustrate template=` e o nome do estilo, como em `/illustrate template="Comic Page"`. Veja [Comandos de barra](../chats/slash-commands.md#illustrate-and-make-artifacts).

## Escolha o modelo do prompt

O **Prompt model** é o modelo de texto que escreve o prompt de imagem. Ele não desenha. Escolha-o na lista **Prompt model** do cartão. O padrão é **Agent default** (padrão do agente): o modelo próprio do Illustrator, se você deu um a ele; senão, o seu modelo de Agents; senão, o modelo do chat. As imagens de cena do Game mode usam o modelo de cena, depois o modelo do chat e depois o seu modelo de Agents. O campo mostra o modelo que será usado, e as selfies, os vídeos e as imagens criadas pela caixa de mensagem usam o mesmo. Escolha outro modelo de texto se quiser que outro modelo escreva os prompts.

O modelo de imagem que desenha a imagem é o que você definiu em **Antes de começar**.

## Mantenha os personagens coerentes

Duas configurações do cartão ajudam os personagens a manter a mesma aparência de uma imagem para outra. As duas começam desativadas.

**Attach card appearance** (anexar aparência do card) acrescenta ao prompt de imagem o texto de aparência salvo de cada personagem visível. Em um chat de Roleplay, é uma lista com quatro opções.

- **Off** (desativado)
- **Images only** (só imagens), o comportamento habitual.
- **Videos only** (só vídeos): um clipe recebe o texto de aparência dos personagens que ele mostra. Isso importa mais em um clipe **Prompt only**, que não tem imagem.
- **Images and videos** (imagens e vídeos): as duas coisas.

Com essa opção ativada, um card ou uma persona com **Tags de imagem** em uso envia essas tags no lugar da prosa de **Aparência**. Use quando a prosa foi escrita para o narrador, mas não funciona bem para um modelo de imagem. Mantenha a descrição completa na aba **Prosa** de **Aparência** e coloque uma versão mais curta, em forma de tags, na aba **Tags de imagem**, com **Usar nos prompts de imagem** marcado. Com as tags desmarcadas ou vazias, os prompts de imagem usam a prosa. O narrador sempre vê a prosa. Uma alternativa de Aparência ativa no chat usa as próprias tags ou prosa.

As **Negative tags** de um card ou de uma persona chegam ao modelo que escreve o prompt do mesmo jeito. Ele as copia para o negativo próprio do personagem na NovelAI, ou para o prompt negativo da imagem quando o personagem está sozinho nela, a menos que uma tag conflite diretamente com a cena. Com vários personagens em outro modelo de imagem, elas ficam fora do prompt negativo, que atingiria todos. Marinara não acrescenta nada por cima, então elas nunca são enviadas duas vezes, nem com **Prompt grammar** (gramática do prompt) em **Desativada** (veja [Perfis de estilo de imagem](style-profiles.md#prompt-grammar-modes)).

**Send avatar references** (enviar avatares como referência) envia ao serviço de imagens os avatares de personagens e personas, ou os sprites deles, como imagens de referência, para que o modelo possa copiar um rosto ou uma roupa. Nem todo serviço aceita essas imagens. Em um chat de Roleplay, é uma lista como **Attach card appearance**. Com vídeos incluídos, um clipe cujo **First frame** (primeiro quadro) é **Prompt only** começa com o avatar ou o sprite do personagem, e a opção aparece como **Prompt only (avatar from Send avatar references)**.

Um personagem ou persona com **Use as reference for illustrations** (usar como referência para ilustrações) ativado, abaixo da [Character sheet](../characters/sprites.md#character-sheet), envia essa ficha no lugar do avatar. A ficha vai para as ilustrações mesmo com **Send avatar references** desativado. Nesse caso, só as fichas são enviadas, sem avatares nem sprites. Um card assim não precisa de texto em **Aparência** quando a ficha é enviada a um serviço de imagens que copia um personagem de uma imagem, como NovelAI V4.5 e V5, GPT Image ou Gemini: o redator do prompt deixa a aparência por conta da ficha.

**Reference pictures go to** (destino das imagens de referência) define quem recebe as imagens de referência, incluindo as fichas:

- **Automatic** (automático), o padrão: o modelo de imagem quando a conexão aceita imagens de referência ou as repassa a outra que aceita; caso contrário, o redator do prompt.
- **Image model** (modelo de imagem): apenas o modelo de imagem. Se a conexão não aceitar imagens de referência, nenhuma é enviada.
- **Prompt writer** (redator do prompt): apenas o redator de prompts do Illustrator, que analisa as imagens e descreve o que vê no prompt de imagem.
- **Both** (ambos): o modelo de imagem e o redator do prompt.

Use a opção do redator do prompt para conexões de imagem que não podem receber imagens de referência, como a Pollinations ou os modelos da NovelAI anteriores ao V4.5. Ela precisa de um modelo redator que leia imagens. Se o redator recusar as imagens, a solicitação é enviada de novo sem elas, e esse redator não recebe mais nenhuma até o servidor reiniciar. Um redator cuja conexão está marcada como incapaz de ler imagens não recebe nenhuma. Enviar imagens ao redator custa tokens a cada execução. São enviadas até quatro imagens: as dos cards nomeados em `[illustrate: characters="…"]`, ou, na ausência deles, as dos personagens ativos e da persona do chat, depois as imagens dos itens de [guarda-roupa](../characters/wardrobe.md#reference-pictures) que eles usam, depois as imagens das entradas de lorebook ativas. **What to carry over from the pictures** (o que aproveitar das imagens), você diz o que o redator deve copiar, como apenas a aparência do personagem, sem o estilo artístico. Um chat de Roleplay pode definir seu próprio **Reference pictures go to** em **Send avatar references**.

Você também pode manter um modelo de imagem que não aceita imagens de referência e deixar um segundo modelo desenhar as imagens que têm referências. Veja [Usar outro modelo para imagens com referências](image-providers.md#use-another-model-for-pictures-with-references).

Em um chat de Roleplay, as imagens em **Reference images** (imagens de referência) de uma entrada de lorebook também vão para o modelo de imagem, quando a entrada está ativa na resposta. Use-as para um figurino, um objeto de cena ou um ambiente com que a imagem deve combinar. Nenhuma configuração precisa ser ativada para isso. Só um serviço de imagem que aceita imagens de referência as recebe. Arli AI, SD Web UI e Draw Things não recebem nenhuma, porque começariam a imagem a partir da imagem da entrada. Com **Send avatar references** ativado, elas seguem **Reference pictures go to** como os avatares: **Prompt writer** as envia ao redator, em vez disso, depois das imagens do elenco. Elas vêm depois da **Location reference image** (imagem de referência do local) do [World Maps](../agents/hierarchical-maps.md) e dos avatares, com no máximo seis imagens no total. Uma entrada com **Position** (posição) em **Outlet** só envia as imagens dela quando o Outlet dela é usado, e nunca pelo botão **Illustrate** (ilustrar) da Gallery.

<a id="control-how-often-it-draws"></a>

## Controle a frequência das imagens

O cartão do Illustrator tem um botão **Open setup**, que abre a tela completa de configuração. Lá você define o intervalo de execução padrão e dá ao agente um modelo de imagem próprio.

Cada chat de Roleplay tem o próprio **Image run interval** (intervalo de execução de imagens) no cartão em **Chat settings** ("Messages between automatic images in this chat. 0 means only when you ask."). Um chat sem valor definido usa o valor da tela de configuração, **5** por padrão. O cartão mostra **Using agent default** ou **Chat override**. Clique em **Use agent default** (usar o padrão do agente) para voltar. Quando você adiciona o Illustrator a um chat, a janela de adição mostra o mesmo campo e salva o valor só nesse chat.

Defina **Image run interval** como **0** para o modo só manual. Isso interrompe as execuções automáticas, inclusive os planos de fundo de cena automáticos, mas mantém o agente disponível para as ações da Gallery. Defina um número positivo para retomar.

Para criar uma imagem agora, abra **Chat settings**, expanda **Gallery** e clique em **Illustrate**. O Illustrator roda uma vez, imediatamente, e o botão mostra **Generating...**.

## Crie clipes

Em um chat de Roleplay, **Chat settings → Agents → Illustrator** tem a configuração **Illustrator makes** (o que o Illustrator cria).

- **Pictures** (padrão): só imagens.
- **Pictures and clips**: o Illustrator também pode transformar uma imagem nova em um clipe curto quando o movimento é o ponto central, como ação, uma perseguição ou algo quebrando. Isso inclui imagens que o narrador pede com `[illustrate]`. O Illustrator escreve a descrição do movimento, seguindo as **Video prompting instructions** (instruções de prompt de vídeo) do modelo de vídeo. A imagem aparece primeiro, e Marinara acrescenta o clipe à mesma mensagem quando ele fica pronto.
- **Clips only**: sempre que o Illustrator mostraria uma imagem, ele mostra um clipe curto. A imagem que ele desenha vira o quadro inicial do clipe e vai para a Gallery, não para a resposta. Se o clipe falhar, a imagem aparece.

Os clipes usam o modelo de vídeo de **Scene videos** (vídeos de cena), e cada clipe é uma solicitação de vídeo. Sem um modelo de vídeo funcionando, o Illustrator cria imagens, mesmo com **Clips only**. Agentes personalizados que criam imagens seguem a mesma configuração. Veja [Geração de vídeo de cena](scene-video.md).

**Video run interval** (intervalo de execução de vídeos) aparece quando o Illustrator passa a criar clipes. É quantas mensagens do usuário e do assistente precisam passar depois de um clipe até o próximo, e é separado de **Image run interval**.

- Com **Clips only**, toda execução é um clipe, o **Video run interval** define a frequência com que o Illustrator roda, e o **Image run interval** fica oculto.
- Um chat sem valor usa o **Video run interval** da tela **Open setup**, ou 5.
- **0**: o Illustrator não cria clipes automaticamente. Isso inclui os pedidos com `[illustrate]`, que recebem uma imagem no lugar.
- Uma resposta recebe no máximo **Max videos per reply** clipes (**Settings → Images & video → Video generation**).
- Você ainda pode animar uma imagem pela Gallery. Com **Clips only**, o botão **Illustrate** de uma mensagem cria um clipe.
- Um swipe de uma resposta que recebeu um clipe conta como uma resposta nova e pode receber o próprio clipe. O swipe anterior mantém o clipe dele.

**First frame**, na mesma seção, define de onde parte todo clipe de Roleplay: os clipes do Illustrator, `/video` e o botão **Video** da Gallery. As opções são uma nova imagem do Illustrator, o avatar ou sprite do personagem citado, a imagem com o avatar como alternativa ou nenhuma imagem. As mensagens em vídeo do Conversation usam a mesma configuração.

- **Clips only** com o avatar ou sem imagem: nenhuma imagem é desenhada. O clipe é criado a partir da cena e do movimento escritos pelo Illustrator.
- **Pictures and clips**: a imagem continua aparecendo. Só o clipe começa a partir do avatar, ou de nenhuma imagem.
- Nenhum quadro inicial escolhido: um clipe nunca desenha uma imagem só para si. **Pictures and clips** anima a imagem que o Illustrator acabou de criar. **Clips only**, `/video` e **Video** criam o clipe só a partir da cena.

Um clipe sem imagem própria descreve todos que cita, incluindo a sua persona. O quadro inicial de avatar parte de quem for citado primeiro.

Executar o Illustrator de novo pelo botão **Illustrate** de uma mensagem também segue **Illustrator makes** e **First frame**.

<a id="backgrounds-and-weather"></a>

## Planos de fundo e clima

O Illustrator também cria planos de fundo. No cartão do Illustrator em **Chat settings → Agents**:

- **Gerar planos de fundo de cena** cria um plano de fundo quando a história chega a um novo lugar, a menos que você já tenha uma imagem dele.
- **Versões climáticas dos planos de fundo** (versões dos planos de fundo com clima) refaz o plano de fundo atual com o clima da história, desenhando a chuva ou a neve em movimento só nas janelas do ambiente.
- **Versões de fundos por hora do dia** repinta o fundo ao amanhecer, de dia, ao pôr do sol ou à noite quando a hora da história muda.
- **Verificações do modelo de decisão** faz um modelo de decisão verificar cada resposta por novos lugares, clima ou hora do dia, para os fundos não esperarem o intervalo de execução.

Todas essas opções ficam desativadas por padrão. Veja [Versões de clima dos fundos](../roleplay/backgrounds.md#weather-versions-of-backgrounds).

<a id="check-pictures-with-a-decision-model"></a>

## Verificar imagens com um modelo de decisão

Com um [modelo de decisão embutido que lê imagens](../connections/decision-models.md#features-that-look-at-pictures) (Liquid d1, Valen ou Winnow), o cartão do Illustrator oferece mais três configurações. Todas começam desligadas e ficam desativadas com um ⓘ sem um modelo assim.

- **Verificação de imagens** analisa cada nova imagem, versão de clima e selfie e verifica se ela mostra o que foi pedido. Uma selfie também é comparada com o avatar do personagem. **Criar outra se não corresponder** desenha a imagem mais uma vez se ela não passar na verificação. **Sempre criar duas e manter a melhor** desenha duas e mantém a melhor. Cada imagem extra é outra geração de imagem.
- **Also check** (verificar também), abaixo de **Picture check**, adiciona suas próprias verificações, uma por linha, até 6, como `Kaelen has short red hair`. Comece uma linha com `not:` para algo que a imagem não deve mostrar, como `not: The picture has writing or a watermark`.
- **Skip a picture the newest one already shows** (pular uma imagem se a mais recente já mostra o mesmo) compara a imagem mais recente do chat com o que está prestes a ser desenhado e não desenha a nova imagem se ela for repetir a mais recente. As imagens que você pede são sempre criadas.
- **Reuse a library background that looks like the place** (reutilizar um plano de fundo da biblioteca parecido com o local) ajuda **Generate scene backgrounds**: quando nenhum plano de fundo da biblioteca tem o nome de um novo local, o modelo de decisão analisa até 4 planos de fundo da biblioteca que compartilham uma palavra com o local e mostra um plano de fundo correspondente da biblioteca, em vez de pintar um novo. Quando o modelo de **Embeddings** lê imagens, como o Nemotron-3.5-Embed-1B embutido, o modelo de decisão olha primeiro os 2 planos de fundo mais parecidos com o local, mesmo que não compartilhem nenhuma palavra com ele (veja [Modelo de embedding embutido](../connections/providers-reference.md#built-in-embedding-model)).

Em um chat de Conversation, **Picture check** fica no cartão do Illustrator para selfies.

Uma verificação que não consegue rodar conta como aprovada, então a imagem é mantida.

## Vários personagens na NovelAI

Quando o modelo de imagem do Illustrator é a NovelAI com um modelo V4, V4.5 ou V5, o modelo que escreve o prompt acrescenta uma descrição de personagem para cada personagem visível, mesmo quando só um está visível. Cada descrição traz a aparência, a roupa, a expressão e a pose daquele personagem. Ela só recebe uma posição aproximada no quadro quando a cena tem um arranjo claro; caso contrário, a NovelAI posiciona os personagens por conta própria. Marinara compara as descrições com a lista de personagens da cena, descarta as que não consegue associar e envia as demais à NovelAI como prompts nativos de personagem, junto com o prompt principal. Isso evita que cabelo, roupas e outros traços se misturem entre os personagens. As imagens de **Illustrate** e do comando `[illustrate]` de um personagem recebem as mesmas descrições.

O V5 aceita até 22 personagens. O V4 e o V4.5 aceitam até 6. Com mais personagens visíveis, os mais importantes são mantidos e os demais viram figuras de fundo sem nome.

Os traços fixos vêm do campo **Appearance**. Se ele já contém tags Danbooru, elas são copiadas como estão. Se contém prosa, o modelo que escreve o prompt a converte em tags. As roupas vêm do traje atual no tracker de personagens, quando o tracker está rodando, e também são convertidas em tags.

Com **Attach card appearance** ativado, esse modelo também recebe o texto completo de Appearance de cada card e persona do chat, para que o texto de cards longos e de cards de elenco (cards que descrevem vários personagens) não seja cortado. Cards de elenco que descrevem vários personagens no formato `[NAME] tags | [NAME] tags` são listados por personagem. O modelo copia os traços fixos para a descrição correspondente, trata as tags de roupas do card como um padrão que o tracker ou a cena substitui e ignora personagens que não estão na cena. Quando as descrições voltam, Marinara acrescenta uma linha de aparência ao prompt principal apenas para um personagem visível que o modelo deixou sem descrição. Quando o modelo pula as descrições por completo, Marinara acrescenta a linha apenas para os personagens que ele listou como visíveis e deixa de fora um cujas tags já estão no prompt principal.

Não é preciso configurar nada. As descrições só aparecem com a NovelAI no próprio servidor dela, então um proxy ou outro serviço não é afetado. Com **Review image and video prompts** (mostrar os prompts de mídia antes de enviar) ativado, a janela de revisão lista as descrições abaixo do prompt principal, somente leitura. Edite o prompt principal como de costume.

## Salvar nas galerias e inspecionar o prompt

Em **Settings → Images & video → Overall generations** (configurações → imagens e vídeo → gerações em geral), **Save generated images to character galleries** (salvar imagens geradas nas galerias dos personagens) vem ativado por padrão. Desative para não adicionar mais ilustrações e selfies do chat às galerias dos personagens e personas retratados. As imagens continuam aparecendo na conversa e na Gallery do chat, e os salvamentos explícitos na galeria continuam funcionando. As entradas existentes não mudam. As galerias compartilham arquivos de imagem, então essa configuração controla quais galerias listam uma imagem. Ela não exclui nenhum arquivo.

Nas novas ilustrações da NovelAI, o inspetor de imagens mostra o prompt de cena e estilo seguido das descrições positivas de personagem, separadas por ` | `. O prompt salvo na galeria é o mesmo.

Para desenhar uma ilustração de novo com um prompt alterado, sem gerar a resposta de novo, abra-a e use **Regenerate image** (gerar a imagem de novo). Veja [Gerar uma imagem de novo](scene-backgrounds.md#regenerating-an-image).

Para ilustrar uma mensagem anterior de Roleplay ou um intervalo de mensagens, use `/illustrate range=12` ou `/illustrate range=12-18`. Veja [Comandos de barra](../chats/slash-commands.md).

## Guias relacionados

- [Provedores de geração de imagens e configuração](image-providers.md)
- [Perfis de estilo de imagem](style-profiles.md)
- [Planos de fundo de cena e a galeria](scene-backgrounds.md)
- [Agentes: ajudantes de IA para os seus chats](../agents/agents-overview.md)
- [Conectando a um provedor de IA](../connections/connecting-to-a-provider.md)
