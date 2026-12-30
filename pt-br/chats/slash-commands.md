# Referência de comandos de barra

Um comando de barra é um atalho que você digita na caixa de mensagem, começando com `/`, para fazer algo rápido. Alguns mudam a tela na hora. Outros pedem que o modelo escreva alguma coisa.

## Como funcionam os comandos de barra

1. Digite o comando na caixa de mensagem, na parte de baixo do chat.
2. Clique em **Send** (enviar) ou pressione <kbd>Enter</kbd> se **Send on Enter** (enviar com Enter) estiver ativado para o seu modo de chat. Veja [Enviar mensagens e streaming](sending-and-streaming.md#send-on-enter).

Se um comando não puder ser executado, por exemplo porque um nome foi digitado errado, Marinara explica o motivo e devolve à caixa o que você digitou, com os arquivos anexados. Corrija e envie de novo.

Assim que você digita `/`, um menu com os comandos correspondentes aparece acima da caixa. Cada linha mostra o formato do comando e uma descrição curta. Clique em uma linha para preenchê-la na caixa, acrescente o texto extra e envie. A linha continua visível quando você digita um espaço depois do nome do comando, para que ainda possa ler o formato. Nesse momento, o primeiro <kbd>Enter</kbd> só fecha o menu. A dica da caixa também menciona os comandos: **Write your response, / for commands** em Roleplay e "Message @Alice, / for commands" em Conversation. O menu do botão de mais, ao lado da caixa, oferece os comandos mais usados em linhas. A maioria abre um formulário que preenche o comando para você. Veja [O menu do botão de mais](sending-and-streaming.md#the-plus-menu). O menu inclui `/hide`, `/unhide`, `/goto`, `/scene` e `/prompt` nos dois modos. Em Roleplay, também inclui `/as`, `/dm`, `/html` e os comandos `/impersonate`.

Nas tabelas, o formato de cada comando fica na linha dele. Substitua os rótulos entre colchetes, como `[name]` ou `[range]`, pelos seus próprios valores e não digite os colchetes. As entradas marcadas com `(optional)` podem ser omitidas. O `|` separa alternativas. Muitos comandos têm apelidos mais curtos, como `/cont` para `/continue`. Para ver todos os comandos no aplicativo, digite:

```text
/help
```

Alguns comandos rodam no navegador e não custam nada. Outros pedem que o modelo escreva texto, o que usa a sua conta e pode consumir tokens (as unidades que os serviços contam e cobram).

Os comandos de barra funcionam nas caixas de mensagem de Conversation e de Roleplay. Em Game, só funciona `/illustrate` (ou `/ill`) sozinho, sem intervalo nem prompt, e só quando as ilustrações de Game estão configuradas com uma conta de imagem. Qualquer outra coisa que comece com barra é enviada como texto comum. Em Roleplay e em Conversation, os comandos `/photo`, `/illustrate`, `/selfie` e `/video` precisam do agente Illustrator e só aparecem quando ele está instalado.

Vários comandos usam números de mensagem. Marinara conta a partir da primeira mensagem do chat, que é a número 1. `/goto`, `/hide` e `/unhide` usam esses números. **Show message numbers** (mostrar os números das mensagens) os exibe. Veja [Ações de mensagem](messages.md#message-display-toggles).

## Comandos de chat e de mensagem

Estes funcionam em Conversation e em Roleplay.

| Comando | O que faz |
|---|---|
| `/help` | Lista todos os comandos de barra. |
| `/send` | Publica uma mensagem como a sua persona sem pedir uma resposta. As macros são preenchidas, como no **Send**. Formato: `/send [message]`. |
| `/continue` | Acrescenta mais texto à última resposta da IA, sem uma mensagem nova. Também `/cont`. **Settings → General → Responses → Add a new line before /continue text** (Configurações → Geral → Respostas → Adicionar uma nova linha antes do texto de /continue) define se o texto começa depois de uma linha em branco ou no ponto em que parou. |
| `/goto` | Rola o chat até um número de mensagem. Também `/jump`, `/scroll`. Formato: `/goto [number]`. |
| `/hide` | Esconde mensagens do modelo nos próximos turnos. Formato: `/hide [range] [name (optional)]`. |
| `/unhide` | Volta a enviar ao modelo as mensagens escondidas. Formato: `/unhide [range] [name (optional)]`. |
| `/sys` | Acrescenta uma mensagem de sistema. Ela aparece no chat e orienta o modelo, mas nenhum personagem a diz. Também `/system`. Formato: `/sys [message]`. |
| `/prompt` | Abre a prévia do prompt deste chat sem enviar mensagem. Digitar `{{prompt}}` faz a mesma coisa. Veja [Peek prompt](peek-prompt.md). |
| `/macros` | Lista as macros de prompt, como `{{user}}` e `{{char}}`. Também `/macro`. |
| `/photo` | Abre **Generate a picture** (gerar imagem) para criar uma imagem e anexá-la à próxima mensagem. O que você digitar depois do comando vira a descrição da imagem. Precisa do agente Illustrator. Veja [Gere uma imagem](sending-and-streaming.md#generate-a-picture). Formato: `/photo [what it shows (optional)]`. |
| `/remind` | Marca um tempo e depois publica um lembrete no chat. Também `/reminder`, `/timer`. Formato: `/remind [time] [message]`. |

Exemplos:

```text
/goto 27
/hide 3-8
/remind 30m check the oven
```

`/hide` e `/unhide` aceitam um número, um intervalo ou uma mistura dos dois: `/hide 5`, `/hide 3-8`, `/hide 2-5,9,12`. As mensagens escondidas continuam no chat, mas o modelo não as lê.

Em Roleplay, acrescente um nome de personagem depois do intervalo para esconder as mensagens só daquele personagem, ou para desfazer isso. O que os outros personagens podem ver não muda.

```text
/hide 3-8 Maukie
/hide 2-5,9 "Powers That Be"
/unhide 3-8 Maukie
```

Sem um nome, `/unhide` só devolve as mensagens escondidas de todo mundo. Com um nome, o comando pula essas mensagens.

Coloque entre aspas os nomes que têm espaços. As formas antigas com o nome primeiro, como `/hide Maukie 3-8`, continuam funcionando. Se um nome corresponder a vários personagens, use o nome completo. Coloque nomes numéricos entre aspas para diferenciá-los dos números de mensagem, como em `/hide 1 "123"`. Para ver de quem uma mensagem está escondida, abra o seletor de avatares de **Hide from AI** (ocultar da IA) dela em um chat de Roleplay em grupo.

`/remind` recebe um tempo com `h` (horas), `m` (minutos) ou `s` (segundos) e depois uma mensagem. O lembrete fica salvo apenas na sessão do navegador, então deixe a aba aberta até ele aparecer.

## Comandos de história e de roleplay

| Comando | O que faz |
|---|---|
| `/guided` | Conduz a próxima resposta. Também `/narrator`, `/narrate`, `/nar`. Formato: `/guided [direction]`. |
| `/as` | Publica uma mensagem como um personagem, ou pede que esse personagem responda. Os arquivos anexados na caixa de mensagem vão com a mensagem do personagem. Também `/respond`. Formato: `/as [name] [message (optional)]`. |
| `/dm` | Só em Roleplay. Envia uma mensagem a um personagem da história: na Conversation ligada ou, com `private`, em um chat privado com ele. Com `group`, a mensagem vai para todos na Conversation ligada, sem escolher um personagem. O personagem responde lá; o Roleplay não responde. Também `/text`. Veja [Enviar uma mensagem a um personagem pela história](connected-chats.md#text-a-character-from-the-story). Formatos: `/dm [name] [message]`, `/dm private [name] [message]`, `/dm group [message]` (sem nome). |
| `/emote` | Lista ou troca uma expressão de sprite. Também `/emotion`, `/sprite`. Formato: `/emote [expression]`. |
| `/roll` | Rola dados e publica o resultado. Também `/r`, `/dice`. Formato: `/roll [dice (optional)]`. |
| `/random` | Pede que o modelo acrescente um evento surpresa. Também `/rand`, `/event`. |
| `/scene` | Começa uma cena de Roleplay que se ramifica a partir do chat. Funciona em Conversation e Roleplay. Também `/rp`. Formato: `/scene [description (optional)]`. |
| `/illustrate` | Só em Roleplay. Gera uma imagem de galeria. Precisa do agente Illustrator. Também `/ill`. Formato: `/illustrate [range=N-M] [characters="Name, Name"] [template=name] [prompt]`. |
| `/html` | Só em Roleplay. Cria um artefato do mundo da história, como `a spellbook page`, no fim da resposta mais recente. Formato: `/html [what you want]`. |
| `/video` | Só em Roleplay. Cria um clipe curto da resposta mais recente, ou da sua descrição, abaixo dessa resposta. Segue a configuração **First frame** (primeiro quadro) do Illustrator. Precisa do Illustrator. Formato: `/video [description]`. |
| `/impersonate` | Escreve uma resposta como sua persona. Publica ou escreve um rascunho na caixa se **Result goes to** (destino do resultado) estiver em **Message draft** (rascunho de mensagem) nas configurações do chat. Também `/imp`. Formato: `/impersonate [direction (optional)]`. |
| `/impersonate_draft` | Escreve a resposta da persona na caixa para editar antes de enviar. Nada é publicado. Também `/impd`, `/imp_draft`. Formato: `/impersonate_draft [direction (optional)]`. |
| `/impersonate_post` | Escreve e publica a resposta da persona imediatamente, seja qual for o valor de **Result goes to**. Também `/impp`, `/imp_post`. Formato: `/impersonate_post [direction (optional)]`. |
| `/impersonate_prompt` | Define a instrução que `/impersonate` usa neste chat. Também `/imp_prompt`. Formato: `/impersonate_prompt [prompt or reset]`. |

A maioria funciona melhor em Roleplay. Os comandos `/impersonate` não estão disponíveis em Conversation.

### Conduza uma resposta

```text
/guided make him confess he is lying
/guided respond as "Powers That Be" describe the approaching storm
```

`reply as` e `respond for` também funcionam no lugar de `respond as`. Veja [Geração guiada e Impersonate](guided-and-impersonate.md).

### Publique como um personagem

Omita a mensagem para o modelo escrever a próxima resposta daquele personagem. Os arquivos anexados na caixa de mensagem são publicados com a mensagem do personagem, como se esse personagem os tivesse enviado. Com arquivos e sem mensagem, os arquivos são publicados sozinhos. Se você escolheu uma mensagem para responder, a mensagem do personagem responde a ela.

```text
/as Dottore "The experiment begins."
/as Dottore
```

### Role dados

`/roll 2d6` rola dois dados de seis lados. Acrescente um modificador, como em `/roll 1d20+5`. Sem nada depois, `/roll` rola `1d20`. Para manter só alguns dados, acrescente `kh` (manter os maiores) ou `kl` (manter os menores) e um número: `/roll 4d6kh3` soma os três maiores, e `/roll 2d20kl1` mantém o menor de dois. Já `dl` e `dh` descartam os menores ou os maiores, como em `/roll 4d6dl1`. Os dados que não contam para o total continuam aparecendo, esmaecidos.

### Troque um sprite

Um sprite é uma imagem do personagem que mostra uma expressão. Digite `/emote` sozinho para ver as expressões disponíveis, ou escreva o nome de uma:

```text
/emote joy
/emote "Powers That Be" joy
```

Com um nome e sem expressão, ele lista as expressões daquele personagem. O comando precisa de um chat de Roleplay com sprites enviados. Veja [Sprites de personagem](../characters/sprites.md).

<a id="illustrate-and-make-artifacts"></a>

### Ilustre e crie artefatos

`/illustrate range=12` ilustra a mensagem 12. `/illustrate range=12-18` envia as mensagens de 12 a 18 ao Illustrator. Use os mesmos números de mensagem de `/goto`, em ordem crescente, com no máximo 200 mensagens. As mensagens escondidas ficam de fora. A imagem é anexada à última mensagem visível do intervalo. As mensagens anteriores continuam disponíveis com o Advanced memory ativado. Sem `range=`, o comando age sobre a cena atual. Sem `template=`, um prompt que você digita é usado como foi escrito.

`template=` desenha uma imagem em outro estilo do seletor **Prompt mode** (modo de prompt) do Illustrator. O chat mantém o próprio **Prompt mode**. Digite o nome do estilo como aparece no seletor, com qualquer combinação de maiúsculas e minúsculas. Espaços, `-` e `_` contam como iguais, e um nome com espaços vai entre aspas. `template=default` é **Illustration**.

```text
/illustrate template=comic-page
/illustrate range=17 template="Comic Page" Aster holds the gate open and looks back
```

Com `template=`, o texto que você digita diz ao modelo que escreve o prompt o que mostrar, com até 2.000 caracteres, e o estilo continua vindo do modo. **Attach card appearance** (anexar aparência do card) e **Send avatar references** (enviar avatares como referência) funcionam como no botão **Illustrate** da Gallery. Coloque `range=` e `template=` antes do texto, em qualquer ordem. Um nome que não corresponde a nenhum estilo lista os estilos que você pode usar. Se dois estilos tiverem o mesmo nome, digite o ID que a mensagem mostra entre parênteses.

Em `characters=`, indique quem aparece na imagem, separando os nomes por vírgulas. Use o nome de cada personagem como aparece no chat ou só o primeiro nome. Para a sua persona, use `me`. Se um personagem tiver o mesmo nome que ela, o comando recusa `me`. Digite o nome do personagem ou deixe essa entrada de fora. O modelo que escreve o prompt só recebe a aparência e as imagens de referência dessas pessoas e, com NovelAI, as descrições de cada personagem. Sem `characters=`, a cena decide quem aparece. Se você digitar texto com `characters=`, até 2.000 caracteres são enviados como orientação ao modelo que escreve o prompt, em vez de serem usados como foram escritos. Você pode indicar até 12 nomes.

```text
/illustrate characters="Raven, Beast Boy"
/illustrate range=12-18 characters="Raven, me" The two of them on the rooftop
```

`/html a terminal readout` não precisa de agente e funciona com **HTML artifacts** (artefatos HTML) ativado ou não. O narrador pode pedir o mesmo com `[html: prompt="..."]` quando **HTML artifacts** está ativado em **Chat settings → Agents → Commands** (Configurações do chat → Agentes → Comandos). Veja [Artefatos sob demanda](../roleplay/commands.md#artifacts-on-demand).

### Escreva a sua resposta

`/impersonate ask about the weather` escreve uma resposta com a voz da sua persona. Veja [Escrever a sua resposta com Impersonate](guided-and-impersonate.md#write-your-reply-with-impersonate).

## Comandos do modo Conversation

Estes só funcionam em um chat de Conversation.

| Comando | O que faz |
|---|---|
| `/games` | Abre o seletor de jogos instalados. `/game` e `/play` fazem o mesmo. |
| `/selfie` | Envia uma selfie com o agente Illustrator. Informe qual personagem vai tirá-la ou use `me` para a sua própria selfie. Depois, diga o que deve aparecer. Veja [Peça uma selfie à mão](../conversation/selfies.md#ask-for-a-selfie-by-hand). Acrescente `with="Name, Name"` para uma selfie em grupo. Formato: `/selfie [name or me] [with="Name, Name"] [what it should show]`. |
| `/video` | Faz um personagem enviar uma mensagem de vídeo curta, usando as configurações de **Video messages** (mensagens de vídeo) do chat. Veja [Mensagens de vídeo](../conversation/selfies.md#video-messages). Formato: `/video [name (optional)]`. |
| `/lastcard` | Começa uma partida de Last Card com os personagens do chat. |
| `/chess` | Começa uma partida de xadrez de um contra um com um personagem. |
| `/poker` | Começa uma partida de Texas Hold'em com os personagens. |
| `/8ball` | Começa uma partida de sinuca bola 8 de um contra um com um personagem. `/pool` faz o mesmo. |
| `/status` | Define ou limpa o status de presença de um personagem. Formato: `/status [online, idle, dnd, offline or clear] [name]`. |

Os comandos de jogo abrem a tela de configuração daquele jogo, e cada um só aparece quando o agente do jogo está instalado. Você pode jogar uma partida por vez em um chat. Veja [Jogos de mesa](../conversation/table-games.md).

`/status` sobrepõe a presença de um personagem. O status pode ser `online`, `idle`, `dnd` (não perturbe) ou `offline`. `clear` remove a sobreposição. Em um chat com vários personagens, acrescente o nome no fim.

```text
/status idle
/status online Alice
```

## Guias relacionados

- [Geração guiada e Impersonate](guided-and-impersonate.md): `/guided`, `/impersonate` e respostas rápidas.
- [Enviar mensagens e streaming](sending-and-streaming.md#the-plus-menu): o menu do botão de mais, que executa os comandos comuns para você.
- [Ações de mensagem: editar, excluir, swipe e regenerar](messages.md): `/continue`, `/hide` e `/goto` em contexto.
- [Macros de prompt](../prompts/macros.md): as macros com chaves duplas que você pode usar em mensagens.
