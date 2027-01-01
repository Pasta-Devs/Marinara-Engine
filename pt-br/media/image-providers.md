# Provedores de geração de imagens e configuração

A geração de imagens alimenta as ilustrações de cena, as selfies, os planos de fundo de cena e os avatares, retratos e sprites gerados. Este guia mostra como adicionar um serviço de imagem e o que cada serviço exige. Depois que um modelo de imagem funciona, todos os recursos de imagem do aplicativo podem usá-lo.

<a id="add-an-image-service"></a>

## Como adicionar um serviço de imagem

A chave de API é um código secreto que um serviço dá a você para que Marinara possa usar a sua conta. Marinara preenche o endereço web de cada serviço para você, então raramente é preciso digitar um endereço.

1. Clique em **Connections** (Conexões) na barra superior e depois em **Add** (adicionar). A janela **Add account** (adicionar conta) abre.
2. Encontre o serviço. Clique em **Image** (imagem) nos filtros de tipo ou digite em **Search providers** (buscar provedores).
3. Cole a sua chave no campo **API key** (chave de API). Serviços gratuitos e locais não precisam de chave. Para um servidor que você mesmo roda, preencha o campo de endereço.
4. Clique em **Connect** (conectar). Marinara testa a conta.
5. Em **Found in … — use it for:**, marque **Images** (imagens). Se o serviço não tiver uma lista de modelos, digite o ID do modelo na linha. Clique em **Done** (concluir).
6. Abra o modelo de imagem e clique em **Test image** (testar imagem). Marinara gera uma pequena imagem de teste.
7. Marcar **Images** no passo 5 também define a tarefa **Images** na aba **Jobs** (tarefas) do painel **Connections**. Para alterá-la depois, clique em **Images** ali.

Para adicionar outro modelo de imagem a uma conta, clique em **⋯** na linha da conta e escolha **Add model** (adicionar modelo). Veja [Conectando a um provedor de IA](../connections/connecting-to-a-provider.md) para conhecer a janela inteira.

Se não funcionou: **Test image** falha quando a chave ou o endereço está errado. Confira os dois primeiro. **Test** (testar), no menu **⋯** da conta, só verifica se Marinara consegue alcançar o serviço. **Test image** gera uma imagem de verdade e pode gastar crédito.

## Como obter uma imagem em um chat

Depois que um modelo de imagem estiver definido na tarefa **Images**, peça uma imagem em um chat.

1. Adicione o agente Illustrator a um chat de Roleplay. Veja [Agente Illustrator](illustrator-agent.md).
2. Abra **Chat settings**, expanda **Gallery** (galeria) e clique em **Illustrate** (ilustrar).
3. Espere o **Generating...** terminar. A imagem aparece na Gallery.

Em um chat de Roleplay, você também pode usar o comando `/illustrate`. Veja [Comandos de barra](../chats/slash-commands.md).

## Como escolher um serviço

Marinara preenche o endereço de cada serviço para você. Os serviços de nuvem exigem uma conta, e a maioria exige uma chave de API. Os serviços gratuitos não exigem chave. Os serviços locais rodam um programa de imagens no seu próprio computador.

**Começo mais fácil:** escolha **Pollinations**. É gratuito e não exige conta nem chave. Escolha um serviço mais forte depois, se quiser imagens melhores.

| Serviço | Chave de API | Onde roda |
| --- | --- | --- |
| OpenAI | Sim | Nuvem |
| OpenAI (ChatGPT) | Não, usa `codex login` | Nuvem |
| Arli AI | Sim | Nuvem |
| NovelAI | Sim | Nuvem |
| OpenRouter | Sim | Nuvem |
| xAI / Grok | Sim | Nuvem |
| Venice.ai | Sim | Nuvem |
| Z.AI | Sim | Nuvem |
| Atlas Cloud | Sim | Nuvem |
| fal.ai | Sim | Nuvem |
| SpicyAPI | Sim | Nuvem |
| NanoGPT | Sim | Nuvem |
| Block Entropy | Sim | Nuvem |
| RunPod Serverless (ComfyUI) | Sim | Nuvem |
| Pollinations | Não | Nuvem gratuita |
| Stable Horde | Opcional | Nuvem gratuita |
| SD Web UI (AUTOMATIC1111 / Forge) | Não | Local |
| ComfyUI | Não | Local |
| SwarmUI | Opcional | Local |
| Draw Things | Não | Local |

