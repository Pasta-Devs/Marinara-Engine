# Conectando a um provedor de IA

Para conversar, Marinara Engine precisa de um modelo de IA. Você pode adicionar uma conta de um serviço de IA, colar a chave de API dela e escolher um modelo. A chave de API é um código secreto do serviço que deixa Marinara usar a sua conta naquele serviço. Trate a chave como uma senha. Você também pode usar o [Built-in model](local-model.md) (modelo embutido), um modelo pequeno que roda no seu computador sem chave.

## Como adicionar uma conta

Antes de começar, consiga uma chave de API de um serviço que você quer usar. A janela **Add account** (adicionar conta) tem um link **Where do I find my key?** (onde encontro a minha chave?) para cada serviço. Estas são as páginas que ele abre para os serviços mais comuns.

- OpenRouter (tem modelos gratuitos): `openrouter.ai/keys`
- NanoGPT: `nano-gpt.com/api`
- OpenAI: `platform.openai.com/api-keys`
- Anthropic: `console.anthropic.com/settings/keys`
- Google Gemini: `aistudio.google.com/apikey`

A maioria dos serviços pede que você se cadastre, e alguns pedem que você adicione crédito, antes de a chave funcionar. Para outros serviços, veja [Provedores de IA compatíveis](providers-reference.md). Para usar um modelo no seu próprio computador sem chave, veja [Como configurar o Built-in model](local-model.md).

1. Clique em **Connections** (Conexões) na barra superior. O painel abre à direita. Se você ainda não tem contas, ele pergunta **Where do your models come from?** (de onde vêm os seus modelos?) e mostra alguns serviços. Clique em um serviço (não em **Built-in model**). A janela **Add account** abre na etapa da chave. Vá para o passo 4.
2. Clique em **Add** (adicionar). A janela **Add account** abre com uma lista única de serviços.
3. Clique no serviço que você quer. Digite na caixa **Search providers** (buscar provedores) ou clique em **Text** (texto), **Image** (imagem), **Video** (vídeo), **Voice** (voz), **Decision** (decisão) ou **Music** (música) para filtrar pelo tipo. Cada cartão mostra os tipos que o serviço oferece.
4. Clique em **API key** (chave de API) e cole a sua chave. Clique no botão de olho para conferir se você colou a chave inteira.
5. Clique em **Connect** (conectar). Marinara testa a chave. Quando ela funciona, aparece **Connected** com o número de modelos encontrados.
6. Em **Found in … — use it for:**, cada linha é uma tarefa, como **Main** ou **Images**. Marque as tarefas que devem usar o modelo encontrado pela Marinara. Se o serviço não listar modelos, digite o ID na linha. Clique em **Done** (concluir). Para manter a conta sem atribuir o modelo a uma tarefa, clique em **Skip**.
7. A janela fecha. Uma mensagem diz quais tarefas a conta faz agora ou, depois de **Skip**, quantos modelos ela tem. Para adicionar mais modelos, clique em **⋯** na conta e escolha **Add model** (adicionar modelo).

O passo 6 é diferente quando você abre o Add em um destes lugares:

- **Um chat novo:** a janela mostra os modelos do serviço. Os modelos **Recommended** (recomendados) ficam no topo. Clique em um modelo para adicioná-lo, ou digite um nome em **Search or enter model ID…** (buscar ou digitar o ID do modelo). Se você não sabe qual escolher, fique com um **Recommended**. Dá para trocar depois. Deixe **Make … my Main model** (definir como o meu modelo principal) marcado: Main (principal) é a tarefa de escrever as respostas dos seus chats. Quando você já tem um modelo Main, aparece no lugar um botão **Set … as Main** (definir como principal). Depois clique em **Start chatting** (começar a conversar).
- **O seletor de uma tarefa:** a janela mostra a mesma lista. Adicione um modelo e clique em **Done**. A tarefa passa a usá-lo a partir daí. Para **Decision** e **Voice**, clique primeiro em **Test decision** (testar decisão) ou **Test voice** (testar voz). **Done** só aparece depois que o modelo passa no teste.

