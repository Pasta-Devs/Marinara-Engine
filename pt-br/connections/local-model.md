# Como configurar o Built-in model

O **Built-in model** (modelo embutido) é um modelo de IA pequeno que Marinara baixa e executa no seu próprio computador. Ele não precisa de chave de API nem de conta online, e nada sai do seu computador.

Como é pequeno, ele serve para tarefas auxiliares em segundo plano: os agentes tracker (ajudantes que acompanham os detalhes da história), os efeitos de cena do Game mode, os embeddings de lorebook e as verificações de decisão. Ele é fraco demais para um bom roleplay ou para as edições da Professor Mari. Para isso, use uma conta mais forte. Veja [Conectando a um provedor de IA](connecting-to-a-provider.md).

Você o encontra na aba **Built-in** (embutidos) do painel **Connections** (Conexões), em **On this device** (neste dispositivo), junto com os outros modelos que Marinara pode executar ali: o **Built-in decision model** (modelo de decisão embutido), o **Built-in model (embeddings)** (modelo embutido: embeddings), uma voz embutida e o modelo de ditado. Se o **Built-in model** não aparece ali, a sua instalação é "Lite", uma versão enxuta que vem sem o runtime local.

## Como baixar o Built-in model

Antes de começar, confira se há espaço livre em disco e memória (RAM) suficientes para o modelo. Os tamanhos estão na tabela abaixo.

1. Clique em **Connections** na barra superior e depois na aba **Built-in**.
2. Clique em **Built-in model**. Ele mostra **Not downloaded**. A página dele abre.
3. Clique em **Runtime settings** (configurações do ambiente de execução). Abre uma janela com o título **Built-in model**.
4. Em **Which model?** (qual modelo?), escolha um modelo. **Gemma 4 E2B — Q8 (Best Quality)** vem marcado como **Recommended** (recomendado). Se o seu computador tem pouca memória, escolha **Q4_K_M**. Ele precisa de cerca de 3,4 GB de RAM em vez de 5,4 GB.
5. Clique no botão **Download**, embaixo. Ele mostra o tamanho do modelo, por exemplo **Download 5.0 GB**.
6. Espere. A janela mostra três etapas: **Install runtime**, **Download model** e **Start and test** (instalar o runtime, baixar o modelo, iniciar e testar). Um runtime é o programa que executa o modelo. Marinara instala o runtime primeiro quando ele não existe.
7. Quando a janela mostrar o nome do modelo com um ponto verde, clique em **Test** (testar). Uma caixa com o título **Local test message** mostra **Succeeded** e quanto tempo a resposta levou.
8. Clique em **Done** (concluir).

A linha **Built-in model** agora mostra o estado, como **Running**, e as tarefas que ele faz. Quando uma mensagem pedir, reinicie o Marinara por completo antes de usar o modelo.

Para baixar rapidamente sem a janela, clique em **Download** (baixar) na linha **Built-in model** ou em **Download now** (baixar agora) na página dele. Marinara baixa o preset menor (Q4_K_M ou MLX de 4 bits no Apple Silicon).

Se não funcionou:

- **Sidecar runtime install is disabled** (uma mensagem de erro). Instalar o runtime é uma ação protegida. Veja [Como liberar a instalação do runtime](#allow-runtime-installs).
- **Local runtime failed to start.** Veja [Solução de problemas](#troubleshooting).
- **Download failed.** A janela mostra o erro. Confira a sua conexão com a internet e o espaço livre em disco, depois clique de novo no botão de download.

Sem contas ainda, o painel **Connections** vazio pergunta **Where do your models come from?** (De onde vêm os seus modelos?). O botão **Built-in model** dele abre a mesma página.

### Presets prontos

A janela oferece dois presets prontos do Gemma 4 E2B, um modelo pequeno do Google. Os computadores com Apple Silicon recebem versões MLX em vez de arquivos GGUF. GGUF e MLX são dois formatos de arquivo para modelos locais. Os tamanhos abaixo são os que a janela mostra (em GB, onde 1 GB é 1024 × 1024 × 1024 bytes).

| Preset | Download | RAM em execução |
| --- | --- | --- |
| Q8 (Best Quality) | 5,0 GB | 5,4 GB |
| Q4_K_M (Smaller, Faster) | 3,0 GB | 3,4 GB |

No Apple Silicon, aparecem dois presets MLX no lugar desses:

| Preset | Download | RAM em execução |
| --- | --- | --- |
| 8-bit MLX (Best Quality) | 5,5 GB | 7,0 GB |
| 4-bit MLX (Smaller, Faster) | 3,4 GB | 4,5 GB |

Marinara mantém um Built-in model no disco por vez. Escolher outro modelo substitui o primeiro. Para trocar depois, abra a página do modelo, clique em **Runtime settings** e depois em **Change model** (alterar modelo) na janela **Built-in model**. Na página do modelo, os botões ao lado de **Model** (modelo) (**Q8** e **Q4**, com seus tamanhos) trocam entre os presets e pedem que você confirme o tamanho do download antes.

### Como usar um modelo seu

Em **Your own model** (o seu próprio modelo) você pode usar um modelo GGUF do Hugging Face (um site público de compartilhamento de modelos) ou um arquivo no computador em que Marinara roda.

1. Clique em **Your own model** e escolha uma aba: **Hugging Face** ou **File on the server** (arquivo no servidor).
2. Em **Hugging Face**, digite o nome do repositório no formato `owner/repo` e clique em **Find files** (encontrar arquivos). Escolha um arquivo da lista.
3. Em **File on the server**, digite o caminho completo do arquivo `.gguf`. Marinara usa o arquivo onde ele está e não faz uma cópia.
4. Clique no botão de baixo: **Download**, ou **Use this file** (usar este arquivo) para um arquivo no servidor.

No Apple Silicon, **Find files** aparece como **Validate repo** (validar o repositório), e o repositório precisa ser nativo de MLX. Um arquivo GGUF no servidor continua funcionando ali e usa o llama.cpp em vez do MLX.

## Como usar o Built-in model nas tarefas auxiliares

Depois do download, clique em **Built-in model** na aba **Built-in**. A página dele mostra o estado, o uso de memória e **Used by** (usado por), e tem estes controles:

| Controle | O que faz |
| --- | --- |
| **Use for tracker agents (roleplay)** | Executa o modelo para os agentes tracker. Vem desativado por padrão. |
| **Use for game scene analysis** | Executa o modelo para os efeitos de cena do Game mode, como planos de fundo, música e clima. Vem ativado por padrão. |
| **Use the built-in model for all tracker agents** | Aponta todos os agentes tracker nativos para este modelo. Não ativa os agentes. |

Se os dois botões liga/desliga estiverem desativados, o modelo não inicia sozinho. O modelo inicia quando você ativa qualquer um dos botões, ou quando um chat ou uma tarefa o usa. Quando nada o usa por 15 minutos, Marinara o descarrega até que ele seja necessário de novo. **When unused** (quando não estiver em uso), na página, muda esse tempo. Veja [Memory recall e resumos do chat](../agents/memory.md) para saber como ativar os agentes.

Na configuração do Game mode, o **Scene effects model** (modelo de efeitos de cena) pode usar o Built-in model. Veja [Game mode: primeiros passos](../game/getting-started.md).

### Embeddings de lorebook

Os embeddings são números que permitem a um lorebook ou ao Memory recall buscar pelo significado. Para isso, use o **Built-in model (embeddings)** separado. Veja [Usar o modelo de embeddings embutido](#use-the-built-in-embedding-model).

O próprio Built-in model também pode criar embeddings. No painel **Semantic search (embeddings)** (busca semântica: embeddings) do lorebook, escolha **Built-in model** como origem. Defina **Embedding endpoint** (endpoint de embedding) como **Mean** (média) nas configurações do runtime e ative antes **Use for tracker agents (roleplay)** ou **Use for game scene analysis**, ou a requisição falha. Esse caminho precisa do runtime GGUF, então não funciona no MLX do Apple Silicon. Veja [Busca semântica para lorebooks](../lorebooks/semantic-search.md).

### Modelo de decisão

Você também pode escolher o Built-in model como modelo de decisão. Veja [Usar o Built-in model](decision-models.md#use-the-built-in-model). Para um modelo feito especificamente para decisões que roda ao lado dele, veja [Instalar o Built-in decision model](#install-the-built-in-decision-model).

### Modelo de chat

Para conversar com o Built-in model:

1. Abra um chat de Conversation ou Roleplay e clique no botão de modelo na caixa de mensagem (o ícone de link).
2. Em **Model for this chat** (modelo para este chat), escolha **Built-in model**. Ele fica no fim da lista. Se o modelo ainda não foi baixado, escolhê-lo abre a configuração dele.
3. Envie uma mensagem. O modelo é pequeno, então as respostas podem sair lentas, curtas ou de baixa qualidade.

<a id="use-the-built-in-embedding-model"></a>

## Usar o modelo de embeddings embutido

O **Built-in model (embeddings)** é um modelo de embeddings separado que Marinara executa no seu próprio computador, sem conta. Ele faz a busca semântica dos lorebooks e o Memory recall funcionarem. Ele roda no programa llama.cpp que o Built-in model instala, então baixe o Built-in model primeiro.

1. Clique em **Connections** na barra superior e depois na aba **Built-in**.
2. Clique em **Built-in model** e role até **Built-in model (embeddings)**.
3. Escolha um modelo em **Model**.
4. Clique em **Download** com o nome e o tamanho do modelo e confirme. A janela lista o tamanho do download, a memória que ele usa e a licença.
5. Clique em **Use for Embeddings** (usar para embeddings) para atribuí-lo à tarefa **Embeddings**.

| Modelo | Download | Bom para |
| --- | --- | --- |
| Qwen3-Embedding-0.6B (**Recommended**) | 0,64 GB | Melhores resultados com texto, textos longos |
| EmbeddingGemma-300M | 0,33 GB | Computadores menores, textos mais curtos |
| Nemotron-3.5-Embed-1B | 2,06 GB | Texto e imagens |

O Nemotron-3.5-Embed-1B também lê imagens. Com ele como modelo de **Embeddings**, o [Knowledge Retrieval](../agents/knowledge-sources.md#search-files-by-page) encontra páginas de PDF pelo que elas mostram, [Corresponder recursos por significado](../game/game-assets.md#match-assets-by-meaning) examina imagens de fundo, e a [reutilização de planos de fundo](../media/illustrator-agent.md#check-pictures-with-a-decision-model) examina as imagens da biblioteca. Ele precisa de mais memória (cerca de 3,6 GB enquanto trabalha) e lê uma imagem em cerca de 10 a 15 segundos no processador, mais rápido em uma placa de vídeo. O download também traz o programa llama.cpp mais recente que os modelos de decisão usam, quando o computador ainda não o tem. Ele não tem suporte ao polonês.

**Runs on** (executar em) escolhe **Graphics card** (placa de vídeo; o padrão, que recorre ao processador) ou **Processor only** (somente processador). **Remove files** (remover arquivos) interrompe o modelo e exclui os arquivos dele.

Trocar de modelo é seguro: Marinara nunca mistura vetores de dois modelos. Vetorize os lorebooks e as memórias de novo depois da troca. As páginas de arquivos, a correspondência de recursos e as imagens de fundo são processadas de novo automaticamente. Para as configurações de embeddings nas contas, veja [Embeddings](providers-reference.md#embeddings).

<a id="install-the-built-in-decision-model"></a>

## Instalar o Built-in decision model

O **Built-in decision model** é um modelo feito especificamente para decisões que Marinara baixa e executa no computador, ao lado do Built-in model. Nada sai do computador. O modelo de decisão precisa de memória além da que o modelo de chat usa. Para escolher qual instalar, veja [Qual modelo de decisão embutido escolher](decision-models.md#which-built-in-decision-model).

1. Clique em **Connections** na barra superior e depois na aba **Built-in**.
2. Clique em **Built-in model** e role até **Built-in model (decisions)** (modelo embutido: decisões). Em uma instalação Lite, a página é só do modelo de decisão.
3. Escolha um modelo na lista **Model**. Abaixo dele aparecem a descrição, depois **Answers** (respostas) e **Reads** (lê) (veja [O que a página de um modelo lista](decision-models.md#what-a-model-page-lists)), os idiomas e as licenças.
4. Clique em **Download** com o nome e o tamanho do modelo. Confirme o tamanho, a avaliação do hardware e as licenças. Nada é baixado antes disso.
5. Clique em **Use for Decision** (usar para Decisão) ou clique em **Decision** (decisão) na aba **Jobs** (tarefas) e escolha **Built-in model (decisions)**.

Antes de baixar qualquer coisa, Marinara verifica se o computador consegue executar o modelo: o sistema, os recursos do processador, a placa de vídeo e as bibliotecas dela, e a memória livre. Um modelo que não pode ser executado continua na lista, marcado como **(cannot run here)**, e informa o motivo.

Depois que um modelo roda, a página dele também mostra **On this computer** (neste computador) com o tempo que levou ali: alguns turnos de chat, uma imagem e um clipe para os modelos que os leem. Esses tempos vêm do seu próprio computador, então mostram quanto uma declaração de decisão fica mais lenta quando pede uma imagem.

Para trocar, escolha outro modelo na lista. Um modelo que você já baixou aparece marcado como **(downloaded)**, e **Use this model** (usar este modelo) troca para ele sem baixar de novo.

Outros controles da página:

- **Turn off** (desligar) interrompe o modelo e mantém os arquivos dele. **Turn on** (ligar) o inicia de novo.
- **Runs on** escolhe a placa em um computador com várias placas NVIDIA. Quando você troca a placa, o modelo para e depois inicia de novo na nova placa.
- **Starts** (inicia) fica em **When an agent first needs it** (quando um agente precisar dele pela primeira vez) por padrão, ou em **With Marinara** (com o Marinara).
- **Install from a repository** (instalar de um repositório) aceita um modelo de decisão no Hugging Face como `owner/model-name`: um checkpoint Open-Jev, um GGUF que se declara um modelo de decisão ou um pacote GGUF do Valen. Adicione `:Q8_0` depois do nome para escolher um tamanho de GGUF. Clique em **Check** (verificar). Marinara lê o que os arquivos dizem sobre si mesmos e mostra o tamanho e as licenças. Se Marinara não consegue verificar um repositório, ele o recusa e informa o motivo. Depois clique em **Download and install this one** (baixar e instalar este).
- **Remove files** exclui o modelo e o runtime dele.
- **Reinstall** (reinstalar) aparece quando o modelo instalado não consegue iniciar porque os arquivos dele ou o runtime estão ausentes ou desatualizados, geralmente depois de uma atualização. O modelo fica marcado como **Needs reinstall**. Reinstalar mantém os arquivos já baixados e íntegros, então geralmente só o runtime é baixado de novo.

A primeira resposta de um modelo depois de iniciar é mais lenta, então Marinara faz uma pergunta de aquecimento enquanto ele carrega. Se isso falhar, o modelo ainda inicia e a primeira pergunta real sofre o atraso. Se o modelo parar logo depois de iniciar, a página informa o motivo, por exemplo, que falta ao processador um recurso necessário.

## Configurações do runtime

Para abri-las, clique em **Runtime settings** na página do modelo, ou clique em **Settings** (Configurações) na janela **Built-in model**. Elas ficam em quatro grupos. Os menus suspensos e os botões liga/desliga são salvos na hora. Os campos numéricos são salvos quando você clica em **Apply settings** (aplicar as configurações). **Physical batch size** e **Custom GPU layers** têm cada um o próprio botão **Apply** (aplicar).

**Speed** (velocidade)

| Configuração | Padrão | O que faz |
| --- | --- | --- |
| **Runtime target** | Auto detect | Para qual família de placa de vídeo Marinara faz a instalação. |
| **GPU offload** | Auto offload | Quanto trabalho vai para a placa de vídeo. Escolha **Auto offload**, **CPU only** ou **Custom GPU layers** (de 1 a 1024). |

**Memory** (memória)

| Configuração | Padrão | O que faz |
| --- | --- | --- |
| **Context window** | 8192 | Quanto texto o modelo lê de uma vez, em tokens. 512 ou mais. |
| **KV cache type** | f16 | Como o modelo guarda o que já leu. Escolha f16, q8_0 ou q4_0. Os dois últimos usam menos memória e precisam de suporte a Flash Attention. |

**Replies** (respostas)

| Configuração | Padrão | O que faz |
| --- | --- | --- |
| **Max response tokens** | 4096 | A resposta mais longa que o modelo pode escrever. 64 ou mais. |
| **Temperature** | 0.3 | O quanto as respostas são aleatórias. De 0 a 2. |
| **Top P** | 0.95 | Um limite na escolha das palavras. Acima de 0, até 1. |
| **Top K** | 64 | Um limite na escolha das palavras. De 0 a 500. |

**Expert** (especialista)

| Configuração | Padrão | O que faz |
| --- | --- | --- |
| **Native tool calls** | On | Permite que o modelo use ferramentas. A Professor Mari e os agentes personalizados precisam dessa opção ativada. |
| **At once** (ao mesmo tempo) | Auto | Quantas requisições o modelo processa ao mesmo tempo. Cada requisição mantém sua própria cópia do contexto na memória. **Auto** (automático) escolhe 2 quando há espaço para ambas; caso contrário, 1, e mostra a escolha, como **Auto (2 now)**. Você também pode escolher 1, 2, 3, 4, 6 ou 8. |
| **Embedding endpoint** | None | Como o modelo transforma o texto em números para a busca no lorebook. Escolha **Mean** para os embeddings de lorebook. |
| **Physical batch size** | 512 | O texto por lote de embedding de lorebook. De 128 a 32768. Aumente quando entradas longas falharem. O Gemma costuma funcionar com 1024. |

Algumas configurações mudam conforme o sistema:

- **Runtime target** no Windows e no Linux (x64) oferece Auto detect, NVIDIA GPU, AMD GPU, Intel GPU, Vulkan GPU, CPU only e System llama-server. Os outros sistemas oferecem menos opções.
- No Apple Silicon, o MLX escolhe o acelerador por você. **Runtime target** e **GPU offload** mostram só uma nota, e **KV cache type**, **Native tool calls**, **Embedding endpoint** e **Physical batch size** não aparecem.
- **Max response tokens** não limita a análise de cena do Game mode, que tem o próprio limite.
- **Diagnostics** (diagnóstico), em **Expert**, mostra a build do runtime, a placa de vídeo detectada e o último comando de inicialização.

<a id="allow-runtime-installs"></a>

### Como liberar a instalação do runtime

Instalar ou reinstalar o runtime é uma ação protegida. As instalações de um clique do Windows já liberam isso para você. No macOS, no Linux e no Docker, faça uma destas coisas e tente de novo:

- Digite o segredo de administrador em **Settings → Advanced → Server & updates → Admin access** (Configurações → Avançado → Servidor e atualizações → acesso de administrador). O segredo de administrador é uma segunda senha para as ações arriscadas. Você o cria em **Admin access** no próprio computador do servidor ou o define como `ADMIN_SECRET` no arquivo `.env` do servidor. Veja [Admin access](../REMOTE_ACCESS.md#admin-access-and-privileged-actions).
- Adicione `SIDECAR_RUNTIME_INSTALL_ENABLED=true` ao arquivo `.env` do servidor e reinicie o Marinara. O arquivo `.env` é um arquivo de texto na pasta do Marinara. Veja [Editar o arquivo .env](../CONFIGURATION.md#edit-the-env-file).

Marinara baixa apenas as versões de llama.cpp, MLX e uv aprovadas para a sua versão e confere o tamanho e a soma de verificação SHA-256 de cada arquivo antes de executar qualquer coisa.

## Modelo de fala local

O **Local speech model** (modelo de fala local) (**Built-in model (dictation)** na aba **Built-in**) transforma a sua voz em texto no seu próprio computador, para as chamadas de Conversation. É um modelo Whisper, um modelo de fala para texto. Ele precisa do pacote de agente **Calls**, que você instala em **Agents → Agent organizer** (agentes → Organizador de agentes).

1. Clique em **Connections** na barra superior e depois na aba **Built-in**.
2. Clique em **Built-in model (dictation)** (modelo embutido: ditado).
3. Escolha um modelo em **Model**.
4. Clique em **Download** com o nome e o tamanho do modelo.
5. Espere o download terminar. Reinicie o Marinara por completo antes de usar o Calls.

| Modelo | Download | RAM em execução |
| --- | --- | --- |
| Whisper Tiny (Multilingual) | cerca de 180 MB | cerca de 350 MB |
| Whisper Base (Multilingual) | cerca de 320 MB | cerca de 650 MB |

O Tiny é a melhor primeira escolha para celulares e computadores mais antigos. O Base é mais preciso com fala confusa, mas demora mais para iniciar. Clique em **Remove files** na página dele para remover o modelo baixado. As mesmas escolhas ficam em **Local speech model** nas configurações da tarefa **Dictation** (ditado: conversão de fala em texto) na aba **Jobs**. Desinstalar o Calls também o remove.

O seu áudio fica no seu computador. Só o texto vai para o seu modelo de chat. Para usar isso em uma chamada, defina a entrada de áudio da chamada como Local Whisper. Veja [Chamadas de áudio e vídeo no Conversation](../conversation/calls.md). Se, em vez disso, você informar o seu próprio servidor de speech-to-text nas configurações da tarefa **Dictation**, as chamadas enviam a sua fala para ele. Veja [Use o seu próprio servidor de speech-to-text](../conversation/calls.md#use-your-own-speech-to-text-server).

<a id="troubleshooting"></a>

## Solução de problemas

| Sintoma | Solução |
| --- | --- |
| **Sidecar runtime install is disabled** (uma mensagem de erro). | Veja [Como liberar a instalação do runtime](#allow-runtime-installs). |
| **Local runtime failed to start.** A janela mostra o erro e o caminho de um arquivo de log. A página do modelo mostra **Local runtime unavailable**. | Clique em **Retry startup** (tentar iniciar de novo). Se não resolver, clique em **Reinstall runtime** (reinstalar o runtime) ou escolha outro **Runtime target**. **Continue without local AI** (continuar sem IA local) desativa os botões liga/desliga auxiliares e mantém o Marinara funcionando sem o modelo. |
| O download do runtime acusa divergência de tamanho ou de SHA-256. | Marinara descartou o arquivo. Atualize o Marinara e tente de novo. Se continuar falhando, não abra o arquivo por conta própria. Informe o runtime target e o erro. |
| A busca no lorebook diz que o modelo local não está ativado. | Ative **Use for tracker agents (roleplay)** ou **Use for game scene analysis** e faça a vetorização de novo. |
| Um aviso do Game mode diz **Local scene helper failed to start**. | Clique em **Open Built-in model** no aviso para tentar de novo, trocar de modelo ou desativar a análise de cena local. |

Para mais ajuda, veja [Solução de problemas do Marinara Engine](../TROUBLESHOOTING.md).

## Guias relacionados

- [Conectando a um provedor de IA](connecting-to-a-provider.md)
- [Modelos de decisão](decision-models.md)
- [Conectar um modelo local ou auto-hospedado](local-self-hosted.md)
- [Memory recall e resumos do chat](../agents/memory.md)
- [Chamadas de áudio e vídeo no Conversation](../conversation/calls.md)
- [Game mode: primeiros passos](../game/getting-started.md)
- [Busca semântica para lorebooks](../lorebooks/semantic-search.md)
