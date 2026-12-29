# Music DJ: Spotify, YouTube e músicas locais

O **Music DJ** (DJ de música) toca música de fundo que combina com a sua cena. Este guia mostra como conectar o Spotify, o YouTube ou os seus próprios arquivos de áudio, usar o player de música e usar música no Game mode e no Conversation.

O Music DJ toca músicas que já existem. Para que Marinara componha música e efeitos sonoros novos, veja [Gere música e efeitos sonoros](#generate-music-and-sound-effects).

## O que é o Music DJ

O **Music DJ** é um agente opcional para download. Um agente é um ajudante que roda em segundo plano em um chat. Depois de cada resposta, ele pode ler o clima da cena e tocar uma música que combine com ela.

Antes de começar: abra **Agents** (agentes), selecione **Agent organizer** (organizador de agentes) e instale o **Music DJ**. Ele vem desativado depois da instalação. Ative-o em um chat como qualquer outro agente. Ele funciona nos chats de Roleplay, no Game mode por um botão liga/desliga separado ([Music DJ no Game mode](#music-dj-in-game-mode)) e no Conversation pelo comando **Music** ([O comando Music do Conversation](#the-conversation-music-command)).

Ele toca música de três fontes. O agente opcional **Procedural Music** acrescenta uma quarta, **Procedural**, que compõe a própria música.

| Fonte | Conta necessária | Custo | Melhor para |
| --- | --- | --- | --- |
| **Spotify** | A sua própria conta do Spotify, e o Spotify Premium para tocar | Configuração gratuita, Premium para tocar | Músicas reais, com nome, nos seus próprios dispositivos |
| **YouTube** | Uma chave de API do Google, gratuita | Gratuito | Tocar música sem login e sem Premium |
| **Custom** | Nenhuma | Gratuito | Os seus próprios arquivos de áudio |

A fonte ativa aparece como um pequeno **Music player** (player de música) fixado na barra superior. No celular e em janelas estreitas, ele vira um pequeno widget redondo flutuante que você pode arrastar.

A configuração do Music DJ fica em um único lugar compartilhado. Abra o painel **Agents**, à direita, e depois **Music DJ**. Você também pode clicar no ícone de engrenagem do mini player (dica **Music DJ setup**).

### Escolha uma fonte de música

No editor do **Music DJ**, o campo **Music player** tem um botão para cada fonte: **Spotify**, **YouTube** e **Custom**. Uma linha abaixo deles mostra qual player está ativo, por exemplo "Visible player: Spotify. Saved provider: Spotify." Essa escolha vale para o aplicativo inteiro e não é salva por chat. A pasta de onde o **Custom** toca pode ser diferente para cada chat ou personagem: veja [Use uma pasta diferente para um chat ou personagem](#use-a-different-folder-for-a-chat-or-character).

## Configure o Spotify

O Spotify usa um aplicativo de desenvolvedor do Spotify, gratuito e criado por você. Você cola apenas um **Spotify Client ID**. Não há client secret.

1. No editor do **Music DJ**, localize **Spotify connection**.
2. Abra o **Spotify Developer Dashboard** pelo link que aparece no aplicativo.
3. Crie um aplicativo novo e selecione "Web API".
4. Nos Redirect URIs do aplicativo, adicione exatamente o endereço de redirecionamento que Marinara mostra na etapa 3 da caixa de configuração do aplicativo. O endereço de redirecionamento é para onde o Spotify envia você depois do login.
5. Copie o **Client ID** e cole em **Spotify Client ID**.
6. Salve o agente e clique em **Connect Spotify account**.

Abre-se uma janela de login e permissão do Spotify. Depois que você aprova, ela mostra uma página curta de sucesso e fecha. Marinara mostra uma marca verde **Connected to Spotify**. **Disconnect** remove a conexão salva.

> **Observação:** o Spotify Premium (o plano pago) é necessário para tocar, pausar, pular faixa e controlar o volume. Uma conta gratuita consegue se conectar. Os tokens são renovados automaticamente.

Se não funcionou: em outra máquina, a janela de login pode falhar (veja abaixo). Caso contrário, confira se o endereço de redirecionamento é exatamente igual.

### Dispositivos do Spotify

O Spotify toca por meio de um dispositivo, como o seu celular, o aplicativo do Spotify no computador ou um player dentro do aplicativo.

- No computador, clique no ícone de notebook do mini player (**Enable Marinara player** ou **Use Marinara player**) para transformar a aba do navegador em um dispositivo do Spotify chamado "Marinara Engine". O streaming na aba exige Premium.
- No celular, o player dá preferência ao dispositivo do Spotify do próprio aparelho, então a música é reproduzida no celular, e não em uma aba em segundo plano.
- Se um dispositivo não permite controle remoto de volume, o controle deslizante é substituído por **Use device volume**. Use os botões de volume do próprio dispositivo.

### Spotify em outra máquina

O Spotify só aceita endereços de redirecionamento seguros `https://` ou o endereço de loopback `http://127.0.0.1` (o mesmo computador). Se Marinara roda em outra máquina por `http` simples, a janela de login pode falhar. Há duas soluções:

- Durante a conexão, abra "Browser couldn't reach the callback?", abaixo de **Connect Spotify account**. Copie o endereço completo da janela que falhou, cole na caixa e clique em **Complete connection**.
- Ou defina um endereço de redirecionamento fixo como variável de ambiente (uma configuração do servidor lida na inicialização):

```text
SPOTIFY_REDIRECT_URI=https://your-address/api/spotify/callback
```

Veja a [Referência de configuração do servidor](../CONFIGURATION.md).

### Escolha onde o Spotify busca as músicas (Roleplay)

Quando o Music DJ roda em um chat de Roleplay, o cartão dele tem uma lista **Spotify source** (fonte do Spotify).

- **Liked Songs**: escolhe primeiro entre as faixas que você salvou.
- **Playlist**: fica dentro de uma playlist, escolhida na lista **Playlist**.
- **Artist**: busca em torno de um artista, digitado no campo **Artist**.
- **Any Spotify**: deixa o DJ usar a busca do Spotify quando uma busca combinar com a cena.

<a id="set-up-youtube"></a>

## Configure o YouTube

O modo YouTube precisa de uma chave gratuita da YouTube Data API. Uma chave de API é um código secreto que permite que Marinara use um serviço por você. Não é preciso fazer login no YouTube nem ter Premium.

1. No editor do **Music DJ**, localize **YouTube connection**.
2. Abra o **Google Cloud Console** pelo link do aplicativo e crie ou escolha um projeto.
3. Ative a **YouTube Data API v3**.
4. Vá em Credentials, Create credentials, API key.
5. Cole a chave em **YouTube Data API key**.
6. Clique em **Save key**. O botão passa a mostrar **Update key** e aparece uma marca verde "API key configured". **Remove** exclui a chave.

Deixe a chave sem restrição, ou restrinja apenas por API, à YouTube Data API v3. Não restrinja por referenciador HTTP. A busca roda no servidor, então um limite por referenciador a bloquearia. O aplicativo diz que a cota gratuita (cerca de 100 buscas por dia) é suficiente para um DJ pessoal. Esse número vem do texto do aplicativo e pode mudar. A sua chave fica no servidor, criptografada.

## Use os seus próprios arquivos de música

O modo Custom toca arquivos de áudio da máquina que roda Marinara. Os tipos compatíveis são `.mp3`, `.ogg`, `.wav`, `.flac`, `.m4a`, `.aac` e `.webm`.

No editor do **Music DJ**, localize **Custom music library**. Ele tem um único botão liga/desliga, **Use game assets music folder**.

- **Ativado**: o modo Custom lê os áudios que você enviou para o Game assets, a biblioteca de recursos do Marinara para o Game mode. Use **Game assets music folder** para escolher uma pasta. Digite `music` para a biblioteca inteira ou uma subpasta como `music/combat`. **Open folder** abre a pasta na máquina do servidor.
- **Desativado**: o modo Custom lê uma pasta do dispositivo do servidor. Use **Select folder** para abrir um seletor na máquina do servidor, ou cole o caminho em **Default music folder on this device** (pasta de música padrão neste dispositivo). Todo chat sem uma pasta própria usa essa pasta padrão.

Tocar a partir de uma pasta fora do Game assets exige acesso local no servidor. Salvar um caminho de pasta digitado exige o mesmo acesso que o seletor de pastas. De outro dispositivo, sem login nem segredo de administrador, os dois podem ficar bloqueados. Veja [Acesso remoto: login e lista de IPs permitidos](../REMOTE_ACCESS.md).

<a id="use-a-different-folder-for-a-chat-or-character"></a>

### Use uma pasta diferente para um chat ou personagem

Um chat ou um personagem pode ter uma pasta de música própria, para que cada história toque a sua própria trilha sonora. A pasta de um personagem toca em todos os chats em que ele é o único personagem.

1. Abra o chat e depois **Chat settings** (configurações do chat).
2. Nas configurações do **Music DJ**, com o player **Custom** selecionado, abra **Apply to** (aplicar a) e escolha onde a pasta fica salva.
3. Clique em **Choose folder** (escolher pasta), ou cole o caminho em **Music folder on this device** (pasta de música neste dispositivo).

| Apply to | Quais chats usam a pasta |
| --- | --- |
| **This chat** (este chat) | Só este chat. Uma ramificação começa com a mesma pasta e pode trocá-la. |
| O nome do personagem | Todos os chats em que esse personagem é o único personagem. Só aparece em um chat com apenas um personagem. |
| **All chats (default)** (todos os chats, padrão) | Todos os chats sem uma pasta própria. É a pasta padrão do editor do **Music DJ**. |

O Music DJ usa a primeira pasta que encontra: a pasta deste chat, depois a pasta do personagem, depois a padrão. Um chat em grupo nunca usa a pasta de um personagem. O Music DJ toca a partir da pasta de um chat ou de um personagem mesmo quando a fonte padrão é o Game assets.

Enquanto um chat toca a partir do Game assets (ele não tem uma pasta própria neste dispositivo), a opção **This chat** também mostra o campo **Game assets music folder** (pasta de música do Game assets). Digite uma subpasta do Game assets, como `music/combat`, para tocar essa subpasta só neste chat. Deixe o campo vazio para usar a pasta padrão.

**In use:** (em uso) mostra a pasta que este chat toca e de onde ela vem: **This chat**, **From** seguido do nome do personagem, ou **Default** (padrão).

- **Use default** (usar padrão) remove a pasta deste chat. O chat passa a tocar a pasta do personagem, ou a padrão.
- **Unlink from** (desvincular de) seguido do nome do personagem remove a pasta do personagem de todos os chats.

A mesma opção **Apply to** aparece quando você adiciona o Music DJ a um chat. A pasta própria de um chat fica fora das exportações de chat, dos perfis de configurações e dos arquivos do **Export profile** (exportar perfil). As exportações de agentes deixam de fora a pasta padrão e as pastas de personagem. Cada caminho aponta para arquivos neste servidor, então o caminho não funcionaria em outro servidor.

## Use o player de música

O **Music player** é uma pequena marca na barra superior no computador e um widget que você arrasta no celular. Para mostrar ou ocultar o player, abra **Settings → General → App behavior** (Configurações → Geral → Comportamento do aplicativo) e ative ou desative **Music player**. Ele vem ativado por padrão. Enquanto nem o Music DJ nem o Procedural Music está instalado, o botão fica desligado e o player, oculto.

Em um perfil novo, a fonte começa como **YouTube**. Troque-a pelo botão redondo de troca de fonte no player (dica "Switch to ... player"), pelos botões de **Music player** no editor ou pelas configurações de **Music DJ** de um chat.

O player mostra a capa ou miniatura da faixa, o título e o artista ou canal. Os controles dependem da fonte.

- **Spotify**: aleatório, **Previous**, tocar ou pausar, **Next**, repetir, volume com mudo, **DJ**, o botão de notebook **Marinara player** e a engrenagem **Music DJ setup**. Quando o Spotify não está conectado, o player mostra "Spotify not connected". Clique na engrenagem para conectá-lo.
- **YouTube**: tocar ou pausar, uma seta que abre um pequeno painel de vídeo em 16:9, **Stop** e volume com mudo.
- **Custom**: tocar ou pausar, **Stop** e volume com mudo.

Quando o aplicativo de Android ou de iPhone roda Marinara no próprio aparelho, o YouTube só toca enquanto você vê o player. O player abre abaixo da barra superior com a primeira música. Ele pausa quando algo o cobre, quando você sai do aplicativo ou quando clica em **Pause and hide video** (pausar e ocultar o vídeo), e continua quando você o vê de novo. O player do aplicativo de iPhone não tem controle de volume, porque o iOS não deixa o aplicativo mudar o volume do YouTube. Use os botões de volume do seu iPhone ou iPad.

## DJ Mari: montador de playlists com IA

O botão **DJ** no mini player do Spotify ("DJ Mari composes a playlist for you!") monta uma playlist temática. DJ Mari pede ao seu modelo de IA conectado que monte a playlist a partir da sua persona, do personagem que você mais usa e dos chats recentes de todas as conversas. Em seguida, adiciona as músicas encontradas a uma nova playlist do Spotify chamada "DJ Mari" mais a data de hoje e começa a tocar a playlist.

DJ Mari precisa de duas coisas.

- Um modelo atribuído ao agente **Music DJ**. Sem ele, aparece "Configure a model connection on the Music DJ agent before using DJ Mari." Veja [Conectando a um provedor de IA](../connections/connecting-to-a-provider.md).
- Pelo menos 25 músicas do Spotify encontradas. DJ Mari escolhe até 50 músicas. Com menos de 25 músicas encontradas, DJ Mari pede que você adicione mais Liked Songs e tente de novo.

Quando dá certo, você vê "DJ Mari playlist is ready" com um botão **Open playlist**.

<a id="music-dj-in-game-mode"></a>

## Music DJ no Game mode

O Game mode tem música de fundo própria, vinda do Game assets. Para usar o Music DJ no lugar dela, ative o botão liga/desliga **Music DJ** na configuração do Game ("Use the Music DJ for this game instead of local music assets"). Ele vem desativado por padrão. A configuração do Game pede só a **Music source** (fonte de música) do Spotify. As mesmas opções **Spotify**, **YouTube** e **Custom**, e os mesmos campos, que no Roleplay ficam no **Chat settings** do jogo, no cartão **Music DJ**.

Com o Spotify, depois de cada cena o servidor monta uma lista curta de músicas reais candidatas, tiradas da fonte escolhida, e a IA escolhe uma música dessa lista. Isso impede que a IA invente uma música. O Game mode toca uma música por vez, em loop. Para pedir uma nova escolha para a cena atual, abra **Game controls** (controles do jogo) e escolha **Retry Music DJ**. Veja [Os controles do jogo](../game/getting-started.md#the-games-controls).

<a id="the-conversation-music-command"></a>

## O comando Music do Conversation

No Conversation, não é possível adicionar o Music DJ como agente. Em vez disso, os personagens tocam músicas pelo comando **Music**.

1. Abra a seção **Commands** (comandos) do chat e ative o botão liga/desliga principal **Commands**.
2. Ative **Music** ("Let characters play songs through the active music player").

A partir daí, um personagem pode citar uma música para o Spotify, ou descrever uma faixa para o YouTube, e Marinara a toca pela fonte ativa. O Music DJ precisa estar instalado, mas nenhum chat precisa tê-lo ativado. O comando só precisa que o Spotify esteja conectado ou que uma chave do YouTube esteja salva. Se o Spotify não estiver conectado ou não tiver permissão de reprodução, um comando de música do Spotify não faz nada e não mostra erro.

<a id="generate-music-and-sound-effects"></a>

## Gere música e efeitos sonoros

Marinara também pode compor música instrumental e efeitos sonoros novos, sem o Music DJ. O Game mode e o Gacha Forge geram os dois, e os **Sound cues** (sinais sonoros) do Roleplay geram efeitos sonoros. Para isso, é preciso uma conta **Music & sound effects** (música e efeitos sonoros) da ElevenLabs, da SunoAPI ou do seu próprio servidor compatível. Para adicionar uma, abra **Connections → Add account** (Conexões → adicionar conta) e clique em **Music**. Veja [Como adicionar uma conta Music & sound effects](../connections/connecting-to-a-provider.md#adding-a-music--sound-effects-account) e [Efeitos sonoros e música gerados](../game/game-assets.md#generated-sound-effects-and-music).

<a id="game-music-and-sound-effects-on-a-compatible-audio-server"></a>

### Música e efeitos sonoros de Game em um servidor de áudio compatível

1. Em **Connections → Add account** (Conexões → Adicionar conta), clique em **Music** (música), depois em **Own music server** (servidor de música próprio). Digite o **Server address** (endereço do servidor) e a chave, depois clique em **Connect** (conectar). O editor de modelo da conta abre. Para mudar uma conta **Music & sound effects** existente, abra-a com **Edit model** (editar modelo) e escolha **Custom compatible server** (servidor compatível personalizado).
2. Confira o endereço e a chave e informe o modelo do seu servidor de música ou efeitos sonoros.
3. Defina **Generation API format** (formato da API de geração) e informe os caminhos de endpoint que seu servidor oferece. Um caminho vazio deixa esse recurso indisponível.
4. Ative **Music generation** (geração de música), **Sound-effect generation** (geração de efeitos sonoros) ou ambos.
5. Selecione esta conta na configuração do Game ou nas configurações de áudio do jogo. Mantenha a conta de fala selecionada separadamente nas configurações de voz da tarefa **Voice** (veja [Configuração de Text to speech (TTS)](tts-setup.md)).

Os caminhos de endpoint são adicionados ao Base URL da conta. Para `http://localhost:8002/v1`, use `chat/completions` para chegar a `/v1/chat/completions`. Os endpoints HTTP locais precisam de `TTS_LOCAL_URLS_ENABLED=true` no `.env`.

Dois formatos de API são aceitos:

- **Prompt JSON → MP3 audio** envia `{ "model": "your-model", "prompt": "the requested sound", "duration": 5, "response_format": "mp3" }` e espera bytes de MP3. A música de Game usa a duração da faixa de contexto (120 segundos por padrão). Os efeitos sonoros pedem 5 segundos. Para o NanoGPT, use o endereço `https://api.nano-gpt.com/api/v1` e o caminho de endpoint `audio/speech`. O NanoGPT recebe o prompt no campo que ele lê e não tem um campo para a duração, então o modelo dele, como `google/lyria-4`, escolhe quanto dura uma faixa.
- **Chat Completions → inline audio (ACE-Step compatible)** envia `model`, uma entrada de usuário em `messages`, `stream: false` e `audio_config` com `duration`, `instrumental: true` e `format: "mp3"`. Aceita MP3 embutido em `choices[0].message.audio`, seja um array de URLs de áudio do ACE-Step com uma URL de dados base64, seja um objeto com `data` em base64. Veja o [contrato de API compatível com ACE-Step](https://github.com/ace-step/ACE-Step-1.5/blob/main/docs/en/Openrouter_API_DOC.md). URLs remotas de resultado e APIs de tarefas assíncronas não são aceitas.

Ative só o que seu servidor implementa. Ter um endpoint de fala compatível com OpenAI não significa que ele aceite música ou efeitos sonoros. Um serviço como Infermatic precisa oferecer um desses formatos ou fornecer um adaptador. Para geração nativa do ElevenLabs ou do SunoAPI, use essa fonte em **Music & sound effects**. Veja [a referência de contas](../connections/providers-reference.md#music--sound-effects).

A música de contexto gerada é composta uma vez por área ou nível de encontro e reaproveitada. Efeitos sonoros repetidos usam o cache de áudio. Depois de um erro de geração, o áudio em cache continua disponível, e você pode tentar de novo.

## Solução de problemas

- **O mini player sumiu**: ative **Music player** em **Settings → General → App behavior**.
- **O Spotify não toca nada**: a reprodução exige o Spotify Premium e um dispositivo do Spotify ativo. Abra o aplicativo do Spotify para computador em um dispositivo, ou clique em **Enable Marinara player** no computador.
- **A janela de login do Spotify falha em outra máquina**: use a caixa de colar de "Browser couldn't reach the callback?", ou defina `SPOTIFY_REDIRECT_URI` no servidor.
- **A busca do YouTube falha**: confirme que a **YouTube Data API v3** está ativada no seu projeto e que a chave não está restrita por referenciador HTTP. Se você atingiu a cota diária, tente no dia seguinte ou use outra chave.
- **Com acesso remoto, a música em Custom não toca a partir de uma pasta do dispositivo, ou um caminho de pasta digitado não é salvo**: os dois exigem acesso local no servidor. Veja [Acesso remoto: login e lista de IPs permitidos](../REMOTE_ACCESS.md).
- **Um chat toca a pasta errada**: confira **In use:** nas configurações do **Music DJ** do chat. A pasta de **This chat** tem prioridade sobre a pasta do personagem, então clique em **Use default** para voltar a usar a pasta do personagem.
- **O comando de música de um personagem não faz nada no Conversation**: conecte o Spotify ou salve uma chave do YouTube, e confira se os botões **Commands** e **Music** estão ativados.

## Guias relacionados

- [Referência dos agentes para download](../agents/built-in-agents.md)
- [Agentes: ajudantes de IA para os seus chats](../agents/agents-overview.md)
- [Conectando a um provedor de IA](../connections/connecting-to-a-provider.md)
- [Recursos do jogo: música, som, sprites e planos de fundo](../game/game-assets.md)
- [Conversation mode: primeiros passos](../conversation/getting-started.md)
