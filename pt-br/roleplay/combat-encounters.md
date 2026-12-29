# Encontros de combate (Roleplay)

Um encontro de combate dá a uma cena de Roleplay uma tela de batalha por turnos, com barras de vida, listas de inimigos e da equipe, e um registro do combate. Ele é opcional. Um chat sem ele funciona como um Roleplay normal. O Game mode tem o próprio combate, separado: veja [De qual combate se trata?](../game/combat.md#which-combat-is-this).

## Ativar o combate

Um agente é um ajudante que roda junto com as respostas. O agente **Combat** acrescenta o recurso de batalha. Ele vem desativado por padrão, então você o ativa chat a chat.

Antes de começar: instale **Combat** em **Agents → Agent organizer**.

1. Abra o chat. Abra **Chat settings** (configurações do chat) pelo botão de controles deslizantes no chat.
2. Vá até **Agents**.
3. Ative a opção **Enable agents**, se ela estiver desativada.
4. Adicione o agente **Combat** pelas listas abaixo do botão liga/desliga.

Agora aparece o botão **Encounter** (espadas cruzadas) acima da caixa de mensagem. A dica dele diz **Start combat encounter**.

Se não funcionou: sem o botão, o agente **Combat** não está ativo neste chat. Para entender como os agentes funcionam, veja [Agentes: ajudantes de IA para os seus chats](../agents/agents-overview.md).

## Começar um encontro

1. Clique em **Encounter**. A caixa **Configure combat narrative** abre. Nessa caixa, você define o estilo de escrita que a IA usa.
2. Escolha o estilo de **Combat narration** (enquanto a luta acontece) e de **Summary narration** (o resumo escrito no chat quando ela termina). Os dois grupos têm as mesmas quatro configurações, listadas abaixo. Os padrões funcionam, então você pode clicar em **Begin combat** na hora.
3. Opcional: escolha um **Spellbook**. Um spellbook é um lorebook (um conjunto salvo de fatos do mundo) que lista as magias e habilidades disponíveis na luta. Deixe em **None** se você não usa um.
4. Clique em **Begin combat**. Clique em **Cancel** para fechar a caixa sem lutar.

Você vê "Initializing combat encounter..." enquanto a IA monta os inimigos, a sua equipe e os ataques e itens deles. Isso pode levar alguns segundos.

| Controle de estilo | Opções |
| --- | --- |
| Tempo verbal | **Present tense**, **Past tense** |
| Pessoa | **First person**, **Second person**, **Third person** |
| Narração | **Omniscient**: sabe de tudo. **Limited**: sabe o que um personagem sabe. |
| Ponto de vista | Um campo de texto para o personagem cujo ponto de vista a narração segue. Deixe em branco para um narrador neutro. |

## Jogar o seu turno

A tela **Combat encounter** tem quatro partes:

- **Enemies**: cartões com uma barra de vida e os efeitos de status.
- **Party**: o seu lado. O seu próprio personagem aparece marcado com **(you)**.
- **Combat log**: um registro de cada turno.
- **Your actions**: os seus botões.

No seu turno, escolha um ataque em **Attacks**, use um item em **Items** ou escreva uma ação livre em **Custom action** e envie, por exemplo "I kick sand into the guard's eyes".

Quando uma ação precisa de alvo, abre a caixa **Select target**. Escolha um inimigo ou aliado, ou **All enemies** para um ataque em área. As ações só de área pulam esta etapa.

Enquanto a IA resolve o turno, você vê "Processing action..." e os seus botões ficam travados. Eles destravam quando o turno termina.

Se não funcionou: se a IA devolver dados que o aplicativo não consegue ler, aparece a tela **Combat error**. Clique em **Close encounter** para sair da luta com segurança e depois comece uma nova.

## Encerrar um encontro

- **Conclude**, na barra superior, termina a luta antes da hora. Uma caixa pede confirmação e depois um resumo do combate é escrito no chat.
- O **X**, na barra superior, fecha e descarta a luta, depois de uma caixa de confirmação chamada **End combat**. Nenhum resumo é escrito.
- Quando um dos lados vence, uma faixa mostra **VICTORY**, **DEFEAT**, **FLED** ou **INTERRUPTED**. Um resumo é escrito no chat no seu estilo de **Summary narration**. Quando ele ficar pronto, clique em **Close combat window**.

Se o resumo falhar, o botão passa a mostrar **Close anyway**. Clique nele para voltar à cena sem resumo.

## Deixar os personagens começarem uma luta

Ative o comando **Combat** para deixar um personagem começar uma luta com `[combat]` quando a cena passa a ser um combate. Veja [Deixar os personagens começarem uma luta](commands.md#let-characters-start-a-fight).

## Diferenças em relação ao combate do Game mode

- Você começa um encontro de Roleplay com **Encounter**, ou um personagem começa um com o comando **Combat**. No Game mode, o Game Master começa o combate quando a história pede.
- O combate do Roleplay precisa do agente **Combat**. O combate do Game mode, não.
- Os dois sistemas usam telas de batalha diferentes.

## Guias relacionados

- [Roleplay mode: primeiros passos](getting-started.md)
- [Comandos de Roleplay](commands.md)
- [Agentes: ajudantes de IA para os seus chats](../agents/agents-overview.md)
- [Referência dos agentes para download](../agents/built-in-agents.md)
- [Game mode: combate](../game/combat.md)
