# Conectar uma Conversation a um Roleplay ou Game

Ligue um chat de Conversation a um chat de Roleplay ou Game para que os dois compartilhem contexto. Um uso comum: você conduz uma história em um chat e conversa sobre ela fora do personagem (OOC, out-of-character) em uma Conversation que continua a par da história.

A seção **Connected Chats** (chats conectados) de **Chat Settings** (configurações do chat) reúne dois recursos diferentes. Uma ligação de **Connected Chats** é um para um, e você a cria manualmente. **Cross-Chat Awareness** (consciência entre chats) é um botão liga/desliga que funciona por conta própria e deixa um personagem lembrar os outros chats de Conversation dele.

## Como uma ligação funciona

Uma ligação junta uma Conversation a um chat de Roleplay ou Game. Cada chat só pode ter uma ligação por vez.

- A Conversation lê automaticamente as mensagens recentes do chat de história ligado, a cada turno, junto com a cena atual dele vinda do tracker World State (local, hora, data, clima).
- O chat de história não lê a Conversation de volta. Os personagens passam informação no sentido contrário com tags, descritas abaixo.

## Ligar uma Conversation a um chat de Roleplay ou Game

Antes de começar: deixe os dois chats prontos. Veja [Como gerenciar a lista de chats](managing-chats.md).

1. Abra o chat de Conversation e abra **Chat Settings**. Veja [Visão geral do painel Chat Settings](chat-settings.md).
2. Abra a seção **Connected Chats**.
3. Clique em **Link to Roleplay or Game** (ligar a um Roleplay ou Game).
4. Procure o chat no seletor e clique nele.

Agora a seção mostra o nome e o modo do chat ligado, com um pequeno botão para desfazer a ligação.

Se não funcionou: só aparecem no seletor os chats que ainda não estão ligados. Desfaça primeiro a ligação do outro chat.

Para começar por um chat de Game, abra **Chat Settings → Connected Chats** desse chat, clique em **Link to Conversation** (ligar a uma Conversation) e escolha a Conversation. O chat de Roleplay não tem botão de ligação. Ele mostra a ligação depois que ela existe, então crie-a pelo lado da Conversation.

### Desfazer uma ligação

Abra **Chat Settings → Connected Chats** e clique no botão de desfazer a ligação (o rótulo dele é **Disconnect**). Isso também limpa as influências pendentes e as notas salvas vinculadas a essa ligação. Excluir um chat também o desconecta.

<a id="follow-roleplay-time"></a>

## Acompanhar o tempo do Roleplay

**Follow roleplay time** (acompanhar o tempo do Roleplay) é um botão liga/desliga na seção **Connected Chats** de uma Conversation ligada a um chat de Roleplay ou Game. Uma Conversation que um personagem de Roleplay abriu com uma mensagem direta também o mostra, e passa a acompanhar esse Roleplay. Vem desativado por padrão, então uma ligação usada para conversar fora do personagem continua funcionando como antes.

Quando ele está ativado, o seu tempo com os personagens do chat ligado conta como tempo com eles na Conversation:

