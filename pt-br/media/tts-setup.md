# Configuração de Text to speech (TTS)

O Text to speech (TTS), a conversão de texto em voz, lê em voz alta as mensagens do chat e a narração do jogo. Este guia mostra como ativá-lo, escolher um serviço de voz e as vozes, configurar a leitura automática e usar os controles de cada mensagem.

## Início rápido

1. Clique em **Connections** na barra superior e depois em **Add**.
2. Clique no filtro de tipo **Voice** (voz), escolha um serviço e cole a chave em **API key** (chave de API). Clique em **Connect**.
3. Em **Found in … — use it for:**, marque **Voice** e clique em **Done**. Escolher um modelo para Voice ativa a conversão de texto em fala.
4. Clique no ícone de controles deslizantes ao lado de **Voice** na aba **Jobs** (tarefas) e depois em **Preview** (ouvir) para escutar uma amostra. No chat, clique em **More actions** (mais ações) abaixo de uma mensagem e depois em **Speak** (falar).

## Ative o Text to speech

Escolher um modelo para a tarefa **Voice** ativa a conversão de texto em fala. Ativar essa função não faz Marinara ler nada em voz alta por conta própria. Isso adiciona **Speak** a **More actions** em cada mensagem e exibe as opções de **Auto-play** (reprodução automática). Você ainda escolhe o que é lido e quando.

1. Clique em **Connections** na barra superior e abra a aba **Jobs** (tarefas). Encontre **Voice**.
2. Clique na linha e escolha um modelo ou serviço de voz. A linha mostra sua escolha.
3. Clique no ícone de controles deslizantes da linha para abrir as configurações de voz. Se você ainda não tem uma conta de voz, clique em **Add** na linha ou adicione uma como no início rápido.
4. Para desativar a conversão de texto em fala, clique na linha e escolha **Turn voice off** (desativar voz). A linha mostra **Off** e nada é lido em voz alta.

Um serviço de voz produz o áudio. Marinara aceita estes serviços:

- **OpenAI-compatible**: qualquer servidor que copie o formato de TTS da OpenAI, ou a própria OpenAI até 6 de janeiro de 2027.
- **OpenRouter**, **Mistral** e **NanoGPT**: uma conta que você já usa para o chat também pode falar. As vozes dependem do serviço e do modelo.
- **ElevenLabs**: o serviço de voz da ElevenLabs.
- **PocketTTS**: um servidor de voz gratuito que roda no seu próprio computador.
- **xAI Voice**: o serviço de voz da xAI.
- **Built-in model (TTS)** (modelo embutido): um modelo de voz gratuito que Marinara baixa e roda por conta própria, em um computador que consiga rodá-lo.

Marinara salva separadamente as vozes, a velocidade e as outras configurações de fala de cada conta, e também as de **Local PocketTTS** (PocketTTS local) e **Built-in model (TTS)**, que não precisam de conta. Ao voltar para um deles, a configuração anterior é recuperada. Um serviço que você ainda não configurou começa com os valores padrão.

As requisições passam pelo próprio servidor do Marinara. A sua chave de API é guardada criptografada no servidor. Depois que você a salva, o campo mostra só os quatro últimos caracteres, e a chave completa nunca volta para o seu navegador.

<a id="use-an-audio-connection"></a> <a id="use-a-voice-model-from-an-account"></a>

### Usar um modelo de voz de uma conta

