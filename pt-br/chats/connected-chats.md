# Conectar uma Conversation a um Roleplay ou Game

Ligue um chat de Conversation a um chat de Roleplay ou Game para que os dois compartilhem contexto. Com um Roleplay, você escolhe o que a Conversation é: um lugar para falar da história fora do personagem (OOC, out-of-character), ou as suas mensagens de texto com os personagens dentro da história.

A seção **Connected chats** de **Chat settings** reúne dois recursos diferentes. Uma ligação de **Connected chats** é de um para um e você a configura à mão. **Cross-chat awareness** não precisa de ligação: ela permite que um personagem se lembre dos outros chats de Conversation dele. Veja [Cross-chat awareness](#cross-chat-awareness).

## Como uma ligação funciona

Uma ligação junta uma Conversation a um chat de Roleplay ou Game. Cada chat só pode ter uma ligação por vez.

- A Conversation lê automaticamente as mensagens recentes do chat de história ligado, a cada turno, junto com a cena atual dele vinda do tracker World State (local, hora, data, clima). No Roleplay, a opção [Detalhes da história](#story-details) também inclui dados dos personagens. Desative-a para omitir tanto a cena quanto os dados dos personagens.
- Os personagens passam informações no outro sentido com comandos. Veja [Passar informações pela ligação](#passing-information-across-the-link). Quando a ligação faz parte da história de um Roleplay, suas novas mensagens de texto também entram nessa história. Caso contrário, o chat da história não lê a Conversation de volta.

## Ligar uma Conversation a um chat de Roleplay ou Game

Antes de começar: deixe os dois chats prontos. Veja [Como gerenciar a lista de chats](managing-chats.md).

1. Abra o chat de Conversation e abra **Chat settings**. Veja [Visão geral do painel Chat settings](chat-settings.md).
2. Abra a seção **Connected chats**.
3. Clique em **Link to roleplay or game** (ligar a um Roleplay ou Game).
4. Procure o chat no seletor e clique nele.

A seção passa a mostrar o nome e o modo do chat ligado, com um pequeno botão para desligar. Clique no nome para abrir esse chat. Para um Roleplay, ela também pergunta [o que a Conversation é](#out-of-character-or-part-of-the-story).

Se não funcionou: só aparecem no seletor os chats que ainda não estão ligados. Desfaça primeiro a ligação do outro chat.

Para começar pelo chat de Roleplay ou de Game, abra **Chat settings → Connected chats** desse chat, clique em **Link to conversation** (ligar a uma Conversation) e escolha a Conversation.

### Desfazer uma ligação

Abra **Chat settings → Connected chats** e clique no botão de desfazer a ligação (o rótulo dele é **Disconnect**). Isso também limpa as influências pendentes e as notas salvas vinculadas a essa ligação. Excluir um chat também o desconecta.

<a id="out-of-character-or-part-of-the-story"></a>

## Fora do personagem ou parte da história

Abaixo do chat ligado, **Connected chats** mostra a opção **The Conversation is** (a Conversation é). A escolha é a mesma nas configurações dos dois chats, então você pode mudá-la em qualquer um deles:

- **Out of character** (fora do personagem): você fala sobre o roleplay pelo lado de fora. A história e a Conversation ficam separadas: o que você escreve ali não faz parte da história, e as mensagens entre você e um personagem vão para chats privados. Uma ligação nova começa assim.
- **Part of the story** (parte da história): você e os personagens trocam mensagens de texto na Conversation, dentro do roleplay. Veja [Quando a ligação faz parte da história](#when-the-link-is-part-of-the-story).

Você pode mudar a qualquer momento. O que foi dito enquanto a Conversation estava fora do personagem continua fora da história depois da troca.

Algumas ligações começam de outro jeito ou não permitem escolher:

- Um chat privado ligado ao Roleplay que o abriu continua sendo parte da história, porque já fazia parte dela.
- Uma ligação com um Game não permite escolher, e uma cena em andamento também não.

<a id="count-the-roleplay-as-time-together"></a> <a id="time-together"></a>

## Tempo juntos

**Time together** (tempo juntos) é um botão liga/desliga na seção **Connected chats** de uma Conversation ligada a um Roleplay ou Game. Um chat privado que um Roleplay abriu também mostra a opção e passa a contar esse Roleplay. Ela vem desativada por padrão.

Quando ele está ativado, o seu tempo com os personagens do chat ligado conta como tempo com eles na Conversation:

- As mensagens autônomas esperam enquanto você joga o chat ligado. Um turno novo lá encerra uma série de mensagens de acompanhamento em andamento, como faria uma resposta na Conversation. Os tempos, as esperas e o limite diário não mudam.
- As mensagens autônomas não dizem aos personagens que você ficou em silêncio ou ausente.
- **Last contact** no card de presença conta as mensagens dos personagens no chat ligado.

Ele funciona do mesmo jeito, quer a Conversation esteja fora do personagem, quer faça parte da história.

<a id="when-the-link-is-part-of-the-story"></a>

## Quando a ligação faz parte da história

Nesse caso, a Conversation é uma troca de mensagens de texto entre você e os personagens da história, e não uma conversa de fora sobre a história:

- O Roleplay recebe o que a Conversation passa adiante como mensagens de texto que os personagens conhecem, e não como notas fora do personagem.
- O Roleplay não oferece aos personagens a tag `<ooc>`.
- Uma mensagem direta do Roleplay, a do narrador ou a sua com `/dm`, prende os dois chats um ao outro por um tempo. Dura até 8 rodadas, e uma rodada é a sua mensagem e as respostas a ela. Quando o chat passa algo adiante com `[influence]`, ou você volta a escrever no Roleplay, acaba depois de mais 2 rodadas. Cada `[influence]` seguinte dá 2 rodadas de novo, mas nunca mais que as 8 no total. A próxima mensagem direta começa tudo de novo.
- Nesse tempo, os personagens da Conversation seguem o tempo da história: a hora e a data do tracker World State do Roleplay, ou o que as mensagens recentes dele mostram. O relógio real e as agendas dos personagens para hoje ficam fora do prompt. Um personagem que, pela agenda, está ocupado ou offline responde à sua mensagem sem espera. Um status que você mesmo define continua valendo. Depois, o relógio e as agendas voltam. Os horários das mensagens no chat, a presença e as mensagens autônomas sempre ficam no tempo real.
- Um relógio ao lado do nome do personagem, no topo da Conversation, mostra que a sua próxima mensagem segue o tempo da história. Selecione o nome para ver que horas são lá e por quantas rodadas ainda.
- As mensagens de texto que vocês trocam nesse tempo entram no histórico do Roleplay no seu próximo turno lá, como um card **Texts with**. O que vocês conversam depois fica na Conversation. Veja [As mensagens de texto entram na história](#texts-join-the-story).
- Os personagens da Conversation são avisados de que as mensagens de texto deles fazem parte da história, e são incentivados a passar adiante com `[influence]` o que importa nela.

Um chat privado que um Roleplay abriu (veja [Enviar uma mensagem a um personagem pela história](#text-a-character-from-the-story)) sempre conta como parte da história.

<a id="what-the-other-chat-knows"></a>

## O que o outro chat sabe

Uma Conversation ligada, ou um chat privado aberto a partir de um Roleplay, lê as últimas 20 mensagens do Roleplay antes de cada resposta. Marinara as apresenta como eventos: o texto do narrador, com as mensagens de texto que o narrador enviou embutidas nele, e linhas como "Ylli texted Raven privately" para os cards. A narração da história chega a todos esses chats. Uma mensagem de texto, uma resposta ou algo passado adiante só chega a um chat em que um dos personagens dele a enviou ou recebeu, então uma mensagem privada para Raven nunca aparece em um chat em grupo do qual Raven não faz parte. **Peek prompt** mostra o mesmo texto que a resposta recebe.

<a id="story-details"></a>

### Detalhes da história

A opção **Story details** (detalhes da história) fica na seção **Connected chats** dos dois chats ligados e também no chat privado aberto a partir de um Roleplay. Ela vem ativada por padrão. Enquanto estiver ativada, a Conversation recebe os seguintes dados do Roleplay.

- **Cena.** O local, a hora, a data e o clima registrados pelo tracker World State.
- **Personagens.** A última atualização do [Character Tracker](../agents/built-in-agents.md#character-tracker) indica o humor e a roupa de cada personagem, se ele está na cena e onde está. Para quem está fora da cena, informa onde e quando apareceu pela última vez na história.
- **Pensamentos e objetivos.** Em um chat com um só personagem ou em um grupo em que cada um responde por conta própria (**Individual**), cada personagem recebe apenas os próprios pensamentos e objetivos. Em um grupo no modo **Grouped** (agrupado), uma única resposta é escrita para todos, então o prompt inclui os pensamentos e objetivos de cada um com o nome do personagem. Quando você gera de novo uma mensagem sua, o prompt não inclui os pensamentos nem os objetivos de ninguém.

Em uma Conversation fora do personagem, esses dados vêm marcados como parte da história. Cada personagem sabe o que a pessoa que ele interpreta na história veste, sente e pensa.

Se você desativar a opção, a Conversation deixa de receber esses dados, mesmo que depois você a ligue a outro Roleplay. Ela continua sabendo o que aconteceu no Roleplay e, ao responder a uma mensagem direta, ainda segue o tempo da história.

O objetivo vem de um campo personalizado chamado **Goal** ou **Goals** no cartão do personagem no tracker. O local e a hora dependem do tracker World State.

Nenhum tracker roda na Conversation e não há requisição extra. Os campos que você ocultou no cartão ou desativou nas configurações do Character Tracker ficam de fora. Se o Character Tracker estiver desativado no Roleplay, a Conversation recebe apenas a cena. A opção não aparece em uma ligação com um Game.

### Cross-chat awareness

Mesmo sem ligação, uma Conversation pode saber dos outros chats dos personagens. **Cross-chat awareness** (consciência entre chats) é um botão liga/desliga na seção **Connected chats** de uma Conversation. A descrição diz "Characters know what happens in their other chats". Quando um personagem está em mais de um chat de Conversation, ele pode lembrar e mencionar o que aconteceu nos outros. Marinara encontra esses chats pelo personagem compartilhado, não pelo usuário compartilhado. A opção vem ativada por padrão.

No prompt, cada linha de outro chat nomeia quem falou. Uma resposta em um chat em grupo no modo **Grouped** é dividida em uma linha por personagem, um cartão **From** de um Roleplay aparece como o que a história disse, e o que uma resposta repassou com `[influence]` aparece como informação repassada. As mensagens ocultas para um personagem continuam ocultas para ele nos outros chats também.

<a id="passing-information-across-the-link"></a>

## Passar informação pela ligação

Os personagens escrevem esses comandos dentro das mensagens, e Marinara os remove do texto que você vê. Você não precisa fazer nada. As tags `<influence>` e `<note>` também funcionam.

| Comando | O que faz |
| --- | --- |
| `[influence]` | Um direcionamento único da Conversation para o chat de história ligado, ou de um chat privado para o Roleplay que o abriu. A próxima resposta da história o usa. Um Roleplay o guarda no histórico dessa resposta, então os turnos seguintes ainda o conhecem e, quando a ligação faz parte da história, também sabem se ele veio de mensagens de texto privadas ou de um chat em grupo. Se você regenerar essa resposta, ela o usa de novo, e se a resposta falhar, a próxima o recebe. Um Game o usa só uma vez, na próxima resposta. |
| `[note]` | Salva um fato duradouro da Conversation, ou de um chat privado, no chat de história. Ele fica no prompt do chat de história em todos os turnos, até você limpá-lo. |
| `<ooc>` | Deixa um personagem de Roleplay sair da história e responder à Conversation ligada. Marinara publica o texto lá. |

### Conversation notes

Os fatos salvos com `[note]` aparecem em uma seção **Conversation notes** (notas da conversa), no painel **Chat settings** do chat de história. Cada nota tem um botão para excluir. **Clear all notes** (limpar todas as notas) remove todas elas depois que você confirma, e não há como desfazer. Sem notas, a seção diz que as notas salvas com `[note]` vão aparecer ali.

<a id="texts-join-the-story"></a>

### As mensagens de texto entram na história

Quando a ligação faz parte da história, e em todo chat privado que um Roleplay abriu, as mensagens de texto que vêm depois de uma mensagem direta aconteceram nessa história, [enquanto os dois chats estiverem presos um ao outro](#when-the-link-is-part-of-the-story). O seu próximo turno no Roleplay adiciona primeiro as novas ao histórico dele:

- Cada chat recebe um card, acima da sua mensagem: **Texts with Raven**, **Private texts with Raven** para um chat privado, ou **Texts in** e o nome do chat para um grupo. As mensagens de texto que esperam em vários chats chegam todas de uma vez. O narrador lê as mensagens de texto palavra por palavra, e os resumos e as memórias as incluem como o resto da história. Isso não precisa de nenhuma requisição extra ao modelo.
- Um card contém as 20 mensagens mais recentes desde o último turno e diz quantas anteriores ele deixou de fora. Mensagens longas são encurtadas.
- As outras mensagens não são adicionadas à história. Quando um personagem passa algo delas adiante com `[influence]`, a sua mensagem e as respostas a ela vão junto, e nada mais. Isso também funciona quando você jogou um turno no Roleplay entre a sua mensagem e essa resposta.
- Na primeira vez, só são adicionadas as mensagens de texto mais novas que a última resposta do Roleplay, para que um chat antigo não encha a história.
- As mensagens de texto que a história já mostra não são adicionadas de novo: uma mensagem direta que o narrador enviou, uma mensagem que você enviou com `/dm` e a resposta **Text from** a ela. As mensagens ocultas para a IA, ou para um dos personagens do Roleplay, ficam de fora.
- O card guarda as mensagens de texto como eram. Editar ou excluir depois uma mensagem no chat não o altera. Você pode excluir o card, e essas mensagens de texto não voltam.
- Regenerar ou continuar uma resposta não adiciona nada; as novas mensagens de texto esperam o seu próximo turno. Cenas e salas hospedadas não recebem card.

Uma ligação usada para conversar fora do personagem não adiciona mensagens de texto à história.

<a id="seeing-what-crossed-the-link"></a>

### Ver o que passou pela ligação

Cards mostram o que foi de um chat para o outro. Cada um tem um botão **Open chat** (abrir chat) para o outro chat, e um texto longo tem **Show all** (mostrar tudo). Quando o outro chat é excluído, o card fica como registro, sem o botão.

- **Text from Raven**, em uma resposta de Roleplay: uma mensagem direta que o narrador enviou, com a imagem de Raven, mostrada onde foi escrita na história. Ele nomeia o chat quando é um grupo (**Text from Raven in GalChat**) e diz **Private text from Raven** quando foi para um chat privado.
- **From** e o nome do Roleplay, acima de uma mensagem direta na Conversation: a mensagem do Roleplay que a mensagem direta responde.
- **Passed to** e o nome do Roleplay, abaixo de uma resposta da Conversation: o que essa resposta passou adiante com `[influence]`.
- **You texted Raven**, no Roleplay de onde você a enviou: uma mensagem de texto que você enviou pela história com **Text a character** ou `/dm`. Ele diz **privately** para um chat privado, ou nomeia o chat para o qual ela foi.
- **Text from Raven**, no Roleplay depois da sua mensagem: a primeira resposta de Raven a ela, intitulada do mesmo jeito. Regenerar essa resposta atualiza o card.
- **Texted from** e o nome do Roleplay, acima dessa mensagem de texto na Conversation: de onde você a enviou, com **Open chat** para voltar.
- **From your texts with Raven**, no Roleplay logo depois da última resposta do narrador: o que a Conversation passou adiante. Um chat em grupo no modo **Grouped** aparece com o nome dele no lugar do personagem que respondeu. O card aparece assim que a Conversation passa a informação adiante. Sua próxima resposta de Roleplay o usa.
- **Texts with Raven**, no Roleplay acima da sua mensagem: as novas mensagens de texto desse chat. Veja [As mensagens de texto entram na história](#texts-join-the-story).

<a id="text-a-character-from-the-story"></a>

## Enviar uma mensagem a um personagem pela história

Para enviar uma mensagem a um personagem sem sair do Roleplay, abra o menu do botão de mais ao lado da caixa de mensagem e escolha **Text a character** (enviar mensagem a um personagem), ou digite `/dm`. Escolha quem recebe e escreva a mensagem. Com uma Conversation ligada, a lista também começa com **Everyone in the linked chat** (todos no chat ligado): a mensagem entra como uma mensagem normal e o grupo responde como de costume. Quando você escolhe um personagem e o chat ligado tem vários, a mensagem começa com `@Name`, para que esse personagem responda. **Send to** (enviar para) deixa você escolher **Linked chat** (chat ligado) ou **Private chat** (chat privado). Sem uma Conversation ligada, ou quando esse personagem não está nela, a mensagem vai para um chat privado com ele, que Marinara cria na primeira vez.

Quando a Conversation ligada está [fora do personagem](#out-of-character-or-part-of-the-story), as mensagens para um só personagem sempre vão para o chat privado, e não existe **Send to**. Uma mensagem para **Everyone in the linked chat** é então uma mensagem comum fora do personagem: o grupo responde ali como de costume, o Roleplay não mostra nenhum card e o narrador não a lê.

Para qualquer outra mensagem:

- A mensagem chega como sua nesse chat, sob um card **From** com o nome do Roleplay e o ponto em que a história está.
- O personagem responde na hora, mesmo que a agenda dele diga que está ocupado ou offline. A história segue o próprio tempo, então a resposta deixa de fora a agenda em tempo real do personagem e o status que ela define. Se você o colocar em **Offline** com `/status`, ele também responde, como se tivesse olhado o celular. Em uma Conversation em grupo, responde o personagem que você escolheu: o `@Name` aponta o grupo para ele. Uma mensagem para **Everyone in the linked chat** tem a resposta dos falantes de sempre.
- O Roleplay não responde. Ele mostra um card **You texted**, e o narrador lê a mensagem no próximo turno dele.
- A primeira resposta do personagem volta ao Roleplay como um card **Text from**. Até isso acontecer, o narrador é avisado, nas duas respostas seguintes, de que o personagem ainda não respondeu, para que ele não escreva a resposta por conta própria.
- Um chat privado lê as mensagens recentes e a cena do Roleplay como uma Conversation ligada faz. Os personagens dele podem passar coisas de volta para esse Roleplay com `[influence]` e `[note]`, e só para ele, com os mesmos cards de um chat ligado. As mensagens de texto seguintes desse chat entram na história no seu próximo turno.
- Excluir o card **You texted** exclui a mensagem no chat, e excluir a mensagem exclui o card. A resposta do personagem e o card **From** ficam, mas o card **Text from** da resposta também some. Excluir a resposta exclui o card **Text from** dela; excluir esse card deixa a resposta.

```text
/dm Raven "Running late, save me the window seat."
/dm private Raven Just between us.
/dm group Who wants to come hang out?
```

Com `group`, a mensagem vai para todos no chat ligado, sem escolher um personagem. Quando esse chat está fora do personagem, é uma mensagem comum ali e não faz parte da história.

<a id="switching-between-connected-chats"></a>

## Alternar entre chats conectados

Com uma ligação feita, aparece nos dois chats um botão **Connected chat** (chat conectado), que é um ícone de seta dupla. No computador, ele começa no canto superior direito, e você pode arrastá-lo. No celular, abra o menu de três pontos **Chat tools** (ferramentas do chat), abra **Connected chat** e escolha **Switch to** (alternar para) e o nome do outro chat.

Para manter o controle dentro de Chat settings, escolha **Put back in Chat settings** (devolver para as configurações do chat). Ele passa a aparecer como uma seção própria, **Connected chat**. Use o botão de destacar dessa seção para transformá-lo de novo em uma janela separada.

## Outros controles nesta seção

- **Discord mirror**: uma caixa com um texto de exemplo que começa com `https://discord.com/api/webhooks/`. Cole uma URL de webhook para espelhar as mensagens do chat em um canal do Discord. Veja [Espelho de mensagens do Discord](../integrations/discord-mirror.md).
- **Allow Noodle references** (permitir referências ao Noodle): deixa a linha do tempo do Noodle puxar as mensagens recentes deste chat. Vem desativado por padrão e só aparece quando o Noodle está instalado.
- **Allow character DMs** (Roleplay): deixa um personagem de Roleplay abrir com você uma nova mensagem direta de Conversation de dentro da história. Vem desativado por padrão e funciona mesmo sem ligação. Se o Roleplay está ligado a uma Conversation que faz parte da história e o personagem está nela, a mensagem chega lá em vez disso. Todos os outros mandam mensagem para você em um chat privado. Acima da mensagem, um card **From** com o nome do Roleplay mostra a mensagem do Roleplay que ela responde. O personagem lê esse card como contexto da história, e não como algo que você escreveu na mensagem direta. A resposta do Roleplay mostra um card **Text from** onde a mensagem direta foi enviada, e o narrador se lembra dela nos turnos seguintes. O narrador também pode enviar uma mensagem direta a um chat privado com esse personagem, em vez de ao chat ligado.

Enquanto você responde à mensagem direta de um personagem, a Conversation é avisada de que se trata de troca de mensagens de texto e de que encontrar esse personagem pessoalmente continua no Roleplay. O personagem passa adiante o resultado dessas mensagens de texto com `[influence]` quando esse comando está ativado, em vez de começar uma cena com `[scene]`. Planos com outros personagens do mesmo chat ainda podem começar uma cena.

## Guias relacionados

- [Conversation mode: primeiros passos](../conversation/getting-started.md): mensagens autônomas e agendas.
- [Roleplay: primeiros passos](../roleplay/getting-started.md): o lado da história de uma ligação.
- [Peek prompt: veja o que a IA recebeu](peek-prompt.md): veja o que um chat leu do outro.
- [Referência de comandos de barra](slash-commands.md): `/dm` e os outros comandos.
