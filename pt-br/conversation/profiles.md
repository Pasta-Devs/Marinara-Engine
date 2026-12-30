# Perfis do Conversation mode (Display name, About me, Behavior)

Todo personagem e toda persona tem um pequeno perfil de aplicativo de chat para o Conversation mode: um nome de exibição e uma biografia "sobre mim". Os personagens também têm uma instrução de comportamento. Esses campos nunca são usados no Roleplay nem no Game mode.

Este não é um perfil de configurações (um conjunto salvo de opções de chat, veja [Perfis de configurações](../chats/settings-profiles.md)). Está começando no modo? Leia primeiro [Conversation mode: primeiros passos](getting-started.md). Uma persona é o cartão de personagem que representa você.

## Onde esses campos ficam

Os campos ficam na seção **Conversation** do editor.

1. Abra o personagem no **Character editor**, ou a persona no **Persona editor**. Para chegar lá, abra o painel **Personagens** ou **Personas** pela barra superior e clique no card (veja [Criando e editando personagens](../characters/creating-and-editing-characters.md) e [Personas de usuário](../characters/personas.md)).
2. Clique em **Conversation** no painel lateral do editor.

A seção tem **Convo display name** e **About me**. Em um personagem, ela também tem **Convo behavior** e **Weekly schedule** (com **Edit schedule** ou **Create schedule**, veja [agendas](schedules.md)). As orientações para as selfies do personagem ficam na seção **Images** (imagens), no campo **Selfie instructions** (instruções para selfies). Veja [Selfies](selfies.md).

## Defina um nome de exibição

**Convo display name** é o nome mostrado nos chats de Conversation. Deixe em branco para usar o nome do cartão. As mensagens existentes se atualizam na hora.

Os personagens também têm **Declare this name on the card in the prompt**. Quando ativada, o Marinara adiciona uma linha como "Conversation display name: X" ao texto do cartão no prompt (o texto que o Marinara envia ao modelo), para o modelo saber qual cartão usa qual nome. Ela precisa de um nome de exibição antes.

## Escreva um About me

**About me** é uma biografia curta. Pode ser uma ou duas linhas, um emoji ou uma piada, ou você pode deixá-la vazia. O Marinara adiciona ao prompt, a cada turno, o **About me** de todo personagem e persona presentes, para o modelo saber como cada um se apresenta. Isso acontece automaticamente.

Para preenchê-lo:

- Digite você mesmo. O botão de emoji na barra de ferramentas insere um emoji. **Revert** restaura o texto de antes da sua edição atual.
- Em um personagem salvo, clique no botão de varinha (**Generate about me from this card**). Se o campo já tiver texto, a varinha mantém os fatos e a direção dele. Para recuperar o texto anterior, clique em **Undo** (desfazer) na mensagem que aparece quando ela termina.
- Peça à **Professor Mari** na tela inicial, por exemplo `Write Luna's About Me as a cryptic one-line bio.` Ela lê o perfil salvo, escreve a biografia na voz dessa pessoa e a salva. Você pode manter ou restaurar a mudança dela no fluxo de revisão de sempre.

Em um card com [Player setup](../characters/interactive-onboarding.md#character-questions), **About me** e **Convo behavior** podem usar o `{{name}}` de uma pergunta do personagem, e assim cada chat usa a resposta do próprio jogador.

Se não funcionou: o botão de varinha não aparece em um cartão que ainda não foi salvo. Salve o cartão primeiro.

## Defina o Convo behavior

**Convo behavior** é uma instrução sobre como o personagem age no Conversation mode, por exemplo: manter as respostas curtas e em minúsculas e mandar mensagens como uma pessoa de verdade. Instruções pós-histórico são texto de prompt colocado depois do histórico recente do chat. Mantenha o padrão se você não escreve prompts personalizados. Use **Insertion** para escolher onde a instrução entra no prompt:

| Opção | Onde a instrução entra |
| --- | --- |
| **Constant — after the card** (padrão) | Sempre, logo depois do texto do cartão. |
| **Constant — before the card** | Sempre, logo antes do texto do cartão. |
| **Append to post-history** | No fim das instruções pós-histórico. |
| **Prepend to post-history** | No início das instruções pós-histórico. |
| **Replace post-history** | No lugar das instruções pós-histórico. |
| **Only where {{convo_behavior}} is placed** | Só onde você coloca a macro em um prompt personalizado. |

## Substituições de About me específicas de um chat

O **About me** do cartão é o padrão em todo lugar. Você pode definir uma biografia diferente só para um chat.

1. Em um chat de Conversation, clique no avatar ou no nome de um personagem ou persona. Um cartão de perfil se abre ao lado (pela parte de baixo, no celular).
2. Leia o cartão. Ele mostra o avatar, o nome e o **About me** atual. Um selo mostra **Default** ou **Chat-specific**. Os personagens também mostram **Online**, **Away**, **Busy** ou **Offline**.
3. Clique em **Edit**.
4. Digite a biografia para este chat. Um seletor de emojis com uma aba **Custom emojis** está disponível.
5. Clique em **Save**. Você vê "Chat-specific about me saved".

**Cancel** fecha o modo de edição sem salvar. **Revert** desfaz as mudanças não salvas. **Clear** remove uma substituição existente e volta ao padrão do cartão. Salvar uma biografia vazia também a limpa.

## Deixe um personagem mudar o próprio About me

Esta é uma opção avançada. Uma ferramenta chamada `update_about_me` permite que um personagem edite a própria biografia durante um chat. Ela vem desativada. Para usá-la, abra **Chat settings → Function calling**, ative **Enable tool use** e adicione a ferramenta `update_about_me`.

O personagem escolhe uma de duas opções:

- Public muda a biografia real, vista em todos os chats. Você a aprova primeiro.
- Chat muda uma biografia privada do chat atual.

## Macros para prompts personalizados

Você não precisa de macros para que os perfis cheguem ao modelo. Use-as só para colocar um valor em um ponto exato de um prompt personalizado. Cada uma fica vazia fora do Conversation mode. Veja [Macros](../prompts/macros.md).

| Macro | Valor |
| --- | --- |
| `{{convo_display}}` | O nome de exibição do personagem que responde. |
| `{{char_about}}` | O **About me** efetivo do personagem. |
| `{{persona_about}}` | O **About me** efetivo da persona. |
| `{{convo_behavior}}` | O **Convo behavior** do personagem. |

## Guias relacionados

- [Conversation mode: primeiros passos](getting-started.md)
- [Criando e editando personagens](../characters/creating-and-editing-characters.md)
- [Personas de usuário: criar e editar](../characters/personas.md)
- [Macros](../prompts/macros.md)