A **Stability AI** encerrou seu serviço de imagens em 10 de dezembro de 2026, e a **Together AI** encerra o dela em 4 de janeiro de 2027. **Add account** não oferece mais nenhuma das duas para imagens. Uma conta que você já tem mostra a data no editor dela e em **Test**. Depois dessa data, ela não consegue gerar imagens, então escolha outro serviço. Um servidor seu compatível com um desses serviços continua funcionando.

Observações sobre os serviços simples:

- **OpenAI**: oferece os modelos GPT Image. Só o GPT Image 2.6 gera GIFs em loop. Veja [GPT Image 2.6](#gpt-image-26).
- **OpenRouter**: muitos modelos de imagem em uma só conta. Marinara lê na lista do próprio OpenRouter o que cada modelo aceita e envia o tamanho, a proporção de tela e tantas imagens de referência quantas o modelo aceitar. Um modelo com **Custom parameters** (parâmetros personalizados) mantém o formato de requisição que tinha antes, então os seus parâmetros continuam valendo. Só uma imagem com fundo transparente usa o formato novo.
- **xAI / Grok**: usa o Grok Imagine.
- **NanoGPT**: é um agregador, então use a lista de modelos dele. Marinara envia a cada modelo os tamanhos que o NanoGPT lista para ele, por exemplo `1.5k` com uma proporção de tela em vez de `1344x768`, e só a quantidade de imagens de referência que o modelo aceita. Se um modelo recusar um prompt negativo, Marinara desenha a imagem sem ele e registra um aviso no servidor.
- **Pollinations**: a forma mais rápida de experimentar a geração de imagens. Não exige conta.
- **Stable Horde**: uma rede colaborativa. Uma chave de API gratuita dá mais prioridade às suas requisições na fila.
- **SD Web UI** e **Draw Things**: inicie o programa com a interface de aplicação ativada. Marinara trata o Draw Things como um servidor AUTOMATIC1111 (o aplicativo roda no macOS ou no iOS).
- **Block Entropy**: Marinara não tem um tratamento dedicado para ele, então envia requisições compatíveis com OpenAI. A compatibilidade não está confirmada. Teste com **Test image** antes de depender dele.

Se você mesmo preencher o endereço de uma conta **OpenAI**, **xAI / Grok** ou **OpenAI-compatible** (compatível com OpenAI), digite o que a documentação do serviço indica. Marinara acrescenta `/images/generations` ao final, ou `/images/edits` quando envia imagens de referência, e mantém uma query string como `?api-version=…`. Um endereço sem caminho, como `https://example.com`, recebe `/v1/images/generations`. Um endereço que já termina em `/images/generations` ou `/images/edits` é usado como está, e a última parte alterna entre os dois conforme a necessidade. Há duas exceções: um endereço do NanoGPT, como `https://nano-gpt.com/api/v1`, vai para o `/v1/images/generations` do NanoGPT, e um modelo de imagem Gemini em uma conta **OpenAI-compatible** vai, em vez disso, para `/chat/completions` nesse endereço.

## Serviços com configuração especial

### GPT Image 2.6

O GPT Image 2.6 roda em uma conta **OpenAI**. O **GPT Image 2.6 Flare** é o modelo mais rápido. O **GPT Image 2.6 Sunburst** oferece qualidade maior e resultados mais consistentes de uma edição para outra. Os dois aceitam os mesmos tamanhos e fundos transparentes que o GPT Image 2.5, e **Image quality** (qualidade da imagem) vai até **Max**.

O modelo planeja cada imagem antes de desenhá-la. Para que ele planeje menos, acrescente `{"complexity": "low"}` ou `{"complexity": "medium"}` ao campo **Custom parameters** (parâmetros personalizados) do modelo de imagem. O padrão é `high`. Uma complexidade maior pode demorar mais e pode mudar mais do que você pediu em uma edição.

O GPT Image 2.6 também pode gerar um GIF curto em loop. Marinara só pede um onde um recurso ou um agente baixado oferece GIFs:

| Limite | Valor |
| --- | --- |
| Conta | **OpenAI** com uma chave de API |
| Modelos | GPT Image 2.6 Flare ou Sunburst |
| Quadros | De 2 a 12, 9 por padrão |
| Duração do quadro | De 20 a 2000 ms, 200 ms por padrão |
| Tamanho do quadro | Cerca de 0,66 MP: 816x816 quadrado, 608x1088 vertical |
| Imagens enviadas | Nenhuma. Um GIF é desenhado só a partir do prompt |
| Fundo transparente | Não |

A OpenAI permite mais quadros, mas não publica quantos pixels um GIF pode ter, então Marinara se limita a 12 quadros pequenos. **OpenAI (ChatGPT)**, **OpenRouter**, **NanoGPT** e outros serviços não conseguem gerar GIFs. Marinara recusa essas requisições antes de enviar qualquer coisa, então você não paga nada. Marinara envia requisições de GIF a uma conta **OpenAI-compatible** da mesma forma que envia à OpenAI.

Um GIF que falha nunca é substituído por uma imagem estática. Se o serviço responder com uma imagem estática, a requisição falha. O modelo em **If it fails** (se falhar) da tarefa **Images** só é tentado quando consegue gerar GIFs.

> **Aviso:** a OpenAI não publica o preço de um GIF. Espere que um GIF custe o equivalente a várias imagens, e você também paga quando o serviço devolve uma imagem estática no lugar dele.

### OpenAI (ChatGPT)

Este serviço usa o seu plano do ChatGPT em vez de uma chave de API, então as imagens não precisam de crédito da API da OpenAI.

1. No computador que roda Marinara, instale o CLI do Codex e execute `codex login` uma vez. É o mesmo login que a conta de chat do ChatGPT usa. Veja [Conexões por assinatura do Claude, do ChatGPT e do Grok](../connections/subscription-clis.md#openai-chatgpt).
2. Escolha **OpenAI (ChatGPT)**. Não há chave nem endereço para preencher. Marinara preenche o modelo `gpt-image-2`, o que o Codex usa para imagens.

**Test**, no menu **⋯** da conta, só verifica se Marinara consegue ler o seu login do Codex. **Test image** gera uma imagem de verdade e conta nos seus limites de imagem do ChatGPT. Este serviço não consegue gerar GIFs, mesmo com um ID de modelo do GPT Image 2.6. Com imagens de referência, Marinara envia uma requisição de edição com até 16 delas. O ChatGPT pode devolver um tamanho em pixels diferente, então Marinara também informa no prompt a proporção de tela desejada. Este serviço usa o endpoint de imagem do ChatGPT que o Codex usa, e não a API pública da OpenAI, então a OpenAI pode mudá-lo sem aviso prévio.

### Arli AI

Roda modelos Stable Diffusion hospedados. Um modelo é obrigatório, então digite o nome do modelo de imagem da Arli AI que você quer. Usa os mesmos campos de **Local image defaults** (padrões de imagem local) do SD Web UI (veja [Local Image Defaults](#local-image-defaults-per-connection)). A primeira imagem de referência é usada como imagem inicial. Este serviço é só para imagens. Para os modelos de chat da Arli AI, veja [Provedores de IA compatíveis](../connections/providers-reference.md#arli-ai).

### NovelAI

A NovelAI é focada em arte no estilo anime. Nos modelos V4, V4.5 e V5, Marinara envia prompts nativos de personagem para storyboards, cenas do Illustrator e imagens da Professor Mari, um para cada personagem visível, mesmo quando só um personagem está visível. Um prompt de personagem só inclui uma posição quando a cena tem um arranjo claro; caso contrário, a NovelAI posiciona os personagens por conta própria. As imagens de referência precisas funcionam nos modelos V4.5 e V5.

`nai-diffusion-5-full-medium` é o V5 Full com o nível de esforço Medium da NovelAI. A NovelAI define os passos, o sampler, a programação de ruído e a reescala da orientação desse modelo e não aceita que você indique conteúdo indesejado, então Marinara deixa de fora os seus valores para essas configurações e o seu prompt negativo.

### Venice.ai

Marinara usa o endpoint de imagem nativo da Venice, desativa o desfoque opcional do modo seguro da Venice e converte os tamanhos pedidos para o formato de tamanho de cada modelo. Ainda assim, as políticas da própria Venice ou os limites do modelo podem recusar uma requisição.

### Z.AI

Use uma chave de API comum da Z.AI. As chaves do GLM Coding Plan e o endereço `/api/coding/paas/v4` não funcionam para imagens. Escolha **GLM-Image** ou **CogView 4**. Marinara converte a proporção de tela para um tamanho que o modelo aceita e baixa o resultado temporário para o armazenamento local. Só faz texto para imagem e não envia imagens de referência.

### Atlas Cloud

Marinara carrega o catálogo atual de modelos de texto para imagem e de imagem para imagem do Atlas Cloud. Se não conseguir, mostra uma lista inicial (Nano Banana, Gemini Flash Image, FLUX 1.1 Pro). Você sempre pode digitar o ID exato de um modelo. As tarefas rodam de forma assíncrona, então Marinara inicia a tarefa e fica consultando até a imagem ficar pronta. Antes de cada requisição, Marinara lê a lista de entradas publicada do modelo e envia a proporção de tela, a resolução e as imagens de referência do jeito que o modelo aceita. As imagens de referência são enviadas para os modelos de edição, de imagem para imagem, de referência para imagem e Kontext. Para usá-las com o Nano Banana 3 ou o FLUX 3.1, escolha o ID de modelo que termina em `/edit`.

### fal.ai

Crie uma chave de API em [fal.ai](https://fal.ai/dashboard/keys). A lista inicial tem FLUX.1, FLUX 3.1, Nano Banana 3 e Muse Image 2. Você pode digitar o ID de outro endpoint de texto para imagem com entrada e saída compatíveis. **Test**, no menu **⋯** da conta, só verifica a configuração. **Test image** envia uma requisição real e gasta crédito do fal.ai.

Marinara envia o prompt e os tamanhos e baixa a primeira imagem devolvida. Os prompts negativos são acrescentados como texto. Use **Custom parameters** para opções do modelo, como `seed`, `num_inference_steps` ou `image_size`. Ele usa requisições síncronas de texto para imagem, não envia imagens de referência e não retoma tarefas interrompidas. Veja a [referência da API](https://fal.ai/models/fal-ai/flux/schnell/api) do modelo.

### SpicyAPI

Crie uma chave no [console da SpicyAPI](https://spicyapi.ai/console/keys) e escolha **SpicyAPI**. Marinara preenche o modelo `alibaba/z-image-spicy-pro/text-to-image`. Você pode digitar outro ID, como `bytedance/seedream-5.0-pro/text-to-image`. **Test**, no menu **⋯** da conta, lê a lista de modelos, então não custa nada. **Test image** gera uma imagem de verdade e usa o seu saldo.

Escolha o serviço **SpicyAPI**. Não use **OpenAI** nem uma conta compatível com OpenAI com um endereço da SpicyAPI. O endereço no estilo OpenAI da SpicyAPI só trabalha com texto.

Cada modelo tem as próprias configurações. Marinara pergunta à SpicyAPI quais delas o modelo aceita e envia só essas, no formato mais próximo que ele oferece (proporção de tela, largura e altura, ou um tamanho fixo). Em um modelo sem campo de prompt negativo, o prompt negativo é acrescentado ao fim do prompt. Use **Custom parameters** para outras opções, como `seed`, `resolution` ou `loras`.

Cada imagem é uma tarefa. Marinara espera, volta a verificar depois de cerca de um minuto e então baixa o resultado. Se a conexão cair, Marinara retoma a mesma tarefa em vez de pagar por uma nova. Os modelos de edição (IDs que terminam em `/edit`) recebem as suas imagens de referência. A SpicyAPI aceita até 1 MB por imagem e 2 MB por requisição, então Marinara reduz as imagens maiores e deixa de fora as extras que não couberem.

### SwarmUI

O SwarmUI pode distribuir o trabalho do ComfyUI pela própria fila. Um servidor local sem contas não precisa de chave. Se o seu servidor exigir uma conta, cole um Swarm Auth token em **API key**. A lista de modelos mostra os modelos do seu servidor SwarmUI.

O campo **ComfyUI workflow (optional)** (fluxo de trabalho do ComfyUI, opcional) pode ficar vazio. Deixe-o vazio para usar as configurações de imagem do próprio SwarmUI, ou cole um fluxo de trabalho (veja abaixo). Ative **Save images in SwarmUI** (salvar imagens no SwarmUI) em **Local image defaults** para guardar também cada imagem na pasta de saída do SwarmUI. Marinara mantém a própria cópia de qualquer forma.

### Serviços locais na sua rede

`localhost` significa o computador que roda Marinara. Servidores de imagem locais nesse computador funcionam sem nenhuma configuração extra. Se o servidor roda em outro computador da sua rede, use o endereço desse computador. Para um servidor de imagem **OpenAI-compatible** ali, libere também os endereços de rede local na configuração do servidor. Veja a [Referência de configuração do servidor](../CONFIGURATION.md).

Quando um serviço devolve uma URL em vez dos dados da imagem, Marinara baixa as URLs públicas de CDN passando pelas verificações normais de requisições de saída. Uma URL de resultado privada ou de loopback só é aceita quando o esquema, o nome do host e a porta batem exatamente com os do serviço de imagem configurado. Redirecionamentos a partir dessa origem não podem pular para outro serviço local. Se um proxy local armazena os resultados em outra origem privada, faça o proxy servir esses arquivos pela mesma origem da API de imagens dele.

## Editar uma imagem existente

Abra uma imagem em uma galeria e escolha **Regenerate image** (gerar a imagem de novo). Para um avatar, clique em **Edit** (editar) na seção **Basics** do editor de um personagem ou de uma persona. Selecione um modelo de imagem e depois escolha **Edit image** (editar imagem). Os controles dependem do serviço selecionado:

| Serviço | Edição da imagem inteira | Edição com máscara pintada |
| --- | --- | --- |
| NovelAI nativa | Sim | Sim |
| SD Web UI (AUTOMATIC1111 / Forge) | Sim | Sim |
| Draw Things | Sim | Não |

Mude o prompt e **Strength** (intensidade) e depois escolha **Apply edit** (aplicar edição). Onde as ferramentas de máscara estão disponíveis, pinte a área que deve ser redesenhada e escolha **Inpaint image** (aplicar inpainting à imagem). **Noise** (ruído) e **Reuse original seed** (reutilizar seed original) só estão disponíveis na NovelAI nativa. Os outros serviços continuam permitindo gerar a imagem de novo da forma comum, com um prompt alterado.

As edições usam a imagem exibida como tela de origem. Trocar para um serviço sem suporte a máscara limpa a máscara pintada. A edição de um avatar continua como pré-visualização até você escolher **Use as avatar** (usar como avatar).

## JSON de fluxo de trabalho do ComfyUI e RunPod

Para **ComfyUI**, **SwarmUI** e **RunPod Serverless (ComfyUI)**, aparece um campo **ComfyUI workflow (optional)** ou **(required)**. Cole nele um JSON de fluxo de trabalho que você exportou do ComfyUI com **Save (API Format)**, **Export (API)** ou **Export to API**, conforme a versão do seu ComfyUI. Ele é opcional para o ComfyUI e o SwarmUI e obrigatório para o RunPod, que exige o seu token de API do RunPod como chave de API, um **RunPod endpoint ID** (ID do endpoint do RunPod) e o fluxo de trabalho.

Coloque estas marcas de texto no fluxo de trabalho, onde Marinara deve preencher um valor:

- `%prompt%` e `%negative_prompt%` para os prompts.
- `%width%`, `%height%` e `%seed%` para o tamanho e a seed.
- `%model%`, `%steps%`, `%cfg%`, `%sampler%`, `%scheduler%` e `%denoise%` para as configurações de geração.
- `%reference_image%` e `%reference_image_01%` até `%reference_image_04%` para os dados das imagens de referência.
- `%reference_image_name%` e `%reference_image_name_01%` até `%reference_image_name_04%` para fazer upload das imagens de referência e preencher os nomes de arquivo delas em um nó LoadImage do ComfyUI.

O `%prompt%` é o mais importante. O editor avisa quando ele está faltando. No ComfyUI, um campo vazio usa um fluxo de trabalho padrão embutido. No SwarmUI, usa as configurações do próprio SwarmUI. O RunPod não tem padrão, então o fluxo de trabalho é obrigatório. Os três aceitam até 4 imagens de referência em base64 puro. Os marcadores de upload por nome de arquivo funcionam no ComfyUI e no RunPod, mas não no SwarmUI.

Veja [Configuração de workflows do ComfyUI](comfyui.md) para os passos completos de exportação, exemplos, regras de aspas, imagens de referência, fluxos de trabalho por personagem, acesso pela rede e solução de problemas.

<a id="local-image-defaults-per-connection"></a>

## Local Image Defaults por conexão

Um painel **Local image defaults** aparece em um modelo de imagem de **SD Web UI (AUTOMATIC1111 / Forge)**, **ComfyUI**, **NovelAI**, **Draw Things**, **Arli AI**, **SwarmUI** e **RunPod Serverless (ComfyUI)**. O Draw Things e a Arli AI mostram os campos do SD Web UI. O SwarmUI e o RunPod mostram os campos do ComfyUI. Essas configurações só valem quando este modelo gera uma imagem. **Reset** (redefinir) restaura os valores embutidos.

Todo serviço tem um campo **Seed**. O valor -1 dá uma seed aleatória a cada imagem. Qualquer outro número é usado como seed todas as vezes. Os demais campos dependem do serviço.

| Serviço | Campo | Padrão |
| --- | --- | --- |
| AUTOMATIC1111 / Forge | Steps | 20 |
| AUTOMATIC1111 / Forge | CFG scale | 7 |
| AUTOMATIC1111 / Forge | Sampler | Euler a |
| AUTOMATIC1111 / Forge | Img2img denoise | 0.6 |
| ComfyUI | Steps | 20 |
| ComfyUI | CFG scale | 7 |
| ComfyUI | Sampler | euler_ancestral |
| ComfyUI | Scheduler | normal |
| ComfyUI | Denoise | 1 |
| NovelAI | Steps | Automático |
| NovelAI | Prompt guidance | Automático |
| NovelAI | Sampler | k_euler_ancestral |
| NovelAI | Noise schedule | karras |

Cada serviço também tem os campos **Prompt prefix** e **Negative prefix**. O texto colocado ali entra na frente de todo prompt deste modelo. AUTOMATIC1111 / Forge e ComfyUI têm um campo **Clip skip**. AUTOMATIC1111 / Forge acrescenta um botão liga/desliga **Restore faces**. ComfyUI acrescenta um botão liga/desliga para fazer upload de uma imagem minúscula de preenchimento quando nenhuma imagem de referência é fornecida, o que só importa em fluxos de trabalho personalizados com marcadores de referência. NovelAI acrescenta **Guidance rescale** e **UC preset**.

Os campos **Steps** e **Prompt guidance** da NovelAI ficam vazios por padrão, o que significa **Automatic** (automático): Marinara envia o padrão da própria NovelAI para o modelo, mostrado no campo vazio. São 23 passos, com orientação do prompt de 7 no V5, 5 no V4.5 e 5,5 no V4. Digite um número para usar o seu próprio valor. Limpe o campo para voltar ao valor automático.

A NovelAI também tem a opção **Background dataset for backgrounds** (conjunto de dados de planos de fundo para gerar fundos), desativada por padrão. Quando ela está ativada, as imagens de fundo (planos de fundo da Galeria do personagem e da Galeria da persona, planos de fundo de cena do chat e do Illustrator, imagens de locais da galeria do chat e planos de fundo de jogo) começam com a tag `background dataset` da NovelAI nos modelos V4.5 e V5. O conjunto de dados de planos de fundo da NovelAI tende ao estilo fotográfico, então deixe a opção desativada se os planos de fundo devem combinar com um chat no estilo anime.

<a id="transparent-backgrounds"></a>

## Fundos transparentes

Sprites e folhas de stickers ou emojis ficam melhores com fundo transparente. Cada modelo de imagem tem uma configuração **Fundos transparentes** que indica se ele consegue desenhar assim:

- **Automático** usa o que Marinara sabe sobre o modelo. Mostra **Automático (com suporte)** para GPT Image 1, 1.5, 2.5 e 2.6 no OpenAI, OpenRouter ou OpenAI (ChatGPT), para NovelAI V5 (Full ou Curated) no serviço da própria NovelAI, e para Nano Banana 3, Riverflow Pro 2.5 e posteriores, MAI Image 2.7 e Seedream 5.0 e 5.5 no OpenRouter. Mostra **Automático (sem suporte)** para todos os outros, incluindo GPT Image 2.
- **Com suporte**: o modelo ou fluxo de trabalho retorna imagens com fundo realmente transparente, por exemplo um fluxo de trabalho do ComfyUI que remove o fundo antes de salvar.
- **Sem suporte**: sempre usa a cor uniforme que Marinara remove, mesmo em um modelo que poderia fazer melhor.

Quando o modelo desenha imagens transparentes, a geração de sprites e folhas pede esse tipo de imagem e mantém o resultado exatamente como foi desenhado. Caso contrário, o modelo recebe o pedido de um fundo liso verde, magenta ou ciano, e Marinara o remove. Seja qual for a configuração, uma imagem que chega transparente nunca passa pela limpeza de novo. Uma imagem que um modelo com suporte retorna com fundo sólido é mantida como foi desenhada e marcada na etapa de revisão dos sprites, onde **Aplicar a limpeza** remove o fundo.

A requisição à NovelAI usa as tags próprias dela, `transparent background, alpha transparency`, sem a alternativa de fundo de cor uniforme, que um modelo baseado em tags interpretaria como algo para pintar.

Um servidor compatível com OpenAI que precisa de uma opção própria para transparência pode recebê-la em **Parâmetros personalizados**, por exemplo `"background": "transparent"`.

## O suporte a imagens de referência varia conforme o serviço

Uma imagem de referência é uma figura já existente que você envia junto com o prompt, para que a nova imagem mantenha o rosto de um personagem ou um estilo de arte.

| Serviço | Imagens de referência |
| --- | --- |
| OpenAI | Até 16, só nos modelos GPT Image. Nenhuma para um GIF |
| OpenAI (ChatGPT) | Até 16 |
| NovelAI | Até 16, somente nos modelos V4.5 e V5 |
| xAI / Grok | Até 3 |
| NanoGPT | Até 3, dentro do limite do modelo. Nenhuma para modelos de texto para imagem |
| ComfyUI, RunPod Serverless (ComfyUI), SwarmUI | Até 4, por meio dos marcadores do fluxo de trabalho |
| Arli AI, SD Web UI, Draw Things | Somente a primeira imagem, como imagem para imagem |
| Atlas Cloud | Só modelos que editam imagens, até o limite do modelo |
| SpicyAPI | Só modelos de edição, até o limite do modelo, reduzidas para caber |
| OpenRouter | Até o limite que o OpenRouter lista para o modelo |
| Venice.ai, Z.AI | Sem suporte em texto para imagem |
| Pollinations, Stable Horde, fal.ai | Sem suporte |

A referência precisa da NovelAI funciona nos modelos V4.5 e V5, como `nai-diffusion-4-5-full` ou `nai-diffusion-5-full`. Em um modelo mais antigo, Marinara gera a imagem sem as referências e registra um aviso no servidor. O V5 não tem fidelidade ao estilo, então ignora **Style fidelity (V4.5 only)**. A NovelAI cobra 5 Anlas por cada imagem de referência em cada imagem que você gera.

Para limitar esse custo, defina **Reference pictures per image** (imagens de referência por imagem) nas configurações de NovelAI da conexão. Deixe o campo vazio para não impor um limite. A referência de estilo conta para o limite. Quando uma imagem de chat (Illustrator, selfies, Regenerate) tem mais referências que o limite, Marinara descarta primeiro as imagens de lorebook, depois o local de Maps, depois as imagens de roupa, e mantém por mais tempo as imagens próprias dos personagens. Para outros recursos que usam essa conexão, como Game mode e pacotes de agentes, Marinara mantém as primeiras imagens da lista e descarta o restante. Um limite de 0 não envia nenhuma referência.

**Reference strength** (intensidade das referências), nas mesmas configurações, define o quanto uma imagem segue suas referências. No V5 ela vai até 5, e a NovelAI diz que uma intensidade bem alta costuma funcionar melhor, por isso o padrão é 2. Aumente quando seus personagens não se parecerem com eles mesmos. Diminua quando as imagens copiarem a pose ou a expressão de uma referência, o que acontece com valores muito altos. O V4.5 vai só até 1, então um número maior conta como 1 ali. Ela vale para todas as imagens de referência, menos a referência de estilo, que tem sua própria **Style strength** (intensidade do estilo).

No V5, as imagens de chat (Illustrator, selfies, Regenerate) informam à NovelAI para que serve cada referência. Um avatar, uma Character sheet ou uma imagem de transformação mostra quem é o personagem, então Marinara a envia com **Prefer same outfit** (preferir a mesma roupa) desativado, e as roupas do prompt são usadas. Marinara envia uma imagem de roupa em uso com **Prefer same outfit** ativado, para que o personagem mantenha essa roupa. Marinara envia uma imagem marcada com **Only the outfit** (só a roupa) no guarda-roupa como referência Outfit da NovelAI, que copia a roupa, não o rosto. Isso funciona melhor quando o prompt cita a roupa, mesmo em uma ou duas palavras: sem roupa no prompt, a NovelAI ainda copia a roupa das referências. Imagens de local e de lorebook mantêm as configurações habituais.

**Character references without their art style** (referências de personagem sem o estilo de arte delas) envia essas imagens como referência Character da NovelAI em vez de Character & Style, para que a NovelAI use a identidade e a roupa do personagem nas imagens, enquanto as tags de estilo do prompt definem o estilo de arte. Também cobre as imagens de avatar enviadas quando você gera uma roupa no guarda-roupa de um personagem, e os personagens desenhados por pacotes de agentes como o Otome Hearth. Vem desativado por padrão e vale só para V5.

<a id="use-another-model-for-pictures-with-references"></a>

## Usar outro modelo para imagens com referências

Alguns modelos de imagem desenham bem só a partir do texto. Outros copiam um rosto ou uma roupa das imagens de referência. Você pode usar os dois: um modelo desenha as suas imagens comuns e repassa ao outro todas as imagens com referências.

Antes de começar, adicione os dois modelos. Veja [Como adicionar um serviço de imagem](#add-an-image-service).

1. Em **Connections**, abra o modelo de imagem que desenha as suas imagens comuns.
2. Em **Connection for pictures with references** (conexão para imagens com referências), escolha o outro modelo de imagem.
3. Clique em **Save** (salvar).

A partir daí, o outro modelo desenha todas as imagens pedidas com uma imagem de referência: um avatar ou uma ficha de personagem, uma roupa, uma imagem de uma entrada de lorebook ou de um local, ou uma imagem existente que você pede para a Professor Mari alterar. Ele usa as próprias configurações, as próprias **Image prompting instructions** (instruções de prompt de imagem) e o próprio perfil de estilo. Um perfil de estilo escolhido para o chat continua tendo prioridade. A Gallery salva o nome do modelo que desenhou a imagem. Uma imagem sem imagens de referência fica com o primeiro modelo.

Se não funcionou: uma linha abaixo do campo avisa quando o outro modelo não aceita imagens de referência. Nesse caso, o primeiro modelo desenha todas as imagens, como acontece quando **This connection** (esta conexão) está selecionada ou depois que você exclui o outro modelo.

A configuração não vale nestes casos:

- **Regenerate image** mantém o modelo que desenhou a imagem ou usa o que você escolher ali.
- **Edit image** e **Inpaint image** usam o modelo que você selecionar ali.
- Com **Send avatar references** (Enviar referências de avatar) desativado, o prompt é escrito com as **Image prompting instructions** do primeiro modelo, mesmo quando uma ficha de personagem vai junto e o outro modelo desenha.
- Alguns agentes baixados pedem as imagens diretamente, então o primeiro modelo desenha todas elas.
- A configuração **Connection for pictures with references** do outro modelo é ignorada.

<a id="queue-media-generation-requests"></a>

## Enfileirar requisições de imagem e vídeo

O botão liga/desliga **Queue image and video requests** (enfileirar requisições de geração de mídia) fica em **Settings → Images & video → Overall generations** (Configurações → Imagens e vídeo → Gerações em geral). Ele vem ativado por padrão.

Com ele ativado, Marinara envia os trabalhos de imagem para cada conta de imagem um de cada vez, e os trabalhos de vídeo para cada conta de vídeo um de cada vez, em filas separadas. Uma imagem e um vídeo da mesma conta podem rodar juntos. As filas valem para todo recurso que pede imagens ou vídeos: o Illustrator, os trackers, os comandos, a galeria, os recursos de Game e os agentes baixados, como o Slurp. Dois modelos com o mesmo endereço e a mesma chave de API dividem uma fila. Contas diferentes continuam rodando ao mesmo tempo. A NovelAI também ganha uma pequena pausa entre os trabalhos e, quando responde que está ocupada, Marinara espera e tenta mais duas vezes.

Mantenha a opção ligada nos serviços que recusam duas requisições simultâneas. Desative apenas se o seu serviço processar muitas requisições ao mesmo tempo e você quiser velocidade.

## Guias relacionados

- [Configuração de workflows do ComfyUI](comfyui.md)
- [Agente Illustrator](illustrator-agent.md)
- [Perfis de estilo de imagem](style-profiles.md)
- [Planos de fundo de cena e a galeria](scene-backgrounds.md)
- [Selfies](../conversation/selfies.md)
- [Provedores de IA compatíveis](../connections/providers-reference.md)