- As mensagens autônomas esperam enquanto você joga o chat ligado. Um turno novo lá encerra uma série de mensagens de acompanhamento em andamento, como faria uma resposta na Conversation. Os tempos, as esperas e o limite diário não mudam.
- As mensagens autônomas deixam de dizer aos personagens que você ficou em silêncio ou ausente.
- **Last contact** no card de presença conta as mensagens dos personagens no chat ligado.
- A ligação passa a fazer parte da história. Veja [Quando a ligação faz parte da história](#when-the-link-is-part-of-the-story).

<a id="when-the-link-is-part-of-the-story"></a>

## Quando a ligação faz parte da história

Uma ligação entre uma Conversation e um Roleplay conta como parte da história quando **Follow roleplay time** está ativado na Conversation, ou **Allow character DMs** está ativado no Roleplay. A Conversation passa a ser mensagens de texto entre você e os personagens da história, e não um chat sobre a história visto de fora:

- O Roleplay recebe o que a Conversation passa adiante como mensagens de texto que os personagens conhecem, e não como notas fora do personagem.
- O Roleplay deixa de oferecer a tag `<ooc>` aos personagens dele.
- Os personagens da Conversation são avisados de que as mensagens de texto deles fazem parte da história quando passam algo adiante com `<influence>`.

Um chat privado que um Roleplay abriu (veja [Enviar uma mensagem a um personagem pela história](#text-a-character-from-the-story)) sempre conta como parte da história.

<a id="what-the-other-chat-knows"></a>

## O que o outro chat sabe

Uma Conversation ligada, ou um chat privado aberto a partir de um Roleplay, lê as últimas 20 mensagens do Roleplay antes de cada resposta. Ela as lê como eventos: o texto do narrador, com as mensagens de texto que o narrador enviou embutidas nele, e linhas como "Ylli texted Raven privately" para os cards. A narração da história chega a todos esses chats. Uma mensagem de texto, uma resposta ou algo passado adiante só chega a um chat em que um dos personagens dele a enviou ou recebeu, então uma mensagem privada para Raven nunca aparece em um chat em grupo do qual Raven não faz parte. **Peek Prompt** mostra o mesmo texto que a resposta recebe.

## Cross-Chat Awareness

**Cross-Chat Awareness** é um botão liga/desliga na seção **Connected Chats** de uma Conversation. A descrição dele diz "Characters know what happens in their other chats". Quando um personagem está em mais de um chat de Conversation, ele consegue lembrar e citar o que aconteceu nos outros. Marinara identifica esses chats pelo personagem em comum, não pelo usuário em comum. A opção vem ativada por padrão e não precisa de ligação.

Cada linha diz quem falou. Uma resposta em um chat em grupo no modo Merged é dividida em uma linha por personagem, um card **From** vindo de um Roleplay é lido como o que a história disse, e o que uma resposta passou adiante com `<influence>` é lido como passado adiante. As mensagens ocultas para um personagem continuam ocultas para ele também nos outros chats dele.

## Passar informação pela ligação

Os personagens escrevem estas tags dentro das mensagens deles. Você não precisa fazer nada. É assim que os dois chats conversam entre si.

| Tag | O que faz |
| --- | --- |
| `<influence>` | Um direcionamento único da Conversation para o chat de história ligado, ou de um chat privado para o Roleplay que o abriu. A próxima resposta da história o usa. Um Roleplay o guarda no histórico dessa resposta, então os turnos seguintes ainda o conhecem; se você regenerar essa resposta, ela o usa de novo, e se a resposta falhar, a próxima o recebe. Um Game o usa uma vez, quando a próxima resposta começa. |
| `<note>` | Salva um fato duradouro da Conversation, ou de um chat privado, no chat de história. Ele fica no prompt do chat de história em todos os turnos, até você limpá-lo. |
| `<ooc>` | Deixa um personagem de Roleplay sair da história e responder à Conversation ligada. Marinara publica o texto lá. |

<a id="seeing-what-crossed-the-link"></a>

### Ver o que passou pela ligação

Cards mostram o que foi de um chat para o outro. Cada um tem um botão **Open chat** (abrir chat) para o outro chat, e um texto longo tem **Show all** (mostrar tudo). Quando o outro chat é excluído, o card fica como registro, sem o botão.

- **Text from Raven**, em uma resposta de Roleplay: uma mensagem direta que o narrador enviou, com a imagem de Raven, mostrada onde foi escrita na história.
- **From** e o nome do Roleplay, acima de uma mensagem direta na Conversation: a mensagem do Roleplay que a mensagem direta responde.
- **Passed to** e o nome do Roleplay, abaixo de uma resposta da Conversation: o que essa resposta passou adiante com `<influence>`.
- **You texted Raven**, no Roleplay de onde você a enviou: uma mensagem de texto que você enviou pela história com **Text a character** ou `/dm`. Ele diz **privately** para um chat privado, ou nomeia o chat para o qual ela foi.
- **Text from Raven**, no Roleplay depois da sua mensagem: a primeira resposta de Raven a ela. Regenerar essa resposta atualiza o card.
- **Texted from** e o nome do Roleplay, acima dessa mensagem de texto na Conversation: de onde você a enviou, com **Open chat** para voltar.
- **From your texts with Raven**, no Roleplay logo depois da última resposta do narrador: o que a Conversation passou adiante. Um chat em grupo no modo Merged aparece com o nome dele no lugar do personagem que respondeu. Ele aparece assim que é enviado. Sua próxima resposta de Roleplay o usa e vê as últimas mensagens de texto que levaram a ele, até a mensagem direta de Raven quando a Conversation responde a uma.

<a id="text-a-character-from-the-story"></a>

### Enviar uma mensagem a um personagem pela história

Para enviar uma mensagem a um personagem sem sair do Roleplay, abra o menu do botão de mais ao lado da caixa de mensagem e escolha **Text a character** (enviar mensagem a um personagem), ou digite `/dm`. Escolha quem recebe e escreva a mensagem. Com uma Conversation ligada, a lista também começa com **Everyone in the linked chat** (todos no chat ligado): a mensagem entra como uma mensagem normal e o grupo responde como de costume. Quando você escolhe um personagem e o chat ligado tem vários, a mensagem começa com `@Name`, para que esse personagem responda. Com uma Conversation ligada, **Send to** (enviar para) deixa você escolher **Linked chat** (chat ligado) ou **Private chat** (chat privado). Sem ligação, ou quando esse personagem não está no chat ligado, a mensagem vai para um chat privado com ele, que Marinara cria na primeira vez.

- A mensagem chega como sua nesse chat, sob um card **From** com o nome do Roleplay e o ponto em que a história está.
- O personagem responde na hora, mesmo que a agenda dele diga que está ocupado ou offline. A história segue o próprio tempo, então a resposta deixa de fora a agenda em tempo real do personagem e o status que ela define. Se você o colocar em **Offline** com `/status`, ele também responde, como se tivesse olhado o celular. Em uma Conversation em grupo, responde o personagem que você escolheu: o `@Name` aponta o grupo para ele. Uma mensagem para **Everyone in the linked chat** tem a resposta dos falantes de sempre.
- O Roleplay não responde. Ele mostra um card **You texted**, e o narrador lê a mensagem no próximo turno dele.
- A primeira resposta do personagem volta ao Roleplay como um card **Text from**. Até isso acontecer, o narrador é avisado, nas duas respostas seguintes, de que o personagem ainda não respondeu, para que ele não escreva a resposta por conta própria.
- Um chat privado lê as mensagens recentes e a cena do Roleplay como uma Conversation ligada faz. Os personagens dele podem passar coisas de volta para esse Roleplay com `<influence>` e `<note>`, e só para ele, com os mesmos cards de um chat ligado.
- Excluir o card **You texted** exclui a mensagem no chat, e excluir a mensagem exclui o card. A resposta do personagem e o card **From** ficam, mas o card **Text from** da resposta também some. Excluir a resposta exclui o card **Text from** dela; excluir esse card deixa a resposta.

```text
/dm Raven "Running late, save me the window seat."
/dm private Raven Just between us.
/dm group Who wants to come hang out?
```

Com `group`, a mensagem vai para todos no chat ligado, sem escolher um personagem.

### Conversation Notes

Os fatos salvos com `<note>` aparecem em uma seção **Conversation Notes** (notas da conversa), no painel **Chat Settings** do chat de história. Cada nota tem um botão para excluir. **Clear all notes** (limpar todas as notas) remove todas elas depois que você confirma, e não há como desfazer. Sem notas, a seção diz que as notas envolvidas por uma tag `<note>` vão aparecer ali.

<a id="switching-between-connected-chats"></a>

## Alternar entre chats conectados

Com uma ligação feita, aparece nos dois chats um botão **Connected chat** (chat conectado), que é um ícone de seta dupla. No computador, ele começa no canto superior direito, e você pode arrastá-lo. No celular, abra o menu de três pontos **Chat tools** (ferramentas do chat), abra **Connected chat** e escolha **Switch to** (alternar para) e o nome do outro chat.

Para manter o controle dentro de Chat Settings, escolha **Put back in Chat Settings** (devolver para as configurações do chat). Ele passa a aparecer como uma seção própria, **Connected chat**. Use o botão de destacar dessa seção para transformá-lo de novo em uma janela separada.

## Outros controles nesta seção

- **Discord webhook URL**: uma caixa sem rótulo, só com um texto de exemplo que começa com `https://discord.com/api/webhooks/`. Cole uma URL de webhook para espelhar as mensagens do chat em um canal do Discord. Esse recurso tem um guia próprio.
- **Allow Noodle references** (permitir referências ao Noodle): deixa a linha do tempo do Noodle puxar as mensagens recentes deste chat. Vem desativado por padrão e só aparece quando o Noodle está instalado.
- **Allow character DMs** (Roleplay): deixa um personagem de Roleplay abrir com você uma nova mensagem direta de Conversation de dentro da história. Vem desativado por padrão e funciona mesmo sem ligação. Se o Roleplay está ligado a uma Conversation e o personagem está nela, a mensagem chega lá em vez disso; um personagem que não está nela manda mensagem para você em um chat privado. Acima da mensagem, um card **From** com o nome do Roleplay mostra a mensagem do Roleplay que ela responde. O personagem lê esse card como contexto da história, e não como algo que você escreveu na mensagem direta. A resposta do Roleplay mostra um card **Text from** onde a mensagem direta foi enviada, e o narrador se lembra dela nos turnos seguintes. O narrador também pode enviar uma mensagem direta a um chat privado com esse personagem, em vez de ao chat ligado.

Enquanto você responde à mensagem direta de um personagem, a Conversation é avisada de que se trata de troca de mensagens de texto e de que encontrar esse personagem pessoalmente continua no Roleplay. Ela passa isso adiante com `<influence>` quando essa tag está ativada, em vez de começar uma cena com `[scene]`. Planos com outros personagens do mesmo chat ainda podem começar uma cena.
