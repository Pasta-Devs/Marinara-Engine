# Selfies

Uma selfie é uma imagem que um personagem gera de si mesmo e envia em um chat de Conversation, como uma foto compartilhada em um aplicativo de mensagens. Este guia cobre como ativar as selfies, escolher a aparência delas, pedir uma à mão e as mensagens em vídeo.

As selfies vêm do pacote opcional **Illustrator** e usam a geração de imagens. Cada selfie é uma requisição de imagem ao serviço que você escolhe, então elas só gastam algo depois que você as ativa. Elas são diferentes das imagens de cena no Roleplay e no Game Mode.

## Ative as selfies

Antes de começar: instale o **Illustrator** em **Agents → Agent Organizer** e adicione uma conta de imagens, que é uma conta de um serviço que cria imagens (veja [Provedores de geração de imagens e configuração](../media/image-providers.md)).

1. Abra um chat de Conversation e depois abra **Chat Settings**.
2. Encontre a seção **Agents** e abra **Illustrator Settings**.
3. Ative **Generated Selfies**. As configurações de selfie aparecem abaixo dela.
4. Em **Selfie model**, escolha uma conta de imagens, ou deixe o campo vazio para usar o seu modelo de imagem padrão (**Connections → Jobs**).

Ativar **Generated Selfies** também ativa a chave geral **Commands** do chat.

Os personagens só enviam selfies quando existe um modelo de imagem: **Selfie model** ou o seu modelo de imagem padrão. Sem nenhum dos dois, as configurações mostram "Choose a Selfie Provider to let characters generate selfie images."

