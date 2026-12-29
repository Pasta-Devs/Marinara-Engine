# Cenas: criando uma ramificação do roleplay

Uma cena é um Roleplay curto que se ramifica de outro chat, geralmente um chat de Conversation. Use uma para um flashback, um encontro ou uma luta, sem perder o fio principal.

Cada cena é um chat de Roleplay próprio, com plano de fundo, personagens e mensagem de abertura próprios. Enquanto ela está aberta, o chat de Conversation original mostra um cartão com o texto **A scene is in progress** e um botão **Go to Scene** (ir para a cena).

Enquanto a cena roda, os personagens dela não respondem no chat de Conversation, e um aviso diz que eles estão em uma cena ativa. Para deixar que eles respondam ali mesmo assim, ative **Allow replies here** (permitir respostas aqui) no cartão. A opção fica desativada por padrão. Com ela ativada, os personagens da cena respondem quando você manda mensagem para eles, mas continuam sem enviar mensagens por conta própria.

## Começar uma cena

Antes de começar: abra um chat de Conversation que já tenha algumas mensagens. Veja [Conversation Mode: primeiros passos](../conversation/getting-started.md).

1. Na caixa de mensagem, digite `/scene` e uma descrição curta. `/rp` faz a mesma coisa. Por exemplo: `/scene we sneak into the old library at midnight`
2. Pressione <kbd>Enter</kbd>. A janela **Scene prompt setup** (preparação do prompt da cena) abre.
3. Se você vir **Scene persona** (persona da cena), escolha quem interpreta você. **Use the Conversation persona** (usar a persona da Conversation) mantém a persona da Conversation.
4. Se você vir **Scene characters** (personagens da cena), deixe **Let the scene planner choose characters** (deixar o planejador da cena escolher os personagens) ativado para que Marinara escolha. Ou desative a opção e escolha pelo menos um personagem.
5. Escolha um **Prompt preset** (preset de prompt). Deixe em **None** (nenhum) para usar o preset do seu [perfil de configurações](../chats/settings-profiles.md#choosing-the-default-profile) padrão de Roleplay. Marinara lembra a sua escolha para a próxima cena.
6. Em **POV**, escolha **First Person**, **Second Person** ou **Third Person**.
7. Em **Tense** (tempo verbal), escolha **Past**, **Present** ou **Future**.
8. Opcional: escreva observações em **Extra instructions** (instruções extras) para direcionar a cena.
9. Clique em **Plan scene** (planejar a cena).

A cena abre como um novo chat de Roleplay na sua lista de chats, com uma mensagem de abertura que apresenta a situação. Clique em **Cancel** (cancelar) na janela de preparação para parar sem criar uma cena.

`/scene` sozinho também funciona quando a conversa tem histórico suficiente. Se a conversa ainda não tiver mensagens, Marinara pede que você acrescente uma descrição ou converse um pouco antes.

Um personagem também pode pedir para começar uma cena. Um convite **Set up scene** (configurar cena) aparece ao lado da resposta dele. Clique nele para abrir **Scene prompt setup** e continue a partir da etapa 3. **Cancel** fecha a preparação, e o convite continua disponível, mesmo depois de recarregar.

Como a cena abre:

- Ela parte do seu perfil de configurações padrão de Roleplay, como qualquer novo chat de Roleplay. Um [perfil de configurações](../chats/settings-profiles.md) é um conjunto salvo de configurações do chat.
- Marinara publica primeiro até duas mensagens do narrador: uma nota curta sobre como jogar a cena e, depois, a descrição da cena. Se o plano da cena não tiver nota ou descrição, a mensagem correspondente é omitida.
- Com um personagem, a abertura é escrita na voz dele, com as falas entre aspas duplas, a menos que as suas instruções de escrita definam outro estilo.
- Em uma cena em grupo, a abertura segue o modo de grupo do perfil. **Merged (Narrator)** é o padrão: uma única resposta dá voz a todos os personagens. No modo **Individual**, o personagem que abre a cena a escreve. Veja [Chats em grupo](../chats/group-chats.md#choose-who-speaks).

## Usar a barra da cena

Dentro de uma cena, os botões de uma barra acima da caixa de mensagem controlam o que acontece com a cena. Os botões exibidos dependem de a cena ter começado em um chat de Conversation.

| Botão | O que faz |
| --- | --- |
| **Back to conversation** (voltar para a conversa) | Volta ao chat de Conversation que começou a cena. A cena continua aberta. Só aparece quando a cena começou em um chat de Conversation. |
| **End Scene** (encerrar a cena) | Salva um resumo e encerra a cena. Abre primeiro a janela **End Scene**. |
| **Discard** (descartar) | Exclui a cena e não salva nada. Clique em **Discard scene** (descartar a cena) para confirmar. |
| **Convert** (converter) | Transforma a cena em um Roleplay independente. Veja abaixo. |

Para encerrar a cena, clique em **End Scene** na janela **End Scene**. O botão mostra **Saving...** enquanto Marinara escreve um resumo curto na conversa como uma lembrança e, depois, leva você de volta para lá. **Cancel** mantém a cena aberta. **Discard** não guarda nada. Tanto encerrar quanto descartar tiram a cena da sua conversa.

## Mudar como o resumo da cena é escrito

O resumo segue o **Scene Summary Prompt** (prompt do resumo da cena): as instruções enviadas ao modelo depois das mensagens da cena. Por padrão, ele pede um resumo vívido, mas conciso, de no máximo 200 palavras. Essas configurações valem para todas as cenas e são separadas dos prompts do **Chat Summary** (resumo do chat) do Roleplay. Veja [Memory Recall e resumos do chat](../agents/memory.md#chat-summary-roleplay).

1. Na barra da cena, clique em **End Scene**.
2. Clique em **Save as template** (salvar como modelo), digite um nome e depois clique em **Save as template** na caixa que se abre. O padrão embutido não pode ser alterado, então você edita a sua própria cópia.
3. Edite o texto abaixo de **Scene Summary Prompt**. As mudanças são salvas quando você clica fora do campo.
4. Digite um número em **Maximum words** (máximo de palavras). `{{maxWords}}` nas instruções vira esse número.
5. Clique em **End Scene** para escrever o resumo agora, ou em **Cancel**. As suas configurações continuam salvas de qualquer jeito.

Para trocar de prompt, escolha um modelo salvo ou **Built-in default** (padrão embutido) na lista ao lado de **Scene Summary Prompt**. **Delete template** (excluir o modelo) remove o modelo selecionado. **Restore defaults** (restaurar os padrões) volta ao padrão embutido e a 200 palavras, e mantém os seus modelos.

## Clonar uma cena a partir de uma mensagem

Para copiar uma cena até uma mensagem e continuá-la separadamente, enquanto a original continua aberta:

1. Passe o mouse sobre a mensagem a partir da qual você quer criar a ramificação.
2. Clique na ação **Clone from here** (clonar a partir daqui) dessa mensagem.

Marinara cria um novo Roleplay independente com as mensagens até aquela, incluindo ela, mostra uma confirmação e o abre.

## Converter uma cena em Roleplay

Use **Convert** quando uma cena tiver virado uma história que você quer manter como um Roleplay normal.

1. Clique em **Convert** na barra da cena.
2. Leia **Convert this scene into a standalone roleplay?** Isso cria um novo chat de Roleplay a partir da cena e desvincula a cena original da conversa dela. Nenhum resumo da cena nem lembrança do personagem é escrito de volta.
3. Clique em **Convert**, ou em **Cancel** para não mudar nada.

Clonar mantém a cena original aberta. Converter, não.

## A classificação de conteúdo de uma cena

Quando Marinara planeja uma cena, ele a classifica como **SFW** ou **NSFW** de acordo com o assunto dela, e as regras de conteúdo da cena seguem essa classificação. Uma cena iniciada a partir de um chat de Game Mode segue o jogo: a classificação de conteúdo, as diretrizes da classificação, o nível de violência, o estilo da história e os limites de conteúdo dele. Veja [Estilo da história, violência e limites de conteúdo](../game/story-settings.md#story-style-violence-and-content-boundaries).

## Cenas e chats conectados

Uma cena é independente. Ela não puxa contexto de uma Conversation conectada, mesmo quando o chat de origem puxa, e ignora as observações curtas de direcionamento que uma conversa conectada pode enviar a um Roleplay vinculado. Para um vínculo contínuo de mão dupla entre uma conversa e um roleplay, use um chat conectado. Veja [Conectar uma Conversation a um Roleplay ou Game](../chats/connected-chats.md).

## Guias relacionados

- [Roleplay Mode: primeiros passos](getting-started.md)
- [Ramificações de chat](../chats/branches.md)
- [Conectar uma Conversation a um Roleplay ou Game](../chats/connected-chats.md)
