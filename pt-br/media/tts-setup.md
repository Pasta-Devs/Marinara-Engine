# Configuração de Text to Speech (TTS)

O Text to Speech (TTS), a conversão de texto em voz, lê em voz alta as mensagens do chat e a narração do jogo. Este guia mostra como ativá-lo, escolher um serviço de voz e as vozes, configurar a leitura automática e usar os controles de cada mensagem.

## Início rápido

1. Clique em **Connections** (Conexões) na barra superior e depois em **Add** (adicionar).
2. Clique no filtro de tipo **Voice** (voz), escolha um serviço e cole a chave em **API key** (chave de API). Clique em **Connect**.
3. Em **Found in … — use it for:**, marque **Voice** e clique em **Done**. Escolher um modelo para Voice ativa a conversão de texto em fala.
4. Clique na engrenagem ao lado de **Voice** na página **Jobs** (tarefas) e depois em **Preview** (ouvir) para escutar uma amostra. No chat, clique em **Speak** (falar) abaixo de uma mensagem.

## Ative o Text to Speech

Escolher um modelo para a tarefa **Voice** ativa a conversão de texto em fala. Isso exibe o botão **Speak** em cada mensagem e as opções de **Auto-play** (reprodução automática). Você ainda escolhe o que é lido e quando.

1. Clique em **Connections** na barra superior e depois em **All jobs** (todas as tarefas), abaixo de **Jobs**. Encontre **Voice**.
2. Clique na linha e escolha um modelo ou serviço de voz. A linha mostra sua escolha.
3. Clique na engrenagem da linha para abrir as configurações de voz. Se você ainda não tem uma conta de voz, clique em **Add** na linha ou adicione uma como no início rápido.
4. Para desativar a conversão de texto em fala, clique na linha e escolha **Turn voice off** (desativar voz). A linha mostra **Off** e nada é lido em voz alta.

Um serviço de voz produz o áudio. Marinara aceita estes serviços:

- **OpenAI-compatible**: a OpenAI, ou qualquer servidor que copie o formato de TTS da OpenAI. Esta é a opção padrão.
- **ElevenLabs**: o serviço de voz da ElevenLabs.
- **PocketTTS**: um servidor de voz gratuito que roda no seu próprio computador.
- **xAI Voice**: o serviço de voz da xAI.

A Marinara guarda a chave, o endereço, o modelo, as vozes e os parâmetros de cada serviço de voz separadamente. Ao trocar de serviço, recupera as configurações anteriores. Um serviço novo começa com os valores padrão.

As requisições passam pelo próprio servidor do Marinara. A sua chave de API é guardada criptografada no servidor. Depois que você a salva, o campo mostra pontinhos mascarados, e a chave real nunca volta para o seu navegador.

<a id="use-an-audio-connection"></a><a id="use-a-voice-model-from-an-account"></a>

### Usar um modelo de voz de uma conta

