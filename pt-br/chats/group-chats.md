# Chats em grupo e conversas em grupo

Um chat em grupo é qualquer chat de Conversation ou Roleplay com dois ou mais personagens. Game mode tem seu próprio sistema de equipe.

Não existe um botão separado para criar um chat em grupo. Um chat vira um chat em grupo quando você adiciona um segundo personagem. Um chat em grupo não é uma **Folder** (pasta, uma lista salva de personagens que você pode reaproveitar) nem uma **Chat branch** (ramificação, uma versão alternativa de um chat).

## Crie um chat em grupo

1. No painel **Chats**, abra a aba do modo desejado e clique em **Add** (adicionar, o botão **+**).
2. Um assistente de configuração abre. Na etapa **Persona & characters** (persona e personagens), clique no campo de personagens. Uma janela de seleção abre com busca e suas Folders.
3. Clique em dois ou mais personagens para acrescentá-los.
4. Termine o assistente de configuração para abrir o chat.

Em Conversation, o rótulo acima do campo diz **Who do you want to message?** (Para quem você quer mandar mensagem?) e **Group chat · N members** (chat em grupo · N membros) quando você escolhe um segundo personagem. Se você não renomear o chat, Marinara usa os nomes dos personagens, como "Alice, Bob, Carol".

Não existe limite fixo de personagens. Mais personagens significam um prompt mais longo e um custo maior por resposta, então adicione só os personagens de que a cena precisa.

Para acrescentar uma Folder inteira de uma vez, clique em **Add all** (adicionar todos) na linha da pasta no seletor. Os personagens que já estão no chat são ignorados. Veja [Organizando a biblioteca de personagens](../characters/library-organization.md). A linha **Random** (aleatório, com o rótulo **Dice pick**) acrescenta um personagem aleatório que ainda não está no chat.

## Gerencie os membros

Abra **Chat settings** (configurações do chat) e procure a seção **Characters** (personagens). Ela não existe no Game mode. Cada linha de membro tem um avatar, um nome, uma alça de arraste, um ícone de olho e um ícone de lixeira.

| Para fazer isto | Faça assim |
|---|---|
| Adicionar um personagem | Clique em **Add character** (adicionar personagem) e faça a busca. |
| Adicionar uma pasta | Clique em **Add character** e depois em **Add all** (adicionar todos) na linha da pasta. |
| Mudar vários de uma vez | Clique em **Add character**. Os membros que já estão no chat aparecem marcados. Clique em um nome para adicionar ou remover o personagem. |
| Abrir o card completo de um membro | Clique no nome do membro (**Open character card**). **Chat settings** fecha e o card se abre. |
| Remover um personagem | Clique no ícone de lixeira (**Remove from chat**). |
| Reordenar | Arraste a alça (**Drag to reorder**). Na ordem **Sequential**, os personagens respondem nesta ordem. |
| Desativar por um tempo | Clique no olho (**Disable in chat**). Clique de novo para ativar (**Enable in chat**). |