O painel mostra a sua conta. O **Connected** do passo 5 já quer dizer que a chave funciona. Se o modelo novo é o seu modelo Main, comece um chat e envie uma mensagem: uma resposta quer dizer que tudo funciona. Se você já tinha um modelo Main e não marcou **Main** no passo 6, os chats novos continuam usando esse modelo. Para usar a conta nova, adicione um modelo a ela (**⋯** → **Add model**) e escolha esse modelo para um chat ou uma tarefa (veja [Como escolher o modelo de cada tarefa](#choosing-the-model-for-each-job)).

Se não funcionou:

- **The key was not accepted. Check that you copied all of it.** Cole a chave de novo e clique em **Try again** (tentar de novo). A chave precisa vir do serviço que você escolheu.
- **The service is busy, or your credit is used up.** Adicione crédito no site do serviço, ou espere e tente de novo.
- **Marinara could not reach** o serviço. Confira a sua conexão com a internet e clique em **Try again**.

### Campos opcionais da conta

A etapa da chave também tem estes campos, a maioria em **More options** (mais opções). Deixe-os vazios, a não ser que você precise deles.

- **Name (optional)** (nome, opcional): o nome mostrado no painel. Se você deixar o campo vazio, Marinara usa o nome do serviço. Uma segunda conta do mesmo serviço recebe os 4 últimos caracteres da chave, como `OpenAI · …a1b2`.
- **Address** (endereço): para onde Marinara envia as requisições. Quando ele está vazio, Marinara usa o endereço do próprio serviço. Preencha só para um proxy, um gateway ou um servidor que você roda. Os serviços que fazem login no seu computador não mostram esse campo. Para um serviço que usa o formato de chat da OpenAI, um endereço completo terminado em `/chat/completions` também funciona. Marinara usa a parte antes dele em todas as requisições.
- **Requests per minute** (requisições por minuto): limita quantas requisições Marinara envia para esta conta a cada minuto. Deixe vazio para não limitar. Os valores permitidos vão de 1 a 600.
- **Parallel jobs** (tarefas em paralelo): quantas requisições rodam ao mesmo tempo. Se você deixar vazio, não há limite. A exceção é uma conta Custom no seu próprio computador ou na rede de casa (ou uma marcada como auto-hospedada), que executa duas requisições por vez. Os valores permitidos vão de 1 a 16. Em **Edit account** (editar conta), a mesma configuração se chama **Parallel requests** (requisições em paralelo). Quando as requisições esperam por uma vaga, a resposta passa na frente do trabalho em segundo plano. Veja [As requisições seguem a ordem das tarefas](local-self-hosted.md#requests-go-in-task-order).

Alguns serviços usam um login no seu computador no lugar da chave. Eles mostram a etiqueta **Sign in** (entrar) e não têm campo de chave. Veja [Conexões por assinatura do Claude, do ChatGPT e do Grok](subscription-clis.md). Para um servidor no seu próprio computador, veja [Conectar um modelo local ou auto-hospedado](local-self-hosted.md). Depois de um teste que falhou, aparece **Continue anyway** (continuar mesmo assim). Ele salva a conta sem um teste aprovado.

<a id="adding-a-music--sound-effects-account"></a>

### Como adicionar uma conta Music & Sound Effects

Uma conta **Music & Sound Effects** (música e efeitos sonoros) compõe música e efeitos sonoros para o Game Mode, para os **Sound Cues** (sinais sonoros) do Roleplay e para agentes como o Gacha Forge. Ela é separada das contas de fala que leem as mensagens em voz alta.

1. Em **Add account**, clique em **Music**. A lista mostra **ElevenLabs**, **SunoAPI** e **Own music server** (servidor de música próprio).
2. Clique no seu serviço.
3. Cole a chave de API dele. Para o **Own music server**, digite primeiro o **Server address** (endereço do servidor). A chave dele é opcional.
4. Clique em **Connect**. Marinara salva a conta sem testar a chave. Os efeitos sonoros ficam ativados. A música fica ativada na **ElevenLabs** e no **Own music server**. A música da SunoAPI fica desativada até você adicionar a URL de callback dela no próximo passo. Com a **ElevenLabs**, a janela fecha e a conta está pronta.
5. Com a **SunoAPI** ou o **Own music server**, o editor de modelo da conta abre. Na SunoAPI, preencha o campo **SunoAPI music callback URL** (URL de callback de música da SunoAPI) e ative **Music generation** (geração de música). No seu próprio servidor, escolha o **Generation API format** (formato da API de geração) e preencha os caminhos dos endpoints. Depois salve.

A sua primeira conta Music & Sound Effects vira a padrão, que é a usada pela opção **Use the default Music & Sound Effects account** (usar a conta padrão de música e efeitos sonoros) da configuração de Game. Para conferir a chave, abra o modelo da conta com **Edit model** (editar modelo) e clique em **Generate test music** (gerar música de teste). Cada faixa de teste pode custar dinheiro no seu serviço. Para os detalhes de cada serviço, veja [Música e efeitos sonoros](providers-reference.md#music--sound-effects).

### Como começar um chat sem conta

Se você começar um chat antes de ter um modelo, Marinara abre primeiro a janela **Add account**. Depois do **Connect**, clique em um modelo e depois em **Start chatting**.

## O painel Connections

Você gerencia as contas no painel **Connections**. Ele tem três abas no topo:

| Aba | O que mostra |
| --- | --- |
| **Accounts** (contas) | Suas contas, cada uma com os modelos salvos abaixo dela. Veja [Organizando as conexões](organizing-connections.md). |
| **Jobs** (tarefas) | Qual modelo faz cada tarefa. Veja [Como escolher o modelo de cada tarefa](#choosing-the-model-for-each-job). A aba recebe uma marca quando uma tarefa precisa de atenção. |
| **Built-in** (embutidos) | Os modelos que Marinara executa neste dispositivo, em **On this device** (neste dispositivo), e os servidores de modelos encontrados no computador. Veja [Configuração do modelo embutido](local-model.md). No celular, a aba só aparece quando tem algo para mostrar. |

A aba **Accounts** tem estes controles no topo:

- **Add**, que abre **Add account**, e **Import / Export** (importar / exportar), que abre **Import / Export Connections** (importar / exportar conexões). Veja [Exportar e importar](organizing-connections.md#export-and-import).
- Uma caixa de busca, **Search N models** (buscar N modelos), que filtra a lista enquanto você digita.
- **Sort accounts** (ordenar contas), ao lado da caixa de busca, e **More actions** (mais ações, os três pontos), com **Select models** (selecionar modelos), **Export all accounts** (exportar todas as contas), recolhimento, agrupamento e configurações de etiquetas.
- **New Folder** (nova pasta). Veja [Pastas](organizing-connections.md#folders).

Uma **conta** é uma chave, um login ou um endereço salvo para um serviço. Se você usa duas chaves do mesmo serviço, tem duas contas. Um **modelo** é um modelo de IA que você salvou a partir de uma conta. Cada modelo salvo guarda as próprias configurações.

<a id="choosing-the-model-for-each-job"></a>

## Como escolher o modelo de cada tarefa

Uma tarefa é algo que um modelo faz por você. **Main** escreve as respostas dos seus chats, **Agents** (agentes) roda os agentes auxiliares, e outras tarefas geram imagens, falam ou respondem a perguntas de sim ou não para os agentes.

Para ver todas as tarefas, clique na aba **Jobs** do painel **Connections**. Uma tarefa que segue Main usa o modelo Main. Uma tarefa com problema, como um modelo cuja conta está desativada, aparece com seu próprio modelo e um botão para corrigir. A aba **Jobs** lista as tarefas nesta ordem:

| Parte | O que lista |
| --- | --- |
| **Main** | O modelo Main e, quando houver, o modelo **If it fails** (se falhar) dele. |
| **Own model** (modelo próprio) | As tarefas com um modelo próprio e as tarefas com um problema para corrigir. |
| **Follow Main** (seguir o principal), **Follow Agents** (seguir os agentes) | As tarefas que usam o modelo Main ou o modelo dos agentes, como botões pequenos. |
| **Off** | As tarefas que ainda não têm modelo, como botões pequenos. **Pick** (escolher) quer dizer que as suas contas têm modelos para a tarefa. **Add** quer dizer que elas não têm nenhum, e **Set up** (configurar) quer dizer que a tarefa precisa que algo seja instalado antes. |

Além de Main, Agents e das tarefas de mídia, a página tem **Image reading** (leitura de imagens) e **Schedules** (agendas). **Schedules** é o modelo que escreve as agendas dos personagens (veja [Agendas](../conversation/schedules.md)); enquanto não tiver um modelo, segue o modelo do chat e depois Main. Cada tarefa aparece uma vez na página. Clique na aba **Accounts** para voltar à lista.

Para trocar o modelo de uma tarefa, clique na linha ou no botão dela. Abre **Model for** (modelo para) aquela tarefa, exceto em três linhas. **Decision** e **Embeddings** abrem os próprios controles (veja [Modelos de decisão](decision-models.md) e [Provedores de IA compatíveis](providers-reference.md#embeddings)). **Dictation** (ditado: fala para texto) abre a configuração de fala. As linhas **Main**, **Agents**, **Decision**, **Voice**, **Dictation** e **Image reading** (leitura de imagens) também têm um ícone de controles deslizantes que abre a janela de configurações. A janela de configurações de **Image reading** contém as instruções que Marinara envia ao modelo (veja [Descrição de imagens](../prompts/generation-parameters.md#what-the-reading-model-is-asked)). Escolher um modelo de **Voice** ativa a síntese de fala.

Em **Model for**:

1. Olhe a lista.
2. Clique em um modelo. A lista mostra esse modelo em **Now** (agora), depois os seus modelos em **Starred** (com estrela) e depois os seus modelos salvos por conta. Clique em uma conta para ver os modelos dela. Digite em **Search all models or paste a model ID** (buscar em todos os modelos ou colar o ID de um modelo) para buscar em todas as contas ao mesmo tempo. Não é preciso salvar um modelo antes.

**If it fails** (se falhar), no topo da janela, escolhe um segundo modelo, que responde quando o primeiro falha. O menu **More actions**, embaixo, tem **Add account**, que abre a janela Add.

### Quando um recurso precisa de um modelo

Um recurso que não funciona sem um certo tipo de modelo mostra o rótulo **Needs an image model** (ou o equivalente para vídeo, áudio, decisão ou chat). Você vê o rótulo no card do agente no painel **Agents**, em **Chat Settings** (configurações do chat), no editor de agente e nas janelas de imagem e de vídeo. Clique em **Set up** (configurar) ao lado dele e escolha um modelo ou abra **More actions**, embaixo, e clique em **Add account**. O rótulo some quando a tarefa ganha um modelo.

## Como testar uma conta

O **Connect** já testa a chave. Para testar de novo depois, abra o menu **⋯** da conta no painel e clique em **Test** (testar). O editor da conta (**Edit account**) tem **Test account** (testar conta), que verifica a chave e o endereço do jeito que você digitou, antes de salvar.

<a id="choosing-a-model-for-one-chat"></a>

## Como escolher um modelo para um chat

Um chat novo usa o seu modelo **Main**. Para dar a um chat um modelo diferente, clique no botão de modelo na caixa de mensagem (o ícone de link, com o nome do modelo atual), ou use o campo **Model** (modelo) em **Chat Settings → Connection**. Os dois abrem **Model for this chat** (modelo para este chat):

- **Now** mostra o modelo que o chat usa, com as tarefas dele, como **Main**, ao lado do nome completo e a conta abaixo. **Now** permanece visível enquanto uma conta ou **Starred** estiver aberta. No celular, o seletor aberto em **Chat Settings** oculta **Now** quando a tela tem pouca altura, o texto é grande ou o teclado está aberto, para caberem mais modelos. A lista continua marcando o modelo atual.
- **Starred** lista os modelos com estrela. Depois, **Recent** (recentes) lista os últimos modelos que você escolheu neste dispositivo. **Edit order** (editar ordem) ajusta a ordem de **Starred**. Veja [Modelos com estrela](organizing-connections.md#starred-models).
- **Search models or paste an ID…** (buscar modelos ou colar um ID) busca em todas as contas. Com uma conta aberta, a busca abrange só essa conta. Clique em **Search all accounts** (buscar em todas as contas) para buscar nas outras.
- Clique em uma conta para ver os modelos dela: primeiro **Starred**, depois **Saved** (salvos, os modelos que você salvou, com configurações próprias) e depois o resto. Uma lista longa começa recolhida em **Browse all N models** (ver todos os N modelos). Clique nele para mostrar todos os modelos.
- A lista de contas segue **Group by account** (agrupar por conta) ou **Group by folder** (agrupar por pasta). Quando a lista é agrupada por pasta, cada conta aparece na pasta dela.
- O seletor abre onde você o deixou neste dispositivo: **Starred**, uma conta ou uma pasta.
- Numa lista longa, botões como **Claude**, **GPT** e **DeepSeek** mostram uma família de modelos por vez. **All** (todos) mostra todos os modelos de novo. A caixa de busca ignora esses botões.
- Na linha de baixo estão **Follow Main**, **Shuffle** (sortear) e **More actions**. **Follow Main** limpa a escolha do chat e aparece pressionado enquanto o chat segue Main. **Shuffle** sorteia um modelo da lista. **More actions** inclui **Add account** e as opções de visualização do menu **⋯** do painel Connections: **Show cost badges**, **Prices, plan badges and balances** (preços, selos de planos e saldos) e, enquanto a lista de contas estiver visível, **Group by account** e **Group by folder**. Uma mudança aqui também altera o painel.

Uma escolha muda só aquele chat. A mensagem que aparece depois de uma escolha oferece **Make it my Main model** (tornar este o meu modelo principal) e **Undo** (desfazer). Para desativar esse aviso, abra **Connections → Jobs**, clique no botão de configurações em **Main** e desative **Show model switch notice** (mostrar aviso de troca de modelo). No Game Mode, o campo aparece como **Game Master model**.

## Erros comuns

Se um teste ou uma mensagem falhar, comece verificando estes pontos:

- Uma chave errada ou vencida. Clique em **⋯** na conta, escolha **Replace key** (substituir a chave) e cole a chave de novo. Uma conta sem chave mostra **Needs key**.
- Uma conta desligada. Ela mostra **Off**. Clique em **Turn on** (ativar) no menu **⋯** dela.
- Uma chave de outro serviço. Cada serviço precisa da própria chave.
- Um **Address** bloqueado. Deixe o campo vazio para usar o endereço do próprio serviço.

Para mais soluções, veja [Solução de problemas do Marinara Engine](../TROUBLESHOOTING.md).

## Guias relacionados

- [Organizando as conexões](organizing-connections.md)
- [Provedores de IA compatíveis](providers-reference.md)
- [Conexões por assinatura do Claude, do ChatGPT e do Grok](subscription-clis.md)
- [Conectar um modelo local ou auto-hospedado](local-self-hosted.md)