Se você já adicionou uma conta com modelos de voz (veja [Provedores de IA compatíveis](../connections/providers-reference.md#audio)), não precisa informar seus dados de novo. Os modelos de voz dela aparecem no seletor **Voice**.

1. Clique em **Voice** na aba **Jobs** e escolha o modelo.
2. Clique no ícone de controles deslizantes da linha. Escolha as vozes e as outras configurações.

Marinara usa o endereço, a chave, o modelo e o **Request timeout (seconds)** (tempo limite da requisição em segundos) da conta, então as configurações de voz não mostram esses campos. A chave fica na conta, sem ser copiada para as configurações de voz ou enviada ao navegador. Mudanças na conta, como uma chave nova, valem na hora.

As vozes, a velocidade e as outras configurações de fala são salvas por conta. Duas contas do mesmo tipo não as compartilham.

Se a conta escolhida for excluída ou ficar inutilizável, a linha mostra **The voice account is missing** (a conta de voz está ausente). Nada é falado até você escolher outro modelo de voz. A Marinara nunca troca por conta própria.

<a id="set-the-address-key-and-model"></a>

## Defina o endereço, a chave e o modelo

A janela **Add account** só pede a chave ou o endereço. Para mudá-los depois, clique em **⋯** na conta em **Connections** e depois em **Edit account**.

1. Confira **Address** (endereço). Nos serviços com endereço fixo, ele fica em **More options** (mais opções). Cada serviço preenche um padrão, conforme a tabela abaixo. Só mude para usar um proxy ou um servidor seu. Para **OpenAI-compatible**, o endereço pode ser o endereço `/v1` do servidor ou a URL completa de fala dele, terminada em `/audio/speech`.
2. Confira **API key**. Uma chave salva mostra os quatro últimos caracteres. Para mudá-la, clique em **Replace** (substituir) e cole a chave nova.
3. Escolha o modelo ou digite outro ID que seu serviço aceite.

| serviço de voz | Address padrão | Modelo padrão | Voz padrão |
| --- | --- | --- | --- |
| OpenAI-compatible | `https://api.openai.com/v1` | `tts-1` | `alloy` |
| ElevenLabs | `https://api.elevenlabs.io` | `eleven_multilingual_v2` | nenhuma, você precisa escolher uma |
| PocketTTS | `http://localhost:8000` | `pocket-tts` | `alba` |
| xAI Voice | `https://api.x.ai/v1` | `grok-tts` | `eve` |

> **Observação:** a OpenAI desativa `tts-1`, `tts-1-hd` e `gpt-4o-mini-tts` em 6 de janeiro de 2027 e não oferece nenhum outro modelo para esse formato. Se você usa a voz da própria OpenAI, escolha outro serviço de voz antes dessa data. O seu próprio servidor não é afetado e pode manter o nome `tts-1`. Veja [as datas de desativação informadas pela OpenAI](https://developers.openai.com/api/docs/deprecations).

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

Ajuste **Request timeout (seconds)** em **More** (mais), na janela **Voice settings** (configurações de voz). Abra-a pelo ícone de controles deslizantes ao lado de **Voice** na aba **Jobs**. A Marinara espera até 60 segundos por fala. Um servidor local, especialmente em um notebook, pode precisar de mais tempo. O intervalo é de 10 a 3.600 segundos.

Uma conta Audio tem seu próprio **Request timeout (seconds)** abaixo de **Default voice** na janela **Edit model** e em **Voice settings**. Os chats que usam essa conta, inclusive quando selecionada para a tarefa **Voice**, usam esse limite. O limite em **Voice settings** vale para o áudio reproduzido nessa janela, inclusive **Preview**. Se uma fala exceder o limite, o erro informa quanto tempo a Marinara esperou e qual configuração ajustar.

## Escolha as vozes

Todos usam **Shared voice** até você atribuir uma voz própria a um personagem ou a uma persona. As duas opções ficam na seção **Who speaks** (quem fala) na janela **Voice settings**.

<a id="one-voice-for-all"></a>

### Uma voz para todos

Escolha a voz em **Shared voice** (voz compartilhada). Para carregar a lista de vozes do serviço, clique em **Refresh voices from provider** (atualizar as vozes do provedor), o ícone de seta circular. Antes de você conectar, aparece uma lista curta embutida para o campo não ficar vazio. O ElevenLabs não tem lista embutida. Se o ElevenLabs, o NanoGPT, o OpenRouter ou a Mistral retornar um erro, Marinara mostra o erro.

Alguns modelos do OpenRouter, como o Fish S3 Pro, não listam nenhuma voz. Nesse caso, Marinara não envia nenhuma, e o modelo fala com a própria voz.

O servidor oficial do PocketTTS não tem um endpoint para listar vozes, então Marinara mostra as vozes embutidas dele e mantém um campo de texto ao lado da lista para outro nome embutido ou uma URL de voz compatível. Os servidores adaptadores compatíveis podem retornar a própria lista e aceitar IDs ou caminhos personalizados.

No **ElevenLabs**, você precisa escolher uma voz. Marinara carrega a biblioteca inteira da conta: as vozes pessoais, as do espaço de trabalho, as salvas e as padrão. O seletor tem uma caixa de busca e um contador das vozes carregadas. Ele começa em "Select an ElevenLabs voice", e a reprodução fica bloqueada até você escolher uma voz de verdade.

Se nenhuma voz do ElevenLabs carregar, cada seletor de voz mostra no lugar da lista um campo para um ID de voz. Isso acontece quando falta a chave de API, a requisição falha ou a conta não tem vozes. Um ID de voz é o código que o ElevenLabs dá a cada voz. Para encontrar um, abra **My Voices** (minhas vozes) no site do ElevenLabs, clique nos três pontos de uma voz e depois em **Copy voice ID** (copiar ID da voz).

> **Observação:** as vozes padrão (Default voices) do ElevenLabs param de funcionar em 31 de dezembro de 2026. Se você salvou uma delas, escolha outra voz antes dessa data. Marinara não altera as vozes salvas. O ElevenLabs lista as vozes padrão e os substitutos sugeridos em [What are Default voices?](https://elevenlabs.io/docs/help-center/product/voices/my-voices/what-are-default-voices).

### Selecionada por personagem ou persona

1. Em **Character and persona voices** (vozes de personagens e personas), clique em **Add voice** (adicionar voz).
2. Escolha um personagem ou uma persona na lista da esquerda e uma voz na lista da direita.
3. Repita para cada um.

Você também pode escolher a voz de um personagem na seção **Voice** do **Character editor**. Essa configuração altera a mesma entrada que **Voice settings**. Enquanto os personagens compartilham uma voz, a seção mostra **All characters share one voice right now.** Clique em **Use a voice per character** e depois escolha a voz. **Open Text to speech settings** abre **Voice settings**. **Refresh** em **Character and persona voices** recarrega a lista. Crie primeiro os seus personagens. Se não houver nenhum, o botão mostra **Create character** (criar personagem).

Um personagem sem voz própria usa a voz de um card com nome correspondente, como o original de uma cópia AU. Caso contrário, ele usa a voz compartilhada. Veja [Criando e editando personagens](../characters/creating-and-editing-characters.md).

Uma linha que começa com o nome de um personagem do chat ou da sua persona seguido de dois-pontos, como `Lilya: I was hoping you'd stop by!`, é lida com a voz desse personagem, e o nome e os dois-pontos não são lidos. O **Convo display name** de um personagem funciona do mesmo jeito.

### Voz do narrador

A narração é o texto que nenhum personagem em particular fala, como a descrição de uma cena ou as falas do mestre do jogo.

1. Em **Narrator voice** (voz do narrador), ative **Use separate narrator voice** (usar uma voz de narrador separada).
2. Deixe **Narrator source** (fonte do narrador) em **Same as character voices** (igual às vozes dos personagens) ou escolha outro modelo de voz para a narração.
3. Escolha uma voz.

Marinara usa a voz do narrador quando quem fala em uma linha é Narrator, GM, Game Master ou System, nas mensagens de Roleplay e de Conversation, na narração que o **Roleplay speaker extractor** (identificação de falantes em Roleplay) separa do diálogo, e na narração do Game mode sem um falante com nome. No ElevenLabs, escolha aqui uma voz de narrador. Se você deixar o campo vazio, a narração só recorre a outra voz quando existe uma voz global definida.

**Narrator source** lista os modelos de voz das suas contas Audio e os serviços de voz que o seletor **Voice** marca como **This device** (este dispositivo), como **Local PocketTTS** (PocketTTS local) e, depois que um modelo de voz embutido é baixado, **Built-in model (TTS)** (modelo embutido). A narração passa então a usar essa fonte e a voz que você escolher abaixo dela, enquanto personagens e personas continuam com o modelo de voz principal. Por exemplo, o modelo embutido pode ler a narração de graça enquanto o ElevenLabs lê os diálogos. Se você deixar a voz vazia, a narração usa a voz padrão dessa fonte. O ElevenLabs não tem uma própria, então, no ElevenLabs, escolha uma voz aqui ou defina **Default voice** no modelo dele. Sem nenhuma, a narração volta para o modelo das vozes dos personagens.

Se essa conta for excluída ou essa fonte deixar de ser oferecida, por exemplo depois que o modelo embutido for removido, a narração volta para o modelo das vozes dos personagens e para a voz do narrador. **Voice settings** avisa isso abaixo de **Narrator source** até você escolher outra fonte.

<a id="random-npc-voices"></a>

### Vozes aleatórias para NPCs

Essa configuração dá aos personagens secundários do jogo que o Game mode acompanha uma voz entre as que você marcar. Ela não tem efeito no Conversation. No Roleplay, só funciona com o **Roleplay speaker extractor** ativado, para falantes sem voz.

1. Em **Random NPC voices** (vozes aleatórias para NPCs), ative **Choose voices for random NPCs** (escolher vozes para NPCs aleatórios). Marinara marca as vozes que sabe serem masculinas ou femininas.
2. Em **Voices for male NPCs** (vozes para NPCs masculinos) e **Voices for female NPCs** (vozes para NPCs femininas), marque cada uma das suas vozes que os NPCs (personagens não jogáveis) podem usar. Se nenhuma voz do ElevenLabs carregar, digite ali um ID de voz e clique em **Add voice ID** (adicionar ID de voz).

Cada lista começa com as vozes que se sabe serem daquele gênero. As vozes de gênero desconhecido vêm depois e começam desmarcadas. As vozes que você clonou ou criou costumam estar entre elas. Você pode marcar uma voz dessas nas duas listas. Se nenhuma voz for identificada como sendo do gênero de uma lista, essa lista mostra todas as vozes, e todas começam marcadas.

Um NPC acompanhado que não tenha voz própria recebe uma escolha estável da lista correspondente e fica com ela durante a sessão. Um NPC com voz atribuída fica com essa voz. Os NPCs de gênero indefinido escolhem das duas listas.

Para escolher por conta própria a voz de um NPC, use a linha dele no Adventure journal. Veja [Vozes dos NPCs](../game/party-and-npcs.md#npc-voices).

## Formato do áudio e velocidade

**Audio format** (formato do áudio) é **MP3** (o padrão), **WAV** ou **PCM (converted to WAV for playback)** (convertido para WAV na reprodução). Use WAV ou PCM em servidores locais que não conseguem gerar MP3. O controle fica oculto no ElevenLabs, que sempre usa MP3. Ele aparece no xAI Voice, mas não tem efeito, porque a xAI sempre devolve MP3. Se um modelo do OpenRouter ou da Mistral não conseguir gerar o formato que você escolheu, Marinara pede um que ele consiga gerar.

A faixa do controle deslizante **Speed** (velocidade) depende do Source:

| Source | Faixa |
| --- | --- |
| OpenAI-compatible | 0,25 a 4,0 vezes |
| PocketTTS | 0,25 a 4,0 nos adaptadores compatíveis. O servidor oficial controla a velocidade por conta própria. |
| ElevenLabs | 0,7 a 1,2 vezes. Os modelos Eleven v3 e v4 não têm velocidade, então o controle deslizante fica desativado. |
| xAI Voice | 0,7 a 1,5 vezes |
| OpenRouter | Depende do modelo. Em um modelo sem velocidade, o controle deslizante não tem efeito. |
| Mistral | A Mistral não tem velocidade, então o controle deslizante não tem efeito. |

Uma velocidade salva fora da faixa é ajustada para o valor permitido mais próximo. No ElevenLabs há mais dois controles: **Language** (forçar um idioma ou deixar em **Auto detect**) e **Stability** (de mais expressiva a mais constante).

## Auto-play

Cada opção de **Auto-play** lê um tipo de mensagem nova logo após a geração. Todas precisam de um modelo selecionado na tarefa **Voice**. Elas vêm desativadas.

- **Roleplay messages**: as novas respostas do Roleplay.
- **Conversation messages**: as novas respostas do Conversation.
- **Game narration**: a narração e as linhas de combate novas do Game mode.
- **Progressive playback**: começa a tocar na hora a primeira linha de uma resposta com várias linhas, em vez de esperar a resposta inteira.
- **Only read dialogues**: lê apenas as falas entre aspas ou marcadas como fala e pula a narração comum.

A leitura automática acontece uma vez só, na resposta mais recente, quando ela termina. Ela não lê de novo as mensagens antigas quando você reabre ou rola um chat.

Em Roleplay, a preparação da voz começa assim que a resposta principal é salva. Se um agente ativo reescrever a resposta, como o Prose Guardian, Marinara espera pelo texto final.

### Sinais sonoros no Roleplay

Quando o Auto-play ou o **Speak** lê uma resposta de Roleplay, cada som dos **Sound cues** (sinais sonoros) toca no ponto em que o personagem o escreveu, entre duas falas. Uma linha com um som no meio é lida em duas partes, com o som entre elas. A linha seguinte não espera o som terminar.

- Se um som ainda estiver sendo gerado, a leitura espera até 20 segundos por ele. Se a geração do som falhar, a leitura continua sem ele.
- Com **Only read dialogues** ativado, um som em um trecho de narração que não é lido toca antes da próxima fala.
- As respostas mais antigas não salvaram a posição dos sons, então o **Speak** as lê sem sons.

Quando nada lê a resposta, cada som toca assim que fica pronto.

<a id="whispers-to-your-persona"></a>

### Sussurros para a sua persona

Quando o Auto-play ou o **Speak** lê uma resposta de Roleplay, um [sussurro](../roleplay/commands.md#whispers-and-secrets) para a sua persona é lido no ponto em que o personagem o escreveu, na voz do personagem que enviou a resposta. Uma resposta que é só um sussurro para a sua persona também é lida.

- A voz recebe a orientação de sussurrar. O resultado depende do modelo de voz, e alguns modelos ignoram essa orientação.
- Com **Only read dialogues** ativado, um sussurro sem aspas é lido por inteiro.
- O **Roleplay speaker extractor** não recebe o sussurro. Mesmo assim, o sussurro tem a própria linha em **Voice script & takes** (roteiro de voz e gravações), onde você pode editá-lo.
- Um sussurro para um personagem nunca é lido em voz alta, nem mesmo depois que você escolhe **Reveal a secret** (revelar um segredo).

### Filtros de texto e orientações de emoção

Esses filtros se aplicam à reprodução manual e à leitura automática, incluindo a narração do Game e a identificação de falantes em Roleplay. Os blocos de código, os emojis e os stickers são ignorados por padrão. Os outros dois começam desligados.

- **Skip text inside HTML and custom tags** (ignorar texto dentro de tags HTML e personalizadas): remove o texto contido nelas, como um bloco oculto `<simulation>...</simulation>`. As tags de falante usadas para escolher vozes ficam.
- **Skip fenced code blocks** (ignorar blocos de código delimitados).
- **Skip text inside square brackets** (ignorar texto entre colchetes).
- **Skip emojis and stickers** (ignorar emojis e stickers): deixa de fora emojis, atalhos de emoji como `:wave:` e stickers. Uma mensagem só com emojis ou stickers não é lida.

Ative **Roleplay speaker extractor** para ver **Enable emotion indicators** (ativar indicadores de emoção). Isso acrescenta orientações de voz sem mudar as palavras do diálogo. Com os indicadores de emoção ativados, o texto entre colchetes vai para o serviço de voz mesmo quando **Skip text inside square brackets** está ativado. Isso pode incluir notas. Para que as notas entre colchetes fiquem fora da fala, desative os indicadores de emoção e mantenha a opção de ignorar ativada. Orientações como `[Low, steady voice, restrained urgency]` ficam inteiras quando uma linha longa é dividida. As marcações conhecidas de falante e de cena continuam sendo removidas. O modelo de voz decide como usar cada orientação. Quando há um modelo selecionado na tarefa **Voice**, e **Game narration** e os indicadores de emoção ativados, os diálogos de cena, da equipe e de combate do Game também podem incluir orientações.

## Falar uma mensagem

Com um modelo selecionado na tarefa **Voice**, o botão **Speak** (ícone de alto-falante) aparece em **More actions**, em cada mensagem de personagem ou do narrador.

- Clique em **Speak** para ler a mensagem. O botão mostra um estado de carregamento enquanto busca o áudio.
- Com **Roleplay speaker extractor** ativado, **Speak** em uma resposta de Roleplay primeiro usa a identificação de falantes para descobrir quem diz cada linha, a menos que o Auto-play já tenha feito isso. É uma requisição a mais, e o botão fica em estado de carregamento durante a espera.
- Clique de novo durante a reprodução para parar. A dica mostra **Stop speaking**.
- Uma mensagem sem texto legível, como uma que tenha só uma imagem, ou só emojis e stickers enquanto **Skip emojis and stickers** está ativado, mostra **No dialogue to speak** e fica desativada. Com **Roleplay speaker extractor** ativado, **Speak** continua habilitado em uma resposta de Roleplay só com emojis ou stickers, mas não lê nada.

No Roleplay, **Voice controls** (controles de voz, o ícone de fones de ouvido), em **More actions**, tem mais botões. Enquanto uma mensagem é falada, ele mostra **Pause speaking**, **Resume speaking** e **Restart speaking**. Ali também fica o controle deslizante **Line volume** (volume da fala), de 0 a 100% (50 por padrão), que é separado do mixer do Game mode e do volume da chamada no Conversation.

Se não funcionou, veja [Solução de problemas](#troubleshooting).

## Clipes em cache

Marinara salva o áudio gerado no seu navegador para não gerar a mesma fala duas vezes. A seção **Cached clips** (clipes em cache) na janela **Voice settings** mostra a quantidade e o tamanho total em tempo real. Clique em **Export cached TTS clips** (exportar os clipes de TTS em cache), o ícone de download, para salvar cada clipe do cache como um arquivo de áudio separado. O cache descarta os clipes mais antigos por conta própria. No Roleplay, **Clear cached voice** (limpar a voz em cache), nos **Voice controls** de uma mensagem, exclui os clipes dessa mensagem. Nenhum botão limpa o cache inteiro. Para esvaziá-lo, limpe os dados do navegador.

## O TTS em cada modo de chat

- O **Roleplay** usa o botão liga/desliga **Roleplay messages** e os controles **Speak**. Veja [Roleplay mode: primeiros passos](../roleplay/getting-started.md).
- O **Conversation** usa o botão **Conversation messages** e **Speak**, sem **Voice controls**. As chamadas de áudio são explicadas em [Chamadas de áudio e vídeo no Conversation](../conversation/calls.md).
- O **Game mode** usa o botão **Game narration**. O mixer dele tem um canal **TTS** ao lado de **Master**, **Music**, **Sound effects** e **Ambient**. Esse canal define o volume do áudio falado do jogo e começa em 100%. Veja [Os controles do jogo](../game/getting-started.md#the-games-controls).

### Nome fonético (pronúncia nas chamadas)

Se a voz pronunciar errado o nome de um personagem ou de uma persona, adicione um **Phonetic name** (nome fonético) e digite como ele deve soar. No **Character editor**, ele fica na seção **Voice**. No **Persona editor** (editor de persona), ele fica junto dos campos de informação básica. O nome fonético só é falado nas chamadas de áudio e vídeo do Conversation e no **Preview** da seção **Voice**. O **Speak**, a leitura automática e a narração do Game mode o ignoram.

<a id="troubleshooting"></a>

## Solução de problemas

- **Nada é lido em voz alta**: verifique se **Voice**, na aba **Jobs**, não aparece na parte **Off**. Depois confira a opção de **Auto-play** correspondente ou use **Speak** abaixo da mensagem.
- Se a linha mostrar **The voice account is missing**, escolha outro modelo de voz. Consulte [Como usar um modelo de voz de uma conta](#use-a-voice-model-from-an-account).
- Confira se há um modelo selecionado na linha **Voice** e se a chave é válida. Depois, clique em **Refresh voices from provider**. O servidor oficial do PocketTTS usa a lista embutida do Marinara. Para um adaptador compatível do PocketTTS, verifique se `<Address>/v1/voices` responde. No ElevenLabs, você também pode digitar um ID de voz. Veja [Uma voz para todos](#one-voice-for-all).
- **O ElevenLabs não fala**: escolha uma voz de verdade, e não o marcador "Select an ElevenLabs voice". Confira se **Model** é um modelo de fala, e não um modelo de desenho de voz com `ttv` no ID.
- **Um erro diz que a voz do ElevenLabs não está mais disponível ou que o ID dela está errado**: o ElevenLabs não tem essa voz. Escolha outra voz ou confira o ID que você digitou.
- **Uma fala para com "No audio after 60 s"**: o servidor de voz precisa de mais tempo. Aumente **Request timeout (seconds)** no local indicado pela mensagem de erro. Veja [Tempo limite da requisição](#request-timeout).
- **Um servidor próprio em um endereço local está bloqueado**: ative `TTS_LOCAL_URLS_ENABLED` no `.env`. Com isso, Marinara alcança um endereço local ou privado em servidores no formato ElevenLabs. O PocketTTS e os servidores compatíveis com OpenAI, como um **Own speech server**, não precisam disso. Veja [Referência de configuração do servidor](../CONFIGURATION.md).
- **Teste rápido**: clique em **Preview** na janela **Voice settings** para ouvir uma amostra curta com as opções atuais.

<a id="reference-music-sound-effects-and-gacha-forge"></a>
<a id="game-music-and-sound-effects-on-a-compatible-audio-server"></a>

## Música e efeitos sonoros

A geração de música e efeitos sonoros usa uma conta **Music & sound effects** separada, e não a tarefa **Voice**. Para configurar uma, inclusive seu próprio servidor de áudio compatível, veja [Gerar música e efeitos sonoros](music.md#generate-music-and-sound-effects).

<a id="gacha-forge-dialogue-and-audio"></a>

### Diálogo e áudio do Gacha Forge

Gacha Forge usa a conta selecionada da tarefa **Voice** e suas atribuições de voz por personagem.

- Ative **Read character dialogue** (ler diálogos dos personagens) para ler os diálogos de personagens importados que tenham uma voz atribuída. Essa opção fica na etapa **Lore** (conhecimento do mundo) da configuração de um mundo novo, ou nas configurações de mundo do próprio Gacha Forge, para um mundo existente. Unidades geradas sem um ID de personagem do Engine, NPCs e personagens sem voz ficam em silêncio, a menos que você também ative **Voice other characters** (dar voz a outros personagens, desativado por padrão), ao lado dessa opção nas configurações do mundo. Ele usa as vozes de [Vozes aleatórias para NPCs](#random-npc-voices). Narração e pensamentos sempre ficam em silêncio. Gacha Forge nunca dá a uma unidade a voz de outro personagem só porque os nomes são iguais.
- A conta Audio selecionada fica disponível quando a tarefa **Voice** está com uma opção diferente de **Off**.
- A música e os efeitos sonoros incluídos de Game não precisam de uma conta de geração. Para compor faixas novas, ative **Generate music and sound effects** (gerar música e efeitos sonoros) no Gacha Forge e escolha uma conta Music & sound effects em **Audio connection** (conexão de áudio). Esse seletor aparece quando a geração está ativada. As faixas da tela inicial, de combate, de chefe, de cenas de história e de histórias de personagens são geradas no primeiro uso e depois reutilizadas. Essas requisições usam a sua conta no serviço. Veja [Gerar música e efeitos sonoros](music.md#generate-music-and-sound-effects).
- O botão de silenciar no canto superior direito silencia música, diálogo e efeitos sonoros juntos. As configurações visuais do Gacha Forge têm controles de volume separados para os três, inclusive volume zero, além da pausa da reprodução automática (padrão de **3 segundos**, depois da revelação do texto e de qualquer diálogo falado). As escolhas continuam esperando pelo jogador. O diálogo falado é cancelado quando você sai de uma cena. Sair do mundo interrompe o áudio dele.

## Guias relacionados

- [Chamadas de áudio e vídeo no Conversation](../conversation/calls.md)
- [Sincronia labial com a conversão de texto em voz](../agents/avatars.md#lip-sync-with-text-to-speech), para avatares 2D e 3D
- [Roleplay mode: primeiros passos](../roleplay/getting-started.md)
- [Game mode: primeiros passos](../game/getting-started.md)
- [Provedores de IA compatíveis](../connections/providers-reference.md)
- [Criando e editando personagens](../characters/creating-and-editing-characters.md)
- [Referência de configuração do servidor](../CONFIGURATION.md)