Se não funcionou: **Illustrator Settings** só aparece quando o Illustrator está instalado. Uma selfie também precisa do comando **Selfies** ativado (veja [Escolha quais Commands um personagem pode usar](getting-started.md#choose-which-commands-a-character-can-use)).

## Configurações de selfie

Todas elas ficam em **Illustrator Settings** e valem só para o chat atual.

- **Selfie model**: a conta de imagens que desenha a imagem. O padrão é **Default Images model**: o seu modelo de imagem padrão, em **Connections → Jobs**. O campo mostra o modelo que será usado. Sem modelo de imagem padrão, ele mostra **None (no default Images model)**.
- **Prompt Model**: o modelo de texto que escreve a descrição da imagem. O padrão é **Agent default** (padrão do agente): o modelo próprio do Illustrator; senão, o seu modelo de Agents; senão, o modelo do chat. O campo mostra o modelo que será usado.
- **Image Style**: um conjunto salvo de palavras de estilo artístico, como "anime". O padrão é o estilo padrão de Style Profiles nas configurações avançadas. Veja [Perfis de estilo de imagem](../media/style-profiles.md).
- **Images Per Generation**: quantas variantes fazer para cada ilustração ou selfie.
- **Resolution**: o tamanho da imagem. Aparece quando as selfies têm um modelo de imagem. O padrão é 896x1152.
- **Send Avatar References**: envia o avatar ou o sprite do personagem como imagem de referência. Desativada por padrão. Funciona só se o serviço de imagens aceita imagens de referência.
- **Attach Card Appearance**: adiciona ao prompt o texto de **Appearance** do cartão de cada personagem citado. Desativada por padrão.

Opções de **Resolution**: 512x512, 512x768, 768x768, 768x1024, 896x1152 e 1024x1024. 896x1152 é um retrato alto que serve para a maioria das selfies.

**Send Avatar References** e **Attach Card Appearance** oferecem cada uma **Off**, **Images only**, **Videos only** e **Images and videos**.

Se o card ou a persona tem **Tags de imagem** em uso (a aba **Tags de imagem** de **Appearance** no editor, com **Usar nos prompts de imagem** marcado), Marinara envia essas tags no lugar da prosa de **Appearance**. Uma alternativa de Appearance ativa no chat usa as próprias tags ou prosa. Use quando **Appearance** é escrito para a história, não para imagens. Com **Attach Card Appearance** ativado e um só personagem na selfie, as **Negative tags** desse personagem entram no prompt negativo. Uma selfie em grupo as deixa de fora.

Uma selfie que um personagem envia em uma resposta também leva as imagens em **Reference images** (imagens de referência) das entradas de lorebook ativas naquela resposta, quando o serviço de imagens aceita imagens de referência. Nenhuma configuração precisa ser ativada para isso. Stability AI, Arli AI, SD Web UI e Draw Things não recebem nenhuma, porque usariam a imagem da entrada como imagem inicial da selfie. Uma selfie que você pede manualmente não envia nenhuma.

<a id="ask-for-a-selfie-by-hand"></a>

## Peça uma selfie à mão

Digite `/selfie` na caixa de mensagem ou clique em **Selfie** na seção **Gallery** do chat. Cada selfie usa **Selfie model** e custa uma requisição de imagem.

1. Digite `/selfie`, seguido de quem aparece e do que a imagem deve mostrar.
   - `/selfie at the beach`: o primeiro personagem do chat na praia.
   - `/selfie Emma at the beach`: a personagem Emma. Basta o primeiro nome se só um personagem o tiver. Caso contrário, digite o nome completo.
   - `/selfie me in the rain`: a sua persona. `myself` e o nome dela também funcionam.
   - `/selfie Emma with="James, me" at the beach`: uma selfie em grupo. Emma tira a selfie. James e você aparecem nela. Coloque `with=` depois do nome de quem tira a selfie. Você pode incluir até 6 pessoas, usando o nome completo, o primeiro nome quando for único ou `me`.
2. Clique em **Send** ou pressione <kbd>Enter</kbd> se **Send on Enter** estiver ativado para o seu modo de chat. Se o menu de comandos ainda estiver aberto, pressione <kbd>Enter</kbd> de novo para enviar.
3. Se **Review image and video prompts** estiver ativado (**Settings → Images & Video → Overall Generations**), revise ou edite o prompt e clique em **Generate**. Se você cancelar, nenhuma requisição de imagem é enviada.

A selfie chega como uma nova mensagem de quem aparece nela e é salva na Gallery. Sua própria selfie é publicada como sua mensagem e não pede uma resposta. Envie uma mensagem quando quiser que os personagens respondam. As respostas posteriores recebem uma nota curta sobre a imagem, como nas selfies que um personagem envia.

O modelo que escreve o prompt da imagem também acrescenta uma frase simples sobre o que a imagem mostra. Clique nela para ler a frase acima do prompt. As respostas posteriores recebem essa frase. Se **Image captioning** estiver ativado, elas recebem a descrição do modelo de legendas. Se o modelo não escrever a frase, elas recebem o começo do prompt.

O modelo que escreve a descrição da imagem lê tantas mensagens recentes quanto o Illustrator lê para gerar uma imagem (**Agent Budget**). O texto que você digita depois do nome vai por último e orienta a imagem. Para incluir todos os personagens, peça uma selfie em grupo, por exemplo `/selfie me group selfie with everyone`. Você também aparece na sua própria selfie.

A opção **Selfie** no menu do botão de mais abre um formulário para o mesmo comando. Em **Who's in the picture** (quem aparece na imagem), escolha quantos personagens quiser e **Me**. O primeiro que você escolher envia a selfie, e os outros aparecem nela. O formulário mostra o comando que executa como `/selfie "Emma" with="James, me"`. Um personagem com vírgula ou aspas no nome pode enviar a selfie se você o escolher primeiro, mas não pode ser um dos outros, porque a lista `with="..."` não pode incluir esse nome; o formulário avisa isso. Repetir em `with=` o nome de quem envia não tem efeito.

Quem tira a selfie em grupo também a publica. O modelo que prepara a imagem recebe os nomes das outras pessoas e desenha cada uma com sua própria aparência e imagem de referência, conforme **Send Avatar References** e **Attach Card Appearance**. As **Negative tags** dessas pessoas ficam de fora. As respostas posteriores recebem uma nota como `[Emma sent a selfie with James and Fel: …]`.

Uma parte de uma palavra nunca conta como nome. Em `/selfie a cozy morning`, o texto inteiro descreve a imagem. Para o comando reconhecer o nome, coloque-o entre aspas: `/selfie "Emma Frost" waving`.

Para usar a Gallery:

1. Abra **Chat Settings** e expanda a seção **Gallery**.
2. Clique em **Selfie**. Com mais de um personagem, escolha quem a tira na lista ao lado do botão.
3. Espere enquanto o botão mostra **Generating...**.

Você vê "Selfie generated." e a imagem aparece no chat.

Se a imagem for gerada mas não puder ser publicada, ela fica na Gallery e aparece a mensagem "The selfie was saved to the Gallery." Escolha uma persona para o chat antes de usar `/selfie me`.

## Como os personagens enviam selfies

Um personagem decide por conta própria quando enviar uma selfie. Você não digita nada. O Marinara gera a imagem e a publica, e as respostas seguintes recebem uma nota curta que a descreve.

Se o chat tiver [agentes personalizados](../agents/custom-agents.md) que rodam antes da resposta e acrescentam texto a ela (**Pre-Generation** com **Context Injection**), o modelo que escreve a descrição da imagem lê o que eles escreveram para aquela resposta. Assim, um agente que acompanha onde o personagem está e o que ele veste ou segura também influencia a imagem. Se houver divergência, vale a descrição da própria selfie. Uma selfie que você pede à mão não lê essas anotações.

Em um chat em grupo com **Character Exchanges** (trocas entre personagens) ativado em **Chat Settings → Autonomous Messaging**, um personagem também pode tirar uma selfie com outros personagens do chat. A tag indica os nomes e todos aparecem na imagem. Se **Character Exchanges** estiver desativado ou um nome não corresponder a um personagem do chat, só quem enviou a selfie aparece. Com **Character Exchanges** desativado, o mesmo vale quando o próprio personagem pede "uma selfie em grupo com todo mundo" na resposta dele. Quando você pede à mão, essa expressão continua incluindo todo o chat.

Se não funcionou: quando você vê o texto literal `[selfie...]` em uma mensagem, confira se o chat está em Conversation Mode, se **Commands** e **Selfies** estão ativados e se **Generated Selfies** está ativada e **Selfie model** ou o seu modelo de imagem padrão está definido. Se a geração começa mas falha, leia o erro sobre a conta de imagens.

## Faça uma selfie de novo

1. Clique em uma selfie no chat para abri-la.
2. Clique em **Regenerate image** (a seta circular ao lado do botão de alfinete).
3. Edite os prompts, se quiser, incluindo os **Character prompts**. Escolha um **Image model**, ou mantenha o **Chat's image provider**.
4. Clique em **Generate image**.

A imagem nova substitui a antiga na mensagem. A antiga continua na Gallery. Cada tentativa é uma requisição de imagem.

<a id="video-messages"></a>

## Mensagens em vídeo

Um personagem pode enviar um vídeo curto. Instale o Illustrator primeiro. As selfies podem ficar desativadas.

Para pedir um você mesmo, digite `/video`, ou `/video Aster` para escolher um personagem. Ou clique em **Video** na **Gallery** do chat, que usa o personagem escolhido ali. O clipe chega como uma mensagem nova e toca no chat. Ele mostra o último momento da conversa: o modelo que o escreve lê tantas mensagens recentes quanto o Illustrator lê para uma imagem (o seu **Agent Budget**). Você também pode animar uma imagem da Gallery. O clipe continua essa imagem e se junta à resposta mais recente.

Se um clipe não puder ser adicionado ao chat, ele ainda fica salvo na aba **Videos** da Gallery. A galeria própria de um personagem lista um vídeo só quando o clipe mostra esse personagem (veja [Galerias de personagens e personas](../characters/galleries.md)).

### Configurações de vídeo

Abra **Chat Settings → Agents → Illustrator Settings**, **Video messages**.

- **Generated Videos**: deixa os personagens enviarem mensagens em vídeo por conta própria. Desativada por padrão nos chats novos, porque cada clipe é uma requisição de vídeo. Ela também aparece como **Videos** na lista de **Commands**.
- **Video Run Interval**: aparece quando **Generated Videos** está ativada. Quantas mensagens precisam passar entre os clipes. Defina **0** para interromper os clipes automáticos.
- **Video model**: a conta de vídeo. **Default video provider** usa o seu padrão.
- **First frame**: a imagem de que o clipe parte (veja abaixo).

`/video` e o botão **Video** da Gallery funcionam de qualquer forma e ignoram o intervalo. Dar swipe em uma resposta que enviou um clipe deixa o novo swipe enviar o próprio. Em um chat em grupo, cada personagem pode enviar um clipe por resposta, até **Max videos per reply** (3 por padrão) em **Settings → Images & Video → Video Generation**.

Opções de **First frame**:

- **New selfie, or the avatar if no selfie provider** (padrão): uma selfie nova quando as selfies estão ativadas e têm um modelo de imagem, e caso contrário o avatar.
- **New selfie, then animate it**: sempre uma selfie nova, também salva na Gallery. Precisa das selfies ativadas e de um modelo de imagem.
- **Avatar or sprite**: o avatar, ou um sprite de corpo inteiro se não houver avatar.
- **Prompt only (no picture)**: nenhuma imagem. Alguns fluxos do ComfyUI falham sem uma. Se **Send Avatar References** inclui vídeos, isto lê **Prompt only (avatar from Send Avatar References)** e parte do avatar.

Com **Review image and video prompts** ativada, você revisa o prompt da selfie junto com o prompt do clipe.

As imagens em outros formatos, como WebP, são convertidas para o serviço de vídeo. Uma mensagem em vídeo é uma requisição de vídeo, mais uma requisição de imagem quando ela começa de uma selfie nova. O seu **Prompt Model** escreve o prompt do vídeo, e as instruções dele ficam em **Settings → Images & Video → Prompt Overrides**, em **Video prompt templates** (modelos de prompt de vídeo; veja [Substituições de prompt para imagem e vídeo](../media/prompt-overrides.md)).

## Quando um personagem menciona uma foto, mas não a envia

Às vezes os modelos escrevem "aqui está uma foto" e deixam a tag de fora. O Marinara reconhece os anúncios mais comuns em inglês e alemão e faz a selfie mesmo assim. Fotos prometidas, condicionadas ou recusadas não enviam nada.

Para outras formas de dizer e outros idiomas, ative **Decision model check** (verificação pelo modelo de decisão) em **Illustrator Settings** do chat. O [Decision model](../connections/decision-models.md) (modelo de decisão) passa a ler cada resposta que menciona uma foto, mas não tem tag, e decide se uma selfie é enviada. A opção vem desativada e precisa de um Decision model.

## Referência: a tag de selfie

Os personagens pedem uma selfie com uma tag na resposta deles. Você nunca a digita. Ela se parece com `[selfie]`, opcionalmente com contexto:

```text
[selfie: context="standing beside the river at sunset"]
```

`[selfie: "standing beside the river"]` e `[selfie: standing beside the river]` também funcionam, em qualquer combinação de maiúsculas e minúsculas. O Marinara remove a tag e publica a imagem.

Com **Character Exchanges** ativado, a tag pode indicar quem mais aparece na selfie. Coloque `context` antes ou depois da lista.

```text
[selfie: with="Starfire, Raven" context="the three of us on the rooftop"]
```

## Guias relacionados

- [Conversation Mode: primeiros passos](getting-started.md)
- [Provedores de geração de imagens e configuração](../media/image-providers.md)
- [Perfis de estilo de imagem](../media/style-profiles.md)