Se você já adicionou uma conta **Audio** (veja [Provedores de IA compatíveis](../connections/providers-reference.md#audio)), não precisa informar seus dados de novo. Os modelos de voz dela aparecem no seletor **Voice**.

1. Clique em **Voice** na página **Jobs** e escolha o modelo.
2. Clique na engrenagem da linha. Escolha as vozes e as outras configurações.

Marinara usa o endereço, a chave, o modelo e o **Request timeout (seconds)** (tempo limite da requisição em segundos) da conta, então as configurações de voz não mostram esses campos. A chave fica na conta, sem ser copiada para as configurações de voz ou enviada ao navegador. Mudanças na conta, como uma chave nova, valem na hora.

As vozes, a velocidade e as outras configurações de fala são salvas por conta. Duas contas do mesmo tipo não as compartilham. As configurações dos quatro serviços de voz comuns ficam como estavam.

Se a conta escolhida for excluída ou ficar inutilizável, a linha mostra **The voice account is missing** (a conta de voz está ausente). Nada é falado até você escolher outro modelo de voz. A Marinara nunca troca por conta própria.

## Defina o endereço, a chave e o modelo

A janela **Add account** só pede a chave ou o endereço. Para mudá-los depois, clique em **⋯** na conta em **Connections** e depois em **Edit account**. Pule esta parte se escolheu uma conta Audio, pois ela fornece esses dados.

1. Confira **Address** (endereço). Cada serviço preenche um padrão, conforme a tabela abaixo. Só mude para usar um proxy ou um servidor seu. Para **OpenAI-compatible**, o endereço pode ser o endereço `/v1` do servidor ou a URL completa de fala dele, terminada em `/audio/speech`.
2. Cole a chave em **API key**. Para manter uma chave existente, deixe os pontinhos mascarados. Para removê-la, limpe o campo.
3. Escolha o modelo ou digite outro ID que seu serviço aceite.

| serviço de voz | Address padrão | Modelo padrão | Voz padrão |
| --- | --- | --- | --- |
| OpenAI-compatible | `https://api.openai.com/v1` | `tts-1` | `alloy` |
| ElevenLabs | `https://api.elevenlabs.io` | `eleven_multilingual_v2` | nenhuma, você precisa escolher uma |
| PocketTTS | `http://localhost:8000` | `pocket-tts` | `alba` |
| xAI Voice | `https://api.x.ai/v1` | `grok-tts` | `eve` |

No **ElevenLabs**, a lista **Model** carrega os modelos de fala que a sua conta pode usar. Escolha um modelo de fala comum. Os IDs de modelo que contêm `ttv` são modelos de desenho de voz, que não conseguem ler texto. Se você escolher um deles, a reprodução falha com um erro pedindo que você use um modelo de fala.

### PocketTTS

O PocketTTS não vem embutido no Marinara. Instale [o servidor oficial do PocketTTS](https://github.com/kyutai-labs/pocket-tts) separadamente e inicie-o com `uvx pocket-tts serve`. Marinara não baixa nem gerencia esse programa. O servidor oficial usa `http://localhost:8000`. Mantenha esse valor em **Address**, a menos que você tenha mudado o host ou a porta. Marinara detecta a API multipart oficial `/tts`. As URLs personalizadas do [adaptador PocketTTS compatível com a OpenAI](https://github.com/teddybear082/pocket-tts-openai_streaming_server) continuam funcionando.

<a id="your-own-speech-server"></a>

### O seu próprio servidor de fala

Use o **Own speech server** (servidor de fala próprio) para um servidor de fala que você roda e que aceita o formato de fala da OpenAI, como Kokoro ou AllTalk. Marinara não instala nem inicia esse servidor.

1. Clique em **Connections** na barra superior e depois em **Add**.
2. Clique no filtro de tipo **Voice** e depois em **Own speech server**. Ele tem a etiqueta **Self-hosted** (auto-hospedado).
3. Digite o endereço em **Server address** (endereço do servidor). Ele pode ser o endereço `/v1` do servidor, como `http://localhost:8880/v1`, ou a URL completa de fala dele, terminada em `/audio/speech`.
4. Se o servidor precisar de uma chave, cole-a em **API key (optional)** (chave de API, opcional). Clique em **Connect**.
5. Em **Found in … — use it for:**, marque **Voice** e clique em **Done**.

Um endereço que termina em `/audio/speech` é usado para a fala do jeito que você digitou. Qualquer outro endereço ganha `/audio/speech` no fim do caminho. Uma query string, como `?api-version=2`, fica em todas as requisições. A lista de vozes e a lista de modelos vêm do mesmo servidor.

Se não funcionou: um erro que diz "TTS provider unreachable" quer dizer que Marinara não conseguiu alcançar o servidor. Confira se o servidor está rodando e se o **Server address** tem o host e a porta certos.

<a id="request-timeout"></a>

### Tempo limite da requisição

Ajuste **Request timeout (seconds)** em **More** (mais), na janela **Voice settings** (configurações de voz). Abra-a pela engrenagem ao lado de **Voice** na página **Jobs**. A Marinara espera até 60 segundos por fala. Um servidor local, especialmente em um notebook, pode precisar de mais tempo. O intervalo é de 10 a 3.600 segundos.

Uma conta Audio tem seu próprio **Request timeout (seconds)** abaixo de **Default voice** na janela **Edit model** e em **Voice settings**. Os chats que usam essa conta, inclusive quando selecionada para a tarefa **Voice**, usam esse limite. O limite em **Voice settings** vale para o áudio reproduzido nessa janela, inclusive **Preview**. Se uma fala exceder o limite, o erro informa quanto tempo a Marinara esperou e qual configuração ajustar.

## Escolha as vozes

Todos usam **Shared voice** até você atribuir uma voz própria a um personagem ou a uma persona. As duas opções ficam na seção **Who speaks** (quem fala) na janela **Voice settings**.

### Uma voz para todos

Escolha a voz em **Shared voice** (voz compartilhada). Para carregar a lista de vozes do serviço, clique em **Refresh voices from provider** (atualizar as vozes do provedor), o ícone de seta circular. Antes de você conectar, aparece uma lista curta embutida para o campo não ficar vazio. Se o serviço retornar um erro, o erro aparece, em vez de a lista de reserva ser apresentada como uma atualização bem-sucedida.

O servidor oficial do PocketTTS não tem um endpoint para listar vozes, então Marinara mostra as vozes embutidas dele e mantém um campo de texto ao lado da lista para outro nome embutido ou uma URL de voz compatível. Os servidores adaptadores compatíveis podem retornar a própria lista e aceitar IDs ou caminhos personalizados.

No **ElevenLabs**, você precisa escolher uma voz. Marinara carrega a biblioteca inteira da conta: as vozes pessoais, as do espaço de trabalho, as salvas e as padrão. O seletor tem uma caixa de busca e um contador das vozes carregadas. Ele começa em "Select an ElevenLabs voice", e a reprodução fica bloqueada até você escolher uma voz de verdade.

### Selecionada por personagem ou persona

1. Em **Character and persona voices** (vozes de personagens e personas), clique em **Add voice** (adicionar voz).
2. Escolha um personagem ou uma persona na lista da esquerda e uma voz na lista da direita.
3. Repita para cada um.

Você também pode escolher a voz de um personagem na aba **Voice** do **Character Editor**. A seleção altera a mesma linha. Enquanto os personagens compartilham uma voz, a aba mostra **All characters share one voice right now.** Clique em **Use a voice per character** e depois escolha a voz. **Open Text to Speech settings** abre **Voice settings**. **Refresh** em **Character and persona voices** recarrega a lista. Crie primeiro os seus personagens. Se não houver nenhum, o aplicativo pede que você adicione um personagem ou uma persona antes de atribuir vozes.

Um personagem sem voz própria usa a voz de um card com nome correspondente, como o original de uma cópia AU. Caso contrário, ele usa a voz compartilhada. Veja [Criando e editando personagens](../characters/creating-and-editing-characters.md).

Uma linha que começa com o nome de um personagem do chat ou da sua persona seguido de dois-pontos, como `Lilya: I was hoping you'd stop by!`, é lida com a voz desse personagem, e o nome e os dois-pontos não são lidos. O **Convo Display Name** de um personagem funciona do mesmo jeito.

### Voz do narrador

A narração é o texto que nenhum personagem em particular fala, como a descrição de uma cena ou as falas do mestre do jogo.

1. Em **Narrator voice** (voz do narrador), ative **Use separate narrator voice** (usar uma voz de narrador separada).
2. Deixe **Narrator source** (fonte do narrador) em **Same as character voices** (igual às vozes dos personagens) ou escolha outro modelo de voz para a narração.
3. Escolha uma voz.

Ela é usada quando quem fala em uma linha é Narrator, GM, Game Master ou System, nas mensagens de Roleplay e de Conversation, na narração que o **Roleplay speaker extractor** (identificação de falantes em Roleplay) separa do diálogo, e na narração do Game Mode sem um falante com nome. No ElevenLabs, escolha aqui uma voz de narrador. Se você deixar o campo vazio, a narração só recorre a outra voz quando existe uma voz global definida.

**Narrator source** lista os modelos de voz das suas contas Audio e os serviços de voz que o seletor **Voice** marca como **This device** (este dispositivo), como **Local PocketTTS** (PocketTTS local) e, depois que um modelo de voz embutido é baixado, **Built-in model (TTS)** (modelo embutido). A narração passa então a usar essa fonte e a voz que você escolher abaixo dela, enquanto personagens e personas continuam com o modelo de voz principal. Por exemplo, o modelo embutido pode ler a narração de graça enquanto o ElevenLabs lê os diálogos. Se você deixar a voz vazia, a narração usa a voz padrão dessa fonte. O ElevenLabs não tem uma própria, então, no ElevenLabs, escolha uma voz aqui ou defina **Default voice** no modelo dele. Sem nenhuma, a narração volta para o modelo das vozes dos personagens.

Se essa conta for excluída ou essa fonte deixar de ser oferecida, por exemplo depois que o modelo embutido for removido, a narração volta para o modelo das vozes dos personagens e para a voz do narrador. **Voice settings** avisa isso abaixo de **Narrator source** até você escolher outra fonte.

<a id="random-npc-voices-game-mode-only"></a>

### Vozes aleatórias para NPCs (só no Game Mode)

Este recurso dá vozes livres aos personagens secundários do jogo que o Game Mode acompanha. Ele não tem efeito no Roleplay nem no Conversation.

1. Em **Random NPC voices** (vozes aleatórias para NPCs), ative **Use default voices for random NPCs** (usar vozes padrão para NPCs aleatórios).
2. Marque vozes em **Male NPC defaults** e **Female NPC defaults**.

Um NPC (personagem não jogável) acompanhado que não tenha voz própria recebe uma escolha estável do conjunto correspondente e fica com ela durante a sessão. Um NPC com voz atribuída fica com essa voz. Os NPCs de gênero indefinido escolhem dos dois conjuntos. Se o aplicativo não encontrar vozes marcadas como masculinas ou femininas, cada conjunto usa a lista completa.

Para escolher por conta própria a voz de um NPC, use a linha dele no Adventure Journal. Veja [Vozes dos NPCs](../game/party-and-npcs.md#npc-voices).

## Formato do áudio e velocidade

**Audio format** (formato do áudio) é **MP3** (o padrão) ou **WAV**. Use WAV em servidores locais que não conseguem gerar MP3. O controle fica oculto no ElevenLabs, que sempre usa MP3. Ele aparece no xAI Voice, mas não tem efeito, porque a xAI sempre devolve MP3.

A faixa do controle deslizante **Speed** (velocidade) depende do Source:

| Source | Faixa |
| --- | --- |
| OpenAI-compatible | 0,25 a 4,0 vezes |
| PocketTTS | 0,25 a 4,0 nos adaptadores compatíveis. O servidor oficial controla a velocidade por conta própria. |
| ElevenLabs | 0,7 a 1,2 vezes |
| xAI Voice | 0,7 a 1,5 vezes |

Uma velocidade salva fora da faixa é ajustada para o valor permitido mais próximo. No ElevenLabs há mais dois controles: **Language** (forçar um idioma ou deixar em **Auto detect**) e **Stability** (de mais expressiva a mais constante).

## Auto-play

Cada opção de **Auto-play** lê um tipo de mensagem nova logo após a geração. Todas precisam de um modelo selecionado na tarefa **Voice**. Elas vêm desativadas.

- **Roleplay messages**: as novas respostas do Roleplay.
- **Conversation messages**: as novas respostas do Conversation.
- **Game narration**: a narração e as linhas de combate novas do Game Mode.
- **Progressive playback**: começa a tocar na hora a primeira linha de uma resposta com várias linhas, em vez de esperar a resposta inteira.
- **Only read dialogues**: lê apenas as falas entre aspas ou marcadas como fala e pula a narração comum.

A leitura automática acontece uma vez só, na resposta mais recente, quando ela termina. Ela não lê de novo as mensagens antigas quando você reabre ou rola um chat.

Em Roleplay, a preparação da voz começa assim que a resposta principal é salva. Se um agente ativo reescrever a resposta, como o Prose Guardian, Marinara espera pelo texto final.

### Sinais sonoros no Roleplay

Quando o Auto-play ou o **Speak** lê uma resposta de Roleplay, cada som dos **Sound Cues** (sinais sonoros) toca no ponto em que o personagem o escreveu, entre duas falas. Uma linha com um som no meio é lida em duas partes, com o som entre elas. A linha seguinte não espera o som terminar.

- Se um som ainda estiver sendo criado, a leitura espera por ele por até 20 segundos. Se a criação falhar, a leitura continua sem ele.
- Com **Only read dialogues** ativado, um som em um trecho de narração que não é lido toca antes da próxima fala.
- As respostas mais antigas não salvaram a posição dos sons, então o **Speak** as lê sem sons.

Quando nada lê a resposta, cada som toca assim que fica pronto.

### Filtros de texto e orientações de emoção

Esses filtros se aplicam à reprodução manual e à leitura automática, incluindo a narração do Game e a identificação de falantes em Roleplay. Os blocos de código, os emojis e os stickers são ignorados por padrão. Os outros dois começam desligados.

- **Skip text inside HTML and custom tags** (ignorar texto dentro de tags HTML e personalizadas): remove o texto contido nelas, como um bloco oculto `<simulation>...</simulation>`. As tags de falante usadas para escolher vozes ficam.
- **Skip fenced code blocks** (ignorar blocos de código delimitados).
- **Skip text inside square brackets** (ignorar texto entre colchetes).
- **Skip emojis and stickers** (ignorar emojis e stickers): deixa de fora emojis, atalhos de emoji como `:wave:` e stickers. Uma mensagem só com emojis ou stickers não é lida.

Ative **Roleplay speaker extractor** para ver **Enable emotion indicators** (ativar indicadores de emoção). Isso acrescenta orientações de voz sem mudar as palavras do diálogo. Com os indicadores de emoção ativados, o texto entre colchetes vai para o serviço de voz mesmo quando **Skip text inside square brackets** está ativado. Isso pode incluir notas. Para que as notas entre colchetes fiquem fora da fala, desative os indicadores de emoção e mantenha a opção de ignorar ativada. Orientações como `[Low, steady voice, restrained urgency]` ficam inteiras quando uma linha longa é dividida. As marcações conhecidas de falante e de cena continuam sendo removidas. O modelo de voz decide como usar cada orientação. Quando há um modelo selecionado na tarefa **Voice**, e **Game narration** e os indicadores de emoção ativados, os diálogos de cena, da equipe e de combate do Game também podem incluir orientações.

## Falar uma mensagem

Com um modelo selecionado na tarefa **Voice**, o botão **Speak** (ícone de microfone) aparece abaixo de cada mensagem de personagem ou do narrador.

- Clique em **Speak** para ler a mensagem. O botão mostra um estado de carregamento enquanto busca o áudio.
- Com **Roleplay speaker extractor** ativado, **Speak** em uma resposta de Roleplay primeiro usa a identificação de falantes para descobrir quem diz cada linha, a menos que o Auto-play já tenha feito isso. É uma requisição a mais, e o botão fica em estado de carregamento durante a espera.
- Clique de novo durante a reprodução para parar. A dica mostra **Stop speaking**.
- Uma mensagem sem texto legível, como uma que tenha só uma imagem, ou só emojis e stickers enquanto **Skip emojis and stickers** está ativado, mostra **No dialogue to speak** e fica desativada. Com **Roleplay speaker extractor** ativado, **Speak** continua habilitado em uma resposta de Roleplay só com emojis ou stickers, mas não lê nada.

Enquanto uma mensagem é falada, aparecem os botões **Pause speaking**, **Resume speaking** e **Restart speaking**. O botão com ícone de alto-falante abre o controle deslizante **Line volume** (volume da fala), de 0 a 100% (50 por padrão). Ele é separado do mixer do Game Mode e do volume da chamada no Conversation.

Se não funcionou, veja [Solução de problemas](#troubleshooting).

## Clipes em cache

Marinara salva o áudio gerado no seu navegador para não gerar a mesma fala duas vezes. A seção **Cached clips** (clipes em cache) na janela **Voice settings** mostra a quantidade e o tamanho total em tempo real. Clique em **Export cached TTS clips** (exportar os clipes de TTS em cache), o ícone de download, para salvar cada clipe do cache como um arquivo de áudio separado. O cache descarta os clipes mais antigos por conta própria. Não existe um botão de limpeza no aplicativo. Limpe os dados do navegador para esvaziá-lo.

## O TTS em cada modo de chat

- O **Roleplay** usa o botão liga/desliga **Roleplay messages** e os controles **Speak**. Veja [Roleplay Mode: primeiros passos](../roleplay/getting-started.md).
- O **Conversation** usa o botão **Conversation messages** e os mesmos controles. As chamadas de áudio são explicadas em [Chamadas de áudio e vídeo no Conversation](../conversation/calls.md).
- O **Game Mode** usa o botão **Game narration**. O mixer dele tem um canal **TTS** ao lado de **Master**, **Music**, **Sound Effects** e **Ambient**. Esse canal define o volume do áudio falado do jogo e começa em 100%. Veja [Os controles do jogo](../game/getting-started.md#the-games-controls).

### Nome fonético (pronúncia nas chamadas)

Se a voz pronunciar errado o nome de um personagem ou de uma persona, adicione um **Phonetic name** (nome fonético) e digite como ele deve soar. No **Character Editor**, ele fica na aba **Voice**. No **Persona Editor** (editor de persona), ele fica junto dos campos de informação básica. Ele só é usado nas chamadas de áudio e vídeo do Conversation. O **Speak**, a leitura automática e a narração do Game Mode o ignoram.

<a id="troubleshooting"></a>

## Solução de problemas

- **Nada é lido em voz alta**: verifique se **Voice**, na página **Jobs**, não aparece na parte **Off**. Depois confira a opção de **Auto-play** correspondente ou use **Speak** abaixo da mensagem.
- Se a linha mostrar **The voice account is missing**, escolha outro modelo de voz. Consulte [Como usar um modelo de voz de uma conta](#use-a-voice-model-from-an-account).
- Confira se há um modelo selecionado na linha **Voice** e se a chave é válida. Depois, clique em **Refresh voices from provider**. O servidor oficial do PocketTTS usa a lista embutida do Marinara. Para um adaptador compatível do PocketTTS, verifique se `<Base URL>/v1/voices` responde.
- **O ElevenLabs não fala**: escolha uma voz de verdade, e não o marcador "Select an ElevenLabs voice". Confira se **Model** é um modelo de fala, e não um modelo de desenho de voz com `ttv` no ID.
- **Uma fala para com "No audio after 60 s"**: o servidor de voz precisa de mais tempo. Aumente **Request timeout (seconds)** onde a mensagem indicar. Veja [Tempo limite da requisição](#request-timeout).
- **Um servidor próprio em um endereço local está bloqueado**: ative `TTS_LOCAL_URLS_ENABLED` no `.env`. Com isso, Marinara alcança um endereço local ou privado em servidores no formato ElevenLabs. O PocketTTS e os servidores compatíveis com OpenAI, como um **Own speech server**, não precisam disso. Veja [Referência de configuração do servidor](../CONFIGURATION.md).
- **Teste rápido**: clique em **Preview** na janela **Voice settings** para ouvir uma amostra curta com as opções atuais.

## Referência: música, efeitos sonoros e Gacha Forge

Estas seções são para configurações avançadas.

<a id="game-music-and-sound-effects-on-a-compatible-audio-server"></a>

### Música e efeitos sonoros de Game em um servidor de áudio compatível

1. Em **Connections → Add account**, clique em **Music** (música) e depois em **Own music server** (servidor de música próprio). Digite o **Server address** e a chave e clique em **Connect**. O editor de modelo da conta abre. Para alterar uma conta **Music & Sound Effects** (música e efeitos sonoros) que já existe, abra-a com **Edit model** e escolha **Custom compatible server** (servidor compatível personalizado).
2. Confira o endereço e a chave e informe o modelo do seu servidor de música ou de efeitos sonoros.
3. Defina **Generation API format** (formato da API de geração) e informe os caminhos dos endpoints que o seu servidor oferece. Um caminho vazio deixa essa função indisponível.
4. Ative **Music generation** (geração de música), **Sound-effect generation** (geração de efeitos sonoros) ou as duas opções.
5. Selecione essa conta ao configurar o jogo ou nas configurações de áudio do jogo. Configure a conta de fala separadamente na tarefa **Voice**.

Os caminhos dos endpoints são acrescentados à Base URL da conta. Para `http://localhost:8002/v1`, use `chat/completions` para acessar `/v1/chat/completions`. Endpoints HTTP locais exigem `TTS_LOCAL_URLS_ENABLED=true` no `.env`.

Há dois formatos de API com suporte:

- **Prompt JSON → MP3 audio** envia `{ "model": "your-model", "prompt": "the requested sound", "duration": 5, "response_format": "mp3" }` e espera bytes MP3. A música de Game usa a duração da faixa de contexto (120 segundos por padrão). Os efeitos sonoros pedem 5 segundos.
- **Chat Completions → inline audio (ACE-Step compatible)** envia `model`, uma entrada de usuário em `messages`, `stream: false` e `audio_config` com `duration`, `instrumental: true` e `format: "mp3"`. Ele aceita MP3 embutido em `choices[0].message.audio`: um array de URLs de áudio ACE-Step contendo uma URL de dados base64 ou um objeto com `data` em base64. Veja o [contrato de API compatível com ACE-Step](https://github.com/ace-step/ACE-Step-1.5/blob/main/docs/en/Openrouter_API_DOC.md). URLs remotas de resultado e APIs de tarefas assíncronas não têm suporte.

Ative apenas o que o seu servidor implementa. Um endpoint de fala compatível com OpenAI, sozinho, não significa suporte a música ou a efeitos sonoros. Um serviço como o Infermatic precisa oferecer um desses formatos ou fornecer um adaptador. O endpoint de música real dele não foi verificado aqui. Para geração nativa com ElevenLabs ou SunoAPI, use a fonte correspondente em **Music & Sound Effects**. Veja [a referência de contas](../connections/providers-reference.md#music--sound-effects).

A música de contexto gerada é composta uma vez por área ou nível de encontro e reutilizada. Efeitos sonoros repetidos usam o cache de áudio. Um erro de geração mantém o cache disponível para uma nova tentativa.

<a id="gacha-forge-dialogue-and-audio"></a>

### Diálogo e áudio do Gacha Forge

O Gacha Forge 1.11.0 ou mais recente usa a conta selecionada na tarefa **Voice** e suas atribuições de voz por personagem.

- Ative **Read character dialogue** (ler diálogos dos personagens) para ler os diálogos de personagens importados que tenham uma voz atribuída. Essa opção fica na etapa **Lore** (conhecimento do mundo) da configuração de um mundo novo, ou nas configurações de mundo do próprio Gacha Forge, para um mundo existente. Narração, pensamentos, unidades geradas sem um ID de personagem do Engine e personagens sem voz ficam em silêncio. Só o nome nunca faz um personagem usar a voz de outro.
- A conta Audio selecionada fica disponível quando a tarefa **Voice** está com uma opção diferente de **Off**.
- A música e os efeitos sonoros incluídos de Game não precisam de uma conta de geração. Para compor faixas novas, ative **Generate music and sound effects** (gerar música e efeitos sonoros) no Gacha Forge e escolha uma conta Music & Sound Effects em **Audio connection** (conexão de áudio). Esse seletor aparece quando a geração está ativada. As faixas da tela inicial, de combate, de chefe, de cenas de história e de histórias de personagens são geradas no primeiro uso e depois reutilizadas. Essas requisições usam a sua conta no serviço.
- O botão de silenciar no canto superior direito silencia música, diálogo e efeitos sonoros juntos. As configurações visuais do Gacha Forge têm controles de volume separados para os três, inclusive volume zero, além da pausa da reprodução automática (padrão de **3 segundos**, depois da revelação do texto e de qualquer diálogo falado). As escolhas continuam esperando pelo jogador. O diálogo falado é cancelado quando você sai de uma cena. Sair do mundo interrompe o áudio dele.

Atualize o pacote instalado do Gacha Forge e também o Engine para ter esses controles.

## Guias relacionados

- [Chamadas de áudio e vídeo no Conversation](../conversation/calls.md)
- [Sincronia labial com a conversão de texto em voz](../agents/avatars.md#lip-sync-with-text-to-speech), para avatares 2D e 3D
- [Roleplay Mode: primeiros passos](../roleplay/getting-started.md)
- [Game Mode: primeiros passos](../game/getting-started.md)
- [Provedores de IA compatíveis](../connections/providers-reference.md)
- [Criando e editando personagens](../characters/creating-and-editing-characters.md)
- [Referência de configuração do servidor](../CONFIGURATION.md)
