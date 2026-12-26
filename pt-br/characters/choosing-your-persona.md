# Escolhendo a persona de um chat

Cada chat tem a sua própria persona, o card de personagem que representa você. Você pode escolhê-la em Chat Settings, ao criar o chat ou com um seletor rápido perto da caixa de mensagem.

Antes de começar: crie uma persona. Veja [Personas](personas.md).

A escolha vale apenas para aquele chat, então chats diferentes podem usar personas diferentes. Escolha **None** (nenhuma) para não usar persona. A IA então chama você de "User" e não recebe nenhum detalhe de persona. Isso vale para Conversation, Roleplay e Game Mode.

## Trocar rápido em um chat aberto

Este é o jeito mais rápido. No computador, o **Quick Persona Switcher** (troca rápida de persona) é o pequeno botão redondo de avatar perto da caixa de mensagem. A dica do botão mostra o nome da persona, ou **Quick Persona Switcher** quando nenhuma está definida. No menu aberto, a linha **None** mostra **No persona selected** (nenhuma persona selecionada).

1. Clique no botão de avatar. Abre um menu chamado **Personas**.
2. Clique em uma persona para trocar na hora, ou clique em **None** para não usar nenhuma persona.

As personas ficam agrupadas por pasta. As que não têm pasta aparecem em **Ungrouped** (sem grupo).

No celular, a troca de persona divide o mesmo menu com a troca de conexão. Toque na seta do **Quick Switcher** (troca rápida) perto da caixa de mensagem e abra a aba **Personas**. A aba **Connections** (Conexões) fica nesse mesmo menu.

Trocar de persona no meio de um chat não reescreve as mensagens anteriores. Cada mensagem já enviada mantém a persona usada no envio.

## Pelo Chat Settings

1. Abra **Chat Settings** (configurações do chat) pelo botão no canto superior direito do chat, a menos que você o tenha movido.
2. Localize a seção **Persona**. O texto de ajuda começa com "Your persona defines who you are in this chat."
3. Clique em **Choose Persona** (escolher a persona). O botão passa a mostrar **Change Persona** (trocar a persona) depois que uma persona é definida. Antes disso, a seção diz "No persona selected."
4. Pesquise no seletor (texto de exemplo **Search personas**) e clique em uma persona.

Para remover a persona, clique no X ao lado dela ou escolha **None** no seletor.

Se não funcionou: você só pode escolher personas que já criou. Crie uma primeiro ou use **Create your persona** (criar a sua persona) no seletor (veja [Player Setup](interactive-onboarding.md)).

No Game Mode, essa seção aparece como a sua equipe dentro do jogo, mas continua usando a etiqueta **Persona**.

<a id="color-your-name-in-messages"></a>

### Dê cor ao nome nas mensagens

Em um chat de Roleplay, a seção **Persona** tem a opção **Color Persona Name in Text** (colorir o nome da persona no texto). Ela aplica a cor do nome da persona ao nome, ao nome de exibição em Conversation e aos **Other names** (outros nomes) nas mensagens. Até você mudar a opção, ela segue **Color Character Names in Text** (colorir os nomes dos personagens no texto) na seção **Characters** (personagens). Um personagem com o mesmo nome mantém a própria cor. Para ver o efeito, defina a cor do nome da persona na seção **Colors** (cores) do Persona Editor.

<a id="send-only-your-public-face"></a>

### Envie só a sua face pública

Em um chat de Roleplay, a seção **Persona** também tem a opção **Send Public Face** (enviar face pública). Ative-a para esconder os segredos da sua persona dos personagens: cada resposta passa a receber o nome e o **Public Face** (face pública) da sua persona no lugar de **Description**, **Personality**, **Backstory**, **Appearance**, **Scenario** e **Example Dialogue**. Os seus atributos de RPG continuam sendo enviados. A opção vem desativada por padrão e é definida em cada chat.

- Uma persona com o **Public Face** vazio é enviada completa.
- O Impersonate continua lendo a sua persona completa, porque ali o modelo escreve como você.
- Os agentes seguem a própria fonte **Persona**. Veja [Outras configurações](../agents/custom-agents.md#other-settings).
- Macros como `{{persona}}` ou `{{personaBackstory}}` em um preset ainda enviam o conteúdo que indicam. A opção muda o marcador **Persona** do preset. Veja [Presets](../prompts/presets.md).

Veja [Personalidade e história](personas.md#personality--story) para saber o que escrever em **Public Face**.

## Na criação de um chat

O assistente de configuração New Chat tem o campo **Your Persona** (a sua persona). Ele usa o mesmo seletor com busca e a opção **None**. No assistente de configuração New Game Setup, o campo se chama **Player's Persona** (persona do jogador), e o chat mantém essa escolha.

Em um chat de Roleplay ou Conversation, o seletor também pode oferecer **Create your persona**, que faz as perguntas do card de personagem e monta uma persona. Veja [Player Setup](interactive-onboarding.md).

## Jogar como um personagem

Para usar um card de personagem como a sua identidade, ative **Show characters in Persona pickers** (mostrar personagens nos seletores de persona) em **Settings → Advanced → Message Tools** (Configurações → Avançado → Ferramentas de mensagem). Os seletores passam a mostrar um grupo **Play as a character** (jogar como um personagem) que lista os seus personagens.

## Guias relacionados

- [Personas](personas.md)
- [Player Setup](interactive-onboarding.md)
- [Visão geral do painel Chat Settings](../chats/chat-settings.md)
