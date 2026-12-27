# Roleplay Mode: primeiros passos

O Roleplay é o modo de chat para histórias. Ele acrescenta um palco atrás das suas mensagens (um plano de fundo e sprites de personagem) e um HUD (heads-up display) com os detalhes da história. Um agente é um ajudante que roda junto com as respostas, por exemplo um que acompanha o clima ou escolhe um sprite.

Escolha o Roleplay para uma cena de história. Escolha o [Conversation](../conversation/getting-started.md) para mensagens simples, ou o [Game Mode](../game/getting-started.md) para um jogo estruturado, com equipe, combate e dados. Sem geração de imagens, o Roleplay funciona como chat só de texto: os espaços de sprite ficam vazios, o plano de fundo é uma cor sólida e o HUD continua acompanhando a história.

## Começar um roleplay

Antes de começar: adicione uma conta no painel **Conexões**. Veja [Conectando a um provedor de IA](../connections/connecting-to-a-provider.md).

1. Clique em **Chats** na barra superior e depois na aba **RP**.
2. Clique no botão **+** perto do topo da lista de chats. A dica dele diz **Novo roleplay**.

O chat abre com **Chat Settings** (configurações do chat) e um assistente de configuração de cinco etapas. Só a conta é obrigatória. Você pode mudar tudo depois.

1. **Name & Connection** (nome e conexão). Dê um nome ao roleplay (opcional) e escolha qual conexão responde.
2. **Pick a Preset** (escolher um preset). O preset define a estrutura do prompt e os valores de geração. O padrão funciona na maioria dos chats.
3. **Persona & Characters** (persona e personagens). Escolha a sua persona e os personagens da cena. Nesta etapa, um botão chamado **Create your persona** (criar a sua persona) pode montar uma persona para você a partir de algumas perguntas. Veja [Player Setup](../characters/interactive-onboarding.md).
4. **Attach Lorebooks** (anexar lorebooks). O lorebook é um conjunto de fatos do mundo que a IA lê quando as palavras-chave deles aparecem. Opcional.
5. **Enable Agents** (ativar agentes). Escolha quais agentes rodam neste chat. Você pode mudar isso depois em **Chat Settings → Agents**.
   Os agentes não vêm em uma instalação nova. Primeiro, instale os que quiser, como **Background**, **Expression Engine**, **World State** ou **Combat**, em **Agents → Agent Organizer** (agentes → Organizador de agentes). Veja [Agentes: ajudantes de IA para os seus chats](../agents/agents-overview.md).

Ao terminar, você vê o chat com uma caixa de mensagem. Digite a primeira mensagem e envie.

## O palco: plano de fundo, sprites e HUD

- **Background** (plano de fundo): uma imagem de cena inteira atrás das suas mensagens, que faz uma transição suave quando muda. O agente **Background** pode escolher um a cada turno, ou você pode fixar um por chat. Veja [Planos de fundo do Roleplay](backgrounds.md).
- **Sprites**: as imagens dos personagens no palco. Todo personagem com sprites ativados pode aparecer. O personagem precisa ter sprites enviados ao card. Sem eles, o espaço dele fica vazio. Veja [Sprites de personagem](../characters/sprites.md).
- **HUD**: os seus trackers (data, hora, clima, local, quem está presente, inventário, missões, atributos). Ative-os em **Chat Settings → Agents**. Veja [HUD e trackers do Roleplay](hud-and-trackers.md).

### Controles de exibição dos sprites

Abra **Chat Settings** (o botão de controles deslizantes no chat), vá até **Agents** e encontre o cartão **Expression Engine**. Esse é o agente que escolhe as expressões dos sprites. Estes controles aparecem assim que pelo menos um personagem tem sprites ativados.

| Controle | O que faz |
| --- | --- |
| **Sprite Source** (origem do sprite) | Escolha **Expressions** (expressões), **Full-body** ou os dois. Um deles precisa continuar ativado. |
| **Expression Size**, **Full-body Size** | Definem o tamanho de cada tipo de sprite. |
| **Expression Opacity**, **Full-body Opacity** | Definem o quanto cada tipo é transparente. |
| **Default Side** (lado padrão) | **Left** (esquerda) ou **Right**: o lado em que os novos sprites começam. |
| **Expression Avatars** | Quando ativado, os avatares das mensagens usam o sprite de expressão atual do personagem. |

Os quatro controles deslizantes de tamanho e opacidade ficam salvos só neste navegador. Eles não são sincronizados com outros dispositivos.

Para mover os sprites na mão:

1. Clique em **Arrange** (organizar), o botão na cena. Ele vira **Done** (concluir).
2. Arraste um sprite e depois clique no pequeno visto acima dele para confirmar.
3. Clique em **Done** para terminar. **Reset** (redefinir) limpa todas as posições personalizadas.

Para definir uma expressão digitando, envie `/emote happy` para a cena, ou `/emote "Aria" angry` para um personagem. Envie só `/emote` para listar as expressões de cada personagem.

Se não funcionou: os sprites precisam de uma biblioteca de sprites enviada no personagem. Sem ela, o agente de expressão roda, mas não tem nada para mostrar.

## As ferramentas do chat

As ferramentas do chat (busca, ramificações, resumo, contexto ativo, Agent activity, Author's Notes, Gallery) são seções de **Chat Settings**. Abra pelo botão de controles deslizantes no chat. Veja [Visão geral do painel Chat Settings](../chats/chat-settings.md) para saber o que cada uma faz, e [Destacar uma seção em uma janela própria](../chats/windows-and-layouts.md#pop-a-section-out-into-its-own-window).

### Author's Notes

**Author's Notes** (notas do autor) é uma nota que a IA lê em toda resposta. Use para um lembrete permanente, como uma regra de tom ou um fato escondido.

1. Abra **Chat Settings** e expanda **Author's Notes**, abaixo de **Agents**.
2. Digite a nota, por exemplo: "Keep the tone dark and suspenseful."
3. Se estiver em dúvida, deixe **Injection Depth** (profundidade de inserção) como está. Ele define onde a nota fica no chat: 0 é depois da mensagem mais recente, e 4 é quatro mensagens antes do fim.

Para uma nota mais longa, arraste o canto inferior da caixa no computador. As Author's Notes funcionam do mesmo jeito no Game Mode e no Conversation Mode.

<a id="agent-activity"></a>

## Agent activity

**Agent activity** (atividade dos agentes) mostra o que os agentes do chat fizeram. Ela aparece assim que o chat usa agentes ou Advanced Memory. Você a encontra como seção própria logo abaixo de **Agents** em **Chat Settings**, no fim do Tracker Panel e, no computador, no fim da janela Trackers.

- Aba **Activity** (atividade): as saídas que os agentes salvaram, chamadas de balões de pensamento. Dispense uma ou use **Clear all** (limpar tudo). As saídas de agentes personalizados também aparecem aqui.
- Enquanto os agentes trabalham, o ícone dela vira um indicador giratório. Se um agente falha, um pontinho aparece no ícone até você abri-la.
- Os agentes que falharam aparecem em uma lista com um botão para tentar novamente. Você também pode parar os agentes em execução, executar os trackers de novo e usar **Clear Trackers** (limpar os trackers).
- Aba **Injections**: só aparece quando o **Debug mode** (modo de depuração) está ativado em **Settings → Advanced** (Configurações → Avançado). Ela lista os trechos de prompt que os agentes do tipo escritor salvaram antes da última resposta. Entre esses agentes estão o **Prose Guardian**, que reescreve as respostas para seguir as suas regras de estilo, e o **Narrative Director**, que conduz o enredo. Você pode ver, editar e rodar de novo um trecho. A edição muda só o que é usado quando você regenera aquela mesma resposta, então a regeneração continua repetível. Ela não altera a resposta que está na tela.

Para conhecer todos os agentes, veja [Agentes: ajudantes de IA para os seus chats](../agents/agents-overview.md). Para o agente que conduz a história, veja [Narrative Director e Secret Plot](narrative-director.md).

## Combate e cenas

- O Roleplay tem uma camada leve de combate. Instale e adicione o agente Combat e clique em **Encounter** (encontro) acima da caixa do chat. Veja [Encontros de combate (Roleplay)](combat-encounters.md).
- Uma cena é uma ramificação paralela para um flashback ou um local secundário. Veja [Cenas: criando uma ramificação do roleplay](scenes.md).
- Para conduzir o enredo, veja [Narrative Director e Secret Plot](narrative-director.md).
- Para jogar com regras de mesa, com testes de dados e fichas de personagem, veja [Roleplay: jogar com um conjunto de regras](rulesets.md).

## Como escolher os modelos

A conexão do chat escreve a prosa dos personagens. Um modelo mais forte mantém a voz do personagem mais consistente em cenas longas. As conexões dos agentes rodam tarefas pequenas e estruturadas, como ler o estado ou escolher uma expressão, e modelos pequenos podem errar nelas. Muita gente roda o chat em um modelo forte e os agentes em um modelo rápido e barato. Se os valores do HUD ou os sprites estiverem errados com frequência, passe os agentes para um modelo mais forte. Para as configurações de amostragem, veja [Parâmetros de geração](../prompts/generation-parameters.md).

## Comandos

<a id="turn-on-a-command"></a>
<a id="illustrations"></a>
<a id="sound-cues"></a>
<a id="artifacts-on-demand"></a>
<a id="whispers-and-secrets"></a>
<a id="notes-in-a-merged-group"></a>
<a id="your-private-notes"></a>
<a id="video-clips"></a>
<a id="character-interruptions"></a>

Os comandos são ações opcionais que um personagem pode realizar por conta própria, escritas dentro da resposta como um texto curto entre colchetes, por exemplo `[illustrate: ...]`. Os personagens podem mostrar [ilustrações](commands.md#illustrations) e [clipes de vídeo](commands.md#video-clips), reproduzir [efeitos sonoros](commands.md#sound-cues), criar [artefatos do mundo da história](commands.md#artifacts-on-demand), [sussurrar segredos](commands.md#whispers-and-secrets), guardar [notas privadas](commands.md#your-private-notes), rolar dados, iniciar uma luta e [interromper você](commands.md#character-interruptions). [Ative-os](commands.md#turn-on-a-command) em **Chat Settings → Agents → Commands** (configurações do chat → agentes → comandos). Veja [Comandos de Roleplay](commands.md) para conhecer cada comando e o que ele precisa.

## Echo Chamber

**Echo Chamber** é um agente opcional que acrescenta uma plateia ao vivo simulada que reage à sua cena. Ele funciona como o chat de uma transmissão ao vivo e publica uma reação nova de tempos em tempos. Ative em **Chat Settings → Agents**, no cartão **Echo Chamber**.

- No computador, arraste a barra de título dele para movê-lo e uma borda para redimensioná-lo. Fixe-o para mantê-lo aberto. O **X** fecha a janela, que vira um botão que você pode mover.
- No celular, ele começa como uma janela compacta acima das mensagens. Arraste a barra de título para movê-lo, ou uma borda ou um canto para redimensioná-lo. **Fixar** mantém a janela aberta quando você toca em outro lugar, e **Travar** impede que você a mova sem querer.
- Ele segue o **Chat widget style** (estilo dos widgets do chat) escolhido em **Settings → Appearance → App**. Cada chat lembra a disposição dele.

## Escolhas CYOA

CYOA quer dizer Choose Your Own Adventure (escolha a sua própria aventura). O agente CYOA Choices vem desativado por padrão e funciona só no Roleplay. Quando ativado, ele acrescenta botões de escolha clicáveis depois de uma resposta, e clicar em um deles o envia como a sua próxima mensagem. Clique em **Re-roll** (sortear de novo) para ter um novo conjunto de escolhas, ou em **Guided** (guiado) para digitar o que o novo conjunto deve fazer. Para combinar escolhas ou editar uma antes, ative **Add CYOA choices to the message box instead of sending them** (adicionar as escolhas CYOA à caixa de mensagem em vez de enviá-las) em **Settings → General → Input & Editing**. A partir daí, clicar em uma escolha acrescenta o texto dela à sua caixa de mensagem.

## Solução de problemas

| Sintoma | Solução |
| --- | --- |
| Um valor do HUD está errado. | Edite o valor na mão e bloqueie-o para que a próxima execução não o altere. Veja [HUD e trackers do Roleplay](hud-and-trackers.md). Se os valores estiverem errados com frequência, use um modelo de agente mais forte. |
| Os sprites não mudam. | Verifique se o personagem tem uma biblioteca de sprites. Você também pode usar `/emote`. |
| O plano de fundo nunca muda. | O agente **Background** escolhe dentro da sua biblioteca, então acrescente mais planos de fundo. Veja [Planos de fundo do Roleplay](backgrounds.md). |
| Uma resposta regenerada continua indo na direção errada. | Ative o **Debug mode**, abra **Agent activity → Injections** e edite ou rode de novo o trecho salvo antes de regenerar. |

Para mais ajuda, veja [Solução de problemas do Marinara Engine](../TROUBLESHOOTING.md).

## Guias relacionados

- [Comandos de Roleplay](commands.md)
- [Planos de fundo do Roleplay](backgrounds.md)
- [HUD e trackers do Roleplay](hud-and-trackers.md)
- [Encontros de combate (Roleplay)](combat-encounters.md)
- [Narrative Director e Secret Plot](narrative-director.md)
- [Roleplay: jogar com um conjunto de regras](rulesets.md)
- [Cenas: criando uma ramificação do roleplay](scenes.md)
- [Sprites de personagem](../characters/sprites.md)
- [Conectar uma Conversation a um Roleplay ou Game](../chats/connected-chats.md)
- [Macros](../prompts/macros.md)
