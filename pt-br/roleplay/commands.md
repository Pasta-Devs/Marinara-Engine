# Comandos de Roleplay

Comandos são ações que um personagem pode realizar por conta própria em um chat de Roleplay. O personagem escreve um comando dentro da resposta como um texto curto entre colchetes, como `[illustrate: ...]`. Marinara lê o trecho entre colchetes, executa a ação e oculta esse trecho da mensagem. Use-os quando quiser que os personagens mostrem uma imagem, toquem um som, guardem um segredo, escondam quem alguém é ou comecem uma luta sem você pedir. Todos são opcionais e começam desativados.

<a id="turn-on-a-command"></a>

## Ativar um comando

1. Abra **Chat settings → Agents** (Configurações do chat → Agentes) e expanda **Commands** (comandos).
2. Ative o botão liga/desliga **Commands** no topo. Cada comando dentro dele começa desativado.
3. Ative os comandos que quiser. Um comando acinzentado mostra o que ainda falta para usá-lo.

- **Illustrations** (ilustrações), **Video clips** (clipes de vídeo): adicione o agente Illustrator a este chat.
- **Combat** (combate): adicione o agente Combat a este chat.
- **Soundtrack** (trilha sonora): adicione o agente Music DJ e ative os agentes.
- **Whisper** (sussurro): use um chat individual ou um chat em grupo com geração **Individual** (individual).
- **Sound cues** (deixas sonoras): não precisa de nada extra para tocar sons de Game assets (recursos do jogo). Para gerar sons novos, escolha uma conta Music & sound effects com efeitos sonoros ativados.
- **Gallery pictures** (imagens da galeria): imagens com uma descrição na Gallery de cada personagem. Até 20 das mais recentes são oferecidas, deixando de fora emojis e figurinhas. Veja [Descrever imagens](../characters/galleries.md#describe-pictures).
- **Documents** (documentos), **HTML artifacts** (artefatos HTML), **Masks** (máscaras), **Personal notes**, **Reminders**, **Rolls**, **Direct messages**, **Interruptions**: não precisam de nada extra.

**Rolls** (rolagens), **Combat**, **Documents**, **Whisper** e **Masks** também perguntam quem pode usá-los: **All** (todos) os personagens ou só o **Narrator**. O narrador é o personagem que você escolhe em **Narrator character** (personagem narrador). O narrador pode usar comandos exclusivos do narrador e ler as notas, os lembretes, os sussurros e as máscaras de todos.

Se não funcionou: um comando acinzentado está sem o agente ou o tipo de chat necessário. Leia a linha abaixo do botão liga/desliga dele.

<a id="illustrations"></a>

## Ilustrações

Antes de começar: adicione o agente Illustrator ao chat e ative **Illustrations**.

Um personagem pode pedir uma imagem com `[illustrate: subject="..." characters="..."]`. A imagem usa as configurações do Illustrator do chat e aparece abaixo da mensagem.

Ative **Render in-line** (exibir no meio do texto) para mostrar cada imagem dentro da mensagem, onde o personagem escreveu o comando. Selecione uma imagem para ver o prompt dela. Para remover uma imagem, clique nela com o botão direito, ou mantenha-a pressionada no celular, e selecione **Remove from message** (remover da mensagem). A configuração só vale para imagens novas. As imagens que o agente Illustrator faz por conta própria e o layout Visual novel não mudam.

Você também pode criar uma ilustração por conta própria com `/illustrate`. No Roleplay, ele precisa do agente Illustrator.

<a id="sound-cues"></a>

## Deixas sonoras

Ative **Sound cues** para deixar um personagem tocar um som curto com `[sound: description="..."]`. Marinara primeiro procura um efeito sonoro correspondente em [Recursos do jogo](../game/game-assets.md): os sons iniciais, os que você enviou e os gerados antes. Marinara busca da mesma forma que no Game mode: pelas palavras nos nomes de pastas e arquivos e pelo significado quando [Encontrar recursos pelo significado](../game/game-assets.md#match-assets-by-meaning) está ativado.

**Sound source** (origem do som) define o que acontece quando nenhum som corresponde:

| Opção | Quando nenhum efeito sonoro corresponde |
| --- | --- |
| **Library, then generate** (biblioteca, depois gerar; padrão) | Marinara gera um som novo com a **Sound effects account** (conta de efeitos sonoros) e o salva em Game assets, onde deixas futuras podem encontrá-lo. |
| **Library only** (somente biblioteca) | Nenhum som toca. Marinara não gera nada, então você não precisa de uma conta. |

Se não funcionou: com **Library only**, envie um som cujo nome de arquivo diga o que ele é, ou ative **Match assets by meaning** (encontrar recursos pelo significado).

<a id="artifacts-on-demand"></a>

## Artefatos sob demanda

Ative **HTML artifacts** para deixar o narrador criar um objeto do mundo da história, como uma página de um livro de feitiços, uma placa, um esboço em uma carta ou o texto de um terminal. O comando é `[html: prompt="..."]`. Ele não precisa de agente. Você também pode pedir um por conta própria com `/html <what you want>`.

O artefato aparece onde o narrador colocou o comando, depois que a resposta termina. No layout Visual novel, você vê só um marcador. Uma resposta pode criar no máximo 3 artefatos, e cada um é uma requisição separada ao modelo. A requisição usa a conexão do agente **Immersive HTML**, se ele tiver uma, depois a conexão padrão de agentes e depois a conexão do chat. A configuração **Parallel requests** (requisições paralelas) dessa conexão, no editor de conta, define quantas rodam ao mesmo tempo. Para uma página simples com estilo, os tipos embutidos de **Documents** são gratuitos e instantâneos.

O narrador não vê o HTML do artefato. Nos turnos seguintes, o narrador vê uma versão curta em texto simples: o texto legível do artefato e uma linha sobre a aparência dele. Abra o marcador "used html command" abaixo da mensagem para ler ou editar esse texto, ou para excluir o artefato, o que também o remove da memória do narrador. Se a criação do artefato falhar, o marcador informa o motivo.

<a id="let-characters-start-a-fight"></a>

## Deixar os personagens começarem uma luta

Antes de começar: instale **Combat** em **Agents → Agent organizer** (agentes → Organizador de agentes), adicione o agente **Combat** a este chat e ative o comando **Combat**.

Um personagem pode então começar uma luta com `[combat]` quando a cena entra em combate. O agente Combat então começa a acompanhar um encontro com base na cena atual. Com esse comando ativado, o agente Combat não roda a cada resposta. Ele só roda depois de um comando `[combat]` ou enquanto um encontro já está em andamento.

Escolha **Who can start combat** (quem pode iniciar um combate): **All** os personagens ou só o **Narrator** (narrador). Você ainda pode começar uma luta por conta própria com **Encounter** (encontro). Veja [Encontros de combate (Roleplay)](combat-encounters.md).

<a id="whispers-and-secrets"></a>

## Sussurros e segredos

Ative **Whisper** para apartes privados, segredos e visões dentro de uma resposta. O comando é `[whisper: character="name" text="the secret"]`. Nomeie exatamente um personagem do chat ou a sua persona. Só esse personagem, o narrador e o remetente recebem o texto nos prompts. O remetente é o personagem que sussurrou, ou a sua persona quando você usa Impersonate. Marinara ignora um sussurro com um nome desconhecido ou ambíguo, para que o segredo não vaze.

- **Reveal a secret** (revelar um segredo) mostra um sussurro na tela. Isso muda só o que você vê, não o que os personagens sabem. Sussurros para a sua persona ficam visíveis na hora.
- Quando uma voz lê a resposta, ela sussurra o que foi sussurrado para a sua persona. Sussurros para um personagem nunca são lidos em voz alta. Veja [Sussurros para a sua persona](../media/tts-setup.md#whispers-to-your-persona).
- **Edit whisper** (editar o sussurro) permite mudar o texto e depois usar **Save** (salvar). Para remover um sussurro, limpe o texto e use **Save**. **Cancel** deixa tudo como estava.
- Você pode escrever um sussurro na própria mensagem para sussurrar para um personagem. O mesmo comando entre colchetes funciona quando você edita a mensagem de um personagem ou do narrador. O texto pode ocupar várias linhas e manter aspas, como `text=""I love you.""`.
- Uma mensagem que só contém um sussurro fica oculta dos personagens que não devem recebê-lo.
- Se você usar **Hide from AI** (ocultar da IA) em uma mensagem para alguns personagens, o destinatário do sussurro ainda recebe o sussurro, mas nada do restante da mensagem.

Os agentes também podem ler sussurros:

- Estes agentes os leem: Echo Chamber, trackers, Lorebook Keeper e Long-Term Memory. Em chats em grupo, a ordem de resposta **Smart** (inteligente) também os lê, então um sussurro pode fazer esse personagem responder em seguida.
- Cada sussurro é marcado como privado e nomeia o destinatário. Um agente pode usar um sussurro no que escreve, como uma entrada de lorebook ou uma nota de tracker, e outros personagens podem então ver esse texto.
- Em uma sala multiplayer hospedada, os agentes e a ordem de resposta **Smart** não recebem sussurros.
- Relationship Tracker e Memory Nag leem o chat por conta própria e não veem sussurros.

<a id="hide-a-truth-behind-a-phrase"></a>
## Esconder uma verdade atrás de uma expressão

Ative **Masks** para que um personagem ou o narrador possa esconder algo de você, como quem é um estranho ou o que há em uma caixa, e já deixar a verdade definida. O comando é `[mask: show="a man in a green sweater" truth="Joe Smith"]`. Você lê só a expressão, como parte da frase. As respostas seguintes recebem a expressão e a verdade, então a história continua coerente. As máscaras funcionam em chats individuais e nos dois tipos de chat em grupo.

Quem recebe a verdade no prompt:

- Em um chat individual, ou com geração **Merged (narrator)** (mesclada: narrador): o personagem ou narrador que responde.
- Com geração **Individual** (individual): o personagem que escreveu a máscara, o narrador e os personagens que a máscara nomeia com `known="name, name"`. Marinara ignora um nome que não conhece ou que serve para dois personagens. Todos os outros recebem só a expressão.
- A sua persona recebe só a expressão quando você usa **Impersonate** (escrever como a persona).

**Masked phrases** (expressões mascaradas), abaixo do botão, define o que você vê:

| Opção | O que você vê |
| --- | --- |
| **Hidden** (oculta, padrão) | Nada marca a expressão, e nenhum aviso diz que um personagem usou uma máscara. |
| **Spoiler** | A expressão tem um sublinhado pontilhado. Selecione-a para ler a verdade ou para escolher **Edit** (editar). |

Para ler, mudar ou remover uma máscara, também com **Hidden**:

1. Abaixo da mensagem, abra **More actions** (mais ações) e escolha **Masks**. Enquanto o comando está ativado, toda mensagem tem essa entrada, então ela não denuncia uma máscara.
2. Mude o texto em **Truth** (verdade) e escolha **Save** (salvar). Com geração **Individual**, você também pode ativar personagens em **Who else knows the truth** (quem mais sabe a verdade).
3. Para tirar uma máscara, escolha **Remove** (remover). A expressão continua na mensagem. As respostas seguintes não recebem mais a verdade.

Você pode escrever uma máscara na própria mensagem ou ao editar qualquer mensagem. Ao editar uma mensagem que tem uma máscara, mantenha a expressão no texto. Se você apagar ou reescrever a expressão, a máscara também some.

> **Observação:** A verdade ainda pode chegar até você de outras formas. Um personagem pode deixá-la escapar em uma resposta. Os agentes que leem sussurros, como os trackers e o Lorebook Keeper, também leem máscaras, e o que eles escrevem pode revelar a verdade. O [Peek prompt](../chats/peek-prompt.md) mostra o prompt inteiro, com todas as verdades.

Os resumos do chat e o [Advanced memory recall](../agents/advanced-memory.md) leem só a expressão. Em uma sala multiplayer hospedada, os convidados e os agentes também recebem só a expressão.

## Notas em um grupo Merged

Com a geração **Merged (narrator)** (mesclada: narrador), uma resposta dá voz a todos os personagens, então o narrador guarda todas as notas e os lembretes:

- Uma nota que não nomeia nenhum personagem é do próprio narrador, para os fios da história que ele quer manter em mente. Se você escolheu um **Narrator character**, a nota é desse personagem.
- O narrador também pode guardar uma nota para um personagem, como os segredos ou planos dele. No prompt, a nota é marcada como conhecida só por esse personagem.
- Se você mudar o grupo para geração **Individual**, cada nota volta a pertencer ao dono. Cada personagem volta a receber só as próprias notas, e o personagem narrador continua lendo todas.

<a id="your-private-notes"></a>

## Suas notas privadas

Ative **Personal notes** (notas pessoais) e escreva `[notes: content="your private note"]` na própria mensagem. Só o narrador recebe essas notas, não os outros personagens nem os agentes compartilhados. Use os detalhes do comando da mensagem para editar ou excluir uma. Se um personagem for desativado ou removido do grupo, o narrador deixa de receber as notas desse personagem. Reativar o personagem as restaura.

Você também pode guardar uma nota em uma mensagem:

1. Escolha **Bookmark, pin or note** (marcar, fixar ou adicionar nota) abaixo da mensagem.
2. Escreva uma **Private note** (nota privada). Por padrão, ela fica privada e não é enviada ao modelo.
3. Para compartilhá-la com o modelo, ative **Show the note to the narrator character** (mostrar a nota ao personagem narrador) e escolha um personagem. Só esse personagem recebe a nota, ao lado dessa mensagem. O compartilhamento precisa de um chat individual ou de geração de grupo **Individual**.

**Remove note** (remover nota) também interrompe o compartilhamento.

<a id="video-clips"></a>

## Clipes de vídeo

Antes de começar: adicione o agente Illustrator ao chat e escolha uma conexão de vídeo em **Scene videos** (vídeos de cena) do Illustrator.

Ative **Video clips** para deixar os personagens pedirem um clipe curto de um momento importante com `[video: subject="the moment" motion="what moves and how the camera moves" characters="names"]`. O modelo recebe a instrução de preferi-lo a `[illustrate]` quando o momento envolve movimento. O clipe começa pela imagem escolhida na configuração **First frame** (primeiro quadro) do Illustrator: uma nova imagem do Illustrator, o avatar ou sprite do personagem, ou nenhuma. O clipe é reproduzido na resposta quando fica pronto. Os personagens só podem pedir um clipe quando **Video run interval** permite, e cada clipe conta para **Max videos per reply** (**Settings → Images & video → Video generation**).

<a id="character-interruptions"></a>

## Interrupções dos personagens

Ative **Interruptions** (interrupções) para deixar um personagem cortar a última mensagem quando uma interrupção fizer sentido. O comando é `[interrupt: part="a verbatim phrase of at least three words"]`. Marinara encontra essa frase na mensagem imediatamente anterior à resposta, corta a mensagem depois da frase e acrescenta um travessão. Uma fala interrompida mantém as aspas de fechamento. Se a frase não estiver presente ou aparecer duas vezes, a mensagem não é alterada.

Para recuperar o original, abra as informações de comando da resposta e escolha **Restore original message** (restaurar a mensagem original). Regenerar primeiro restaura o original completo, para que a nova resposta possa escolher de novo. Escolher um swipe existente aplica a interrupção desse swipe, a menos que você tenha restaurado o original. Suas edições manuais posteriores são mantidas.

## Guias relacionados

- [Roleplay: primeiros passos](getting-started.md)
- [Encontros de combate (Roleplay)](combat-encounters.md)
- [Agente Illustrator](../media/illustrator-agent.md)
- [Referência de comandos de barra](../chats/slash-commands.md)
- [Escolher quais comandos um personagem pode usar](../conversation/getting-started.md#choose-which-commands-a-character-can-use) (Conversation mode)