Um personagem desativado continua na lista, mas fica fora de todas as respostas. O card de personagem dele não vai para o modelo, e ele não pode ser escolhido para falar. Se você desativar todos os personagens, Marinara trata todos como ativos, para que nenhuma resposta saia vazia. Essa configuração é salva por chat e não afeta outros chats. Em um grupo de Roleplay no modo Merged, [Automate active characters](#automate-active-characters-merged-only) pode definir isso por você.

<a id="choose-who-speaks"></a>

## Escolha quem fala

Abra **Chat settings → Group chat** (configurações do chat → chat em grupo). A seção só aparece quando o chat tem dois ou mais personagens. Os dois modos usam o mesmo botão liga/desliga **Mode** (modo).

- Uma resposta dá voz a todos os personagens. É **Merged (narrator)** (mesclado: narrador) em Roleplay e **Grouped** (agrupado) em Conversation. Esse é o padrão. Em Roleplay, o narrador é uma voz que descreve a cena, e ele faz parte da mesma resposta.
- **Individual** dá a cada personagem a própria resposta.

Mudar o modo nunca altera o texto das respostas salvas. Em Roleplay, uma resposta **Merged (narrator)** continua sendo do narrador depois que você muda para **Individual**: no chat, nas exportações e no que o modelo lê. As respostas mescladas de antes da versão 2.5.2 não registram que o narrador falou, então **Individual** as mostra com o nome do primeiro personagem. Enquanto o chat está em **Merged (narrator)**, ele mostra todas as respostas como do narrador, inclusive as que os personagens escreveram em **Individual**. Para corrigir uma única resposta, use [Change speaker](messages.md#change-who-said-a-message) (mudar quem fala).

Em Conversation, mudar para **Individual** mostra um aviso, **Individual replies can use many tokens**. Cada personagem que responde usa uma requisição separada ao modelo, e grupos grandes com Autonomous messaging consomem tokens rápido.

### Color dialogues (Roleplay, só no modo Merged)

**Color dialogues** (colorir os diálogos) vem desativada por padrão. Quando está ativada, as falas de cada personagem usam as cores próprias dele, da seção **Colors** (cores) do editor de personagem. Em um grupo de Conversation, as falas são coloridas automaticamente por quem fala, e não existe botão liga/desliga.

<a id="response-order-individual-only"></a>

### Response order (só no modo Individual)

Com **Mode** em **Individual**, aparece **Response order** (ordem de resposta). **Sequential** (sequencial) é o padrão.

| Ordem | O que acontece |
|---|---|
| **Sequential** | Os personagens respondem cada um na sua vez, na ordem da lista **Characters**. Em Conversation, os personagens offline são pulados. |
| **Smart** | Uma chamada curta e oculta ao modelo escolhe quem responde em seguida, em geral um personagem. Uma menção `@Alice` na sua mensagem prevalece sobre a escolha. Em Conversation, ela usa a conversa, o status da agenda e a loquacidade. |
| **Manual** | Ninguém responde por conta própria. Em Roleplay, use o seletor **Trigger response** (acionar resposta). Em Conversation, mencione um ou mais personagens com `@mention` ou use o seletor. |

Na ordem **Smart**, o modelo pode enfileirar vários personagens. Só o primeiro responde na hora. Use o seletor **Trigger response**, ou envie uma mensagem vazia, para gerar o próximo personagem da fila.

Se você escolheu um [modelo de decisão](../connections/decision-models.md), pode ativar abaixo dele **Also use it to pick who speaks when Response order is Smart** (usar também para escolher quem fala na ordem Smart). A ordem Smart passa a pedir uma pontuação de sim ou não para cada candidato.

- As perguntas compartilham as últimas cinco mensagens e uma lista com o nome, o status, a atividade, a loquacidade e um trecho curto da personalidade de cada candidato. Um serviço hospedado também recebe essa lista. Veja [O que o modelo vê](../connections/decision-models.md#what-the-model-sees).
- A velocidade e o custo dependem do modelo e do número de candidatos.
- Em Roleplay, Marinara escolhe quem tem maior probabilidade de falar. Em Conversation, todos que têm motivo respondem, começando pelos mais prováveis. O personagem que acabou de falar espera se outro tiver motivo para responder.
- Se o modelo de decisão não der resposta, a ordem Smart faz a chamada de costume ao modelo.

No modo **Individual** de Roleplay com a ordem **Smart** ou **Manual**, a primeira opção do seletor é **Smart**, marcada com um ícone de pessoas. Ela pede ao modelo que escolha quem fala a seguir só naquela resposta. A ordem salva continua a mesma.

### Acione uma resposta à mão

Use o seletor **Trigger response** para escolher quem fala. No computador e no celular, ele é um botão ao lado de **Send** (enviar), identificado como **Trigger character response**. Para indicar quem fala pelo texto, digite `@` e o nome do personagem. Uma lista de sugestões aparece.

<a id="more-individual-settings"></a>

### Mais configurações do modo Individual

- **Add turn to prompt** (acrescentar o turno ao prompt) vem ativado por padrão. Ele acrescenta uma instrução curta dizendo qual personagem deve responder.
- **Name prefix history** (só em Roleplay) vem desativado por padrão. Ele muda a forma como as mensagens antigas recebem o nome de quem falou. Deixe desativado, a não ser que algum personagem viva confundindo quem disse o quê.
- **Others' public faces** (faces públicas dos demais personagens). A opção (somente Roleplay) vem desativada. Cada personagem recebe só o próprio card, então só conhece os outros pelo que acontece no chat. Ative-a para acrescentar o texto **Public face** dos outros personagens ativos a cada turno: o que qualquer pessoa na cena poderia saber sobre eles, sem os segredos. Personagens inativos ou com Public face vazio ficam de fora. Marinara adiciona esses textos logo depois da primeira mensagem de sistema. Se o seu preset tiver um marcador **Others' public faces**, eles são adicionados onde o marcador estiver. Para preencher o campo, veja [Personalidade e história](../characters/creating-and-editing-characters.md#personality--story). Para o marcador, veja [Editor de presets e gerenciador de prompts](../prompts/presets.md).

No modo Individual de Roleplay, o turno de cada personagem envia só o próprio card de personagem, com o Example dialogue, o Depth prompt e o Post-history instructions dele. As entradas de lorebook que se aplicam a esse personagem, a Author's Note (nota do autor) e as seções do preset ficam inteiras, mesmo quando descrevem outro personagem, então use-as para o que todos os personagens devem saber. Para dar aos personagens o card de outro membro, coloque a macro de ID do card desse membro em uma seção do preset. Isso exige um chat com preset de prompt. Veja [Cite outro card pelo ID](../prompts/macros.md#reference-another-card-by-its-id).

No modo Individual de Conversation, cada turno também deixa de fora o texto marcado como de outro personagem, como uma entrada de lorebook envolvida em tags `<Bob>`, e cópias do texto do card de outro personagem.

### Chat scenario override (Roleplay)

**Chat scenario override** (cenário próprio do chat) dá a todo o grupo um cenário compartilhado. O texto da caixa substitui o cenário próprio de cada personagem no prompt. Uma caixa vazia deixa cada cenário como está. Não existe botão de ativar e desativar. Para editar em uma janela maior, clique no ícone de expandir (**Expand editor**, com o título **Chat scenario override**). Esse texto se aplica apenas a este chat e não é salvo nos perfis de configurações.

Um chat de Roleplay com um só personagem tem a mesma caixa em **Chat settings → Chat scenario override**. Use-a quando quiser o mesmo personagem em outra situação sem mudar o card.

### Character exchanges (Conversation)

Em um chat em grupo de Conversation, **Character exchanges** (trocas entre personagens, em **Chat settings → Autonomous messaging**) permite que os personagens conversem entre si, e não só com você. A opção vem desativada por padrão. Veja [Permitir que os personagens do grupo conversem entre si](../conversation/schedules.md#let-group-characters-talk-to-each-other).

## Configurações e padrões

| Configuração | Onde | Padrão |
|---|---|---|
| **Mode** | seção Group chat | **Merged (narrator)** em Roleplay, **Grouped** em Conversation |
| **Color dialogues** | Roleplay, Merged | Desligado |
| **Automate active characters** | Roleplay, Merged | Desligado |
| **Response order** | Individual | Sequential |
| **Add turn to prompt** | Individual | Ligado |
| **Name prefix history** | Roleplay, Individual | Desligado |
| **Others' public faces** | Roleplay, Individual | Desativado |
| **Chat scenario override** | Roleplay | Vazio |
| **Character exchanges** | Conversation, Autonomous messaging | Desligado |

Os perfis de configurações salvam essas configurações, exceto **Chat scenario override** e os alfinetes da automação. Veja [Perfis de configurações](settings-profiles.md).

## Referência

<a id="automate-active-characters-roleplay-merged-only"></a>

<a id="automate-active-characters-merged-only"></a>

### Automate active characters (só no modo Merged)

No modo Merged, o card de todo personagem ativo está no prompt a cada resposta. Em Roleplay, **Automate active characters** (automatizar personagens ativos) pode ativar e desativar os cards por você, para que um elenco grande não encha o contexto. Ela tem três opções e vem em **Off** por padrão.

| Opção | O que faz |
|---|---|
| **Off** | Você escolhe quem está ativo com os botões de olho. |
| **Decision model** | Antes de cada resposta, o seu [modelo de decisão](../connections/decision-models.md) responde a uma pergunta de sim ou não por personagem: esse personagem está na cena que a resposta continua, ou está entrando nela? Um personagem que só é mencionado ou lembrado continua desativado. |
| **Character Tracker** | Os personagens presentes na última resposta, segundo o [Character Tracker](../agents/built-in-agents.md#character-tracker), definem quem está ativo. Isso não exige nenhuma chamada extra ao modelo, mas fica um turno atrasado: um personagem que entra na cena agora só é ativado na próxima resposta. |

Uma dica abaixo da configuração avisa quando algo está faltando: nenhum modelo de decisão escolhido, o Character Tracker desligado neste chat, ou um tracker que roda manualmente e só muda a lista depois que você o executa.

- **Alfinetes.** Com a automação ligada, cada linha de personagem mostra um alfinete à esquerda do olho. Clique nele para fixar o personagem como ele está agora, ativo ou desativado, e a automação não muda esse estado. Alternar um olho à mão também fixa esse personagem. Clique em um alfinete de novo para soltá-lo. Passar a automação para **Off** limpa todos os alfinetes.
- **O narrador continua ativo.** O narrador designado nunca é desativado.
- **Sem resposta, a lista fica como está.** No modo **Decision model**, se o modelo não der resposta, usa-se a última cena do Character Tracker, quando houver. Isso também vale para um modelo que pensa primeiro, a menos que **Also gate agents that run before the reply** (avaliar também os agentes que rodam antes da resposta) esteja ativada, e para um elenco grande demais para a entrada do modelo de decisão. Se nenhum dos dois der resposta, a lista continua como está.
- **Pelo menos um personagem continua ativo.** Um resultado que desativaria todo mundo não é aplicado.
- **Um agente Character activity tem prioridade.** Se o chat tem um agente personalizado com o tipo de resultado **Character activity**, esse agente controla quem está ativo.

O Character Tracker escreve o próprio nome para cada personagem. Marinara associa esse nome a um card pelo ID do card, depois pelo nome e depois por **Other names** (outros nomes) na seção **Basics** (básico) do card. Uma lista do tracker que não cita nenhum dos personagens do chat mantém a lista atual. A automação roda antes de toda resposta, swipe e regeneração, e pula **Continue** e o Impersonate. A configuração é salva nos perfis de configurações. Os alfinetes se aplicam apenas ao chat atual.

## Guias relacionados

- [Conversation mode: primeiros passos](../conversation/getting-started.md): mensagens autônomas e agendas.
- [Organizando a biblioteca de personagens](../characters/library-organization.md): criar as Folders das quais você acrescenta personagens.
- [Visão geral das configurações de chat](chat-settings.md): as seções **Characters** e **Group chat**.
- [Modelos de decisão](../connections/decision-models.md): o modelo por trás de **Automate active characters**.
