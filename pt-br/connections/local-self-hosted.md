# Conectar um modelo local ou auto-hospedado

Este guia conecta Marinara Engine a um modelo de IA que roda no seu próprio computador ou servidor, por meio de um programa como Ollama, LM Studio, KoboldCpp ou llama.cpp. Para o modelo pequeno que Marinara roda sozinho, sem servidor separado, veja [Como configurar o Built-in model](local-model.md).

## Criar uma conexão Custom

No aplicativo, esse tipo de conta se chama **OpenAI-compatible** (compatível com OpenAI). Isso quer dizer que o servidor aceita o mesmo formato de requisição da API de chat da OpenAI. Ollama, LM Studio, KoboldCpp e llama.cpp aceitam.

Antes de começar, instale um servidor de modelo, inicie esse servidor e carregue um modelo nele. Por exemplo, baixe o Ollama em `ollama.com` e siga as etapas dele para baixar um modelo. Marinara se conecta ao servidor e não o inicia por você. O servidor responde às requisições em um endereço web no seu computador, chamado endpoint.

1. Clique em **Connections** (Conexões) na barra superior e depois em **Add** (adicionar). A janela **Add account** (adicionar conta) abre.
2. Clique no seu servidor (digite o nome dele em **Search providers** (buscar provedores) ou clique no filtro **Text** (texto)): **Ollama**, **LM Studio**, **KoboldCpp** ou **llama.cpp**. Esses cartões têm a etiqueta **Self-hosted** (auto-hospedado). Para qualquer outro servidor, clique em **OpenAI-compatible address** (endereço compatível com OpenAI).
3. Confira **Server address** (endereço do servidor). Nos quatro servidores citados, ele já vem preenchido. Para outro servidor, digite o endereço dele. Veja a tabela abaixo. Um endereço completo de chat terminado em `/chat/completions` também funciona. Marinara usa a parte antes dele.
4. Deixe **API key (optional)** (chave de API, opcional) vazio. A maioria dos servidores locais não precisa de chave. Para dar um nome à conta, digite um **Name (optional)** (nome, opcional).
5. Clique em **Connect** (conectar). Marinara testa o endereço. **Connected** quer dizer que ele alcançou o servidor.
6. Em **Found in … — use it for:**, marque as tarefas que o seu servidor deve fazer, como **Main** (principal, escreve as respostas dos seus chats), e clique em **Done** (concluir). Ou clique em **Skip** (pular) para manter a conta sem dar uma tarefa a ela. Quando você abre o Add em um chat novo, a janela mostra em vez disso os modelos que o servidor informa: escolha um, ou digite o ID de um modelo em **Search or enter model ID…** (buscar ou digitar o ID do modelo). Para adicionar mais modelos, clique em **⋯** na conta e escolha **Add model** (adicionar modelo).

O painel agora mostra a conta. Teste a conta antes de depender dela (veja [Teste a conexão](#test-the-connection)).

Se não funcionou:

- **Marinara could not reach** o endereço. Confira se o servidor está rodando e se o endereço e a porta batem. **Continue anyway** (continuar mesmo assim) salva a conta sem um teste aprovado.
- O endereço está em outro computador. Veja [Alcançar um servidor em outro computador](#reach-a-server-on-another-computer).

Para um servidor de fala que você roda, como Kokoro ou AllTalk, veja [O seu próprio servidor de fala](../media/tts-setup.md#your-own-speech-server).

## Usar o modelo que estiver carregado no servidor

Um servidor local ou auto-hospedado pode responder com o modelo que está carregado nele, então a conta dele pode ter um modelo **Padrão**. Padrão não envia um nome de modelo. Ele sempre usa o modelo que você carregou no Ollama, LM Studio, KoboldCpp ou llama.cpp, mesmo depois de você trocar de modelo lá.

- Uma conta nova para um servidor no seu computador ou na sua rede começa com um modelo **Padrão**.
- Para adicionar um depois, clique em **⋯** na conta e escolha **Adicionar modelo**. **Padrão** é a primeira linha.
- Use **Padrão** como qualquer outro modelo: atribua a ele uma tarefa como **Principal** na aba **Jobs** (tarefas), ou escolha-o em **Modelo para este chat**.
- Clique em **Padrão** no painel para definir configurações próprias para ele, como os parâmetros e o preset de prompt, do mesmo modo que faria com um modelo com nome.

**Padrão** está disponível para um servidor no seu computador ou na sua rede e para o Grok CLI, que tem um padrão próprio (veja [CLIs de assinatura](subscription-clis.md)). Um serviço de API hospedado precisa de um nome de modelo.

## Endereços dos servidores locais mais comuns

A porta é o canal numerado que o servidor usa no seu computador. `localhost` quer dizer este mesmo computador, então esses endereços funcionam do jeito que estão quando Marinara e o servidor rodam no mesmo computador.

| Servidor | Endereço |
| --- | --- |
| Ollama | `http://localhost:11434/v1` |
| LM Studio | `http://localhost:1234/v1` |
| KoboldCpp | `http://localhost:5001/v1` |
| llama.cpp | `http://localhost:8080/v1` |

Informe apenas um endereço que você mesmo configurou ou em que confia plenamente. Um servidor malicioso poderia interceptar as suas mensagens e chaves de API.

No Windows, um servidor em execução ainda pode ficar bloqueado. Se Marinara não o detecta, o Firewall do Windows Defender pode estar bloqueando o servidor. Abra **Windows Security → Firewall & network protection → Allow an app through firewall** (Segurança do Windows → Firewall e proteção de rede → Permitir um aplicativo pelo firewall) e adicione o Node.js ou o programa do seu servidor.

<a id="test-the-connection"></a>

## Teste a conexão

O **Connect** já verificou o endereço. Você pode testá-lo de novo, e testar também o próprio modelo.

1. No painel **Connections**, clique em **⋯** na conta e escolha **Test** (testar). Ele verifica se o endereço está acessível e mostra quanto tempo levou.
2. Clique no seu modelo no painel. O editor de modelo abre.
3. No cartão **Provider tests** (testes do provedor), clique em **Send test message** (enviar mensagem de teste). Ele envia uma mensagem curta e mostra a resposta.

Se os dois passarem, abra um chat e escolha o modelo em **Model for this chat** (modelo para este chat). Veja [Como escolher um modelo para um chat](connecting-to-a-provider.md#choosing-a-model-for-one-chat).

Se um teste falhar, confira se o servidor está rodando com um modelo carregado e se o endereço e a porta batem exatamente. Para um servidor em outro computador, confira os passos abaixo.

<a id="reach-a-server-on-another-computer"></a>

## Alcançar um servidor em outro computador

Endereços como `localhost` e `127.0.0.1` sempre funcionam. Se o seu servidor de modelo está em outro computador da sua rede, Marinara bloqueia esse endereço privado por padrão. Quem administra o servidor do Marinara pode liberar esse endereço com uma variável de ambiente, uma configuração que o servidor lê ao iniciar.

1. Abra o arquivo `.env` do servidor. Numa instalação normal, ele fica na pasta do projeto Marinara. Para Docker e Podman, veja [Referência de configuração do servidor](../CONFIGURATION.md#edit-the-env-file).
2. Acrescente esta linha:

```
PROVIDER_LOCAL_URLS_ENABLED=true
```

3. Salve o arquivo e reinicie o servidor do Marinara.
4. Use o endereço do outro computador, como `http://192.168.1.50:11434/v1`.

No Android, essa configuração já vem ativada quando você não a define.

## Usar o modelo para decisões

O mesmo modelo pode responder às perguntas de decisão, como as verificações de ativação de agentes, sem carregar uma segunda cópia. Clique em **⋯** no modelo, no painel, e escolha **Use for…** → **Decision**. A opção **Decision** aparece para um modelo OpenAI-compatible que tem um nome de modelo. Veja [Modelos de decisão](decision-models.md#on-a-server-you-already-run).

<a id="requests-go-in-task-order"></a>

## As requisições seguem a ordem das tarefas

Uma conta **OpenAI-compatible** de um servidor no seu próprio computador ou na rede de casa recebe duas requisições por vez do Marinara, na ordem das tarefas: agentes que rodam antes da resposta, depois a resposta, depois agentes que rodam em paralelo ou após ela e, por fim, todo o resto. Uma das duas vagas fica reservada para a resposta, para que um tracker ou um auxiliar de memória nunca faça a resposta esperar atrás dele.

Se o seu servidor roda um número diferente de requisições ao mesmo tempo (por exemplo, `OLLAMA_NUM_PARALLEL` no Ollama, ou a configuração de paralelismo no LM Studio ou KoboldCpp), abra **Edit account** (editar conta) → **More options** (mais opções) e defina **Parallel requests** (requisições paralelas) com o mesmo número. Com duas ou mais, os trackers e as tarefas em segundo plano deixam uma vaga livre para a resposta. Com 1, Marinara envia uma requisição por vez, então uma resposta pode esperar até que um tracker em execução termine. Uma conta de um serviço conhecido, como a OpenAI, que passa por um proxy no seu computador não tem limite até você definir um aqui.

## O botão Treat as local/custom endpoint

Em **Edit model** (editar modelo), um botão liga/desliga chamado **Treat as local/custom endpoint** (tratar como endpoint local ou personalizado) fica em **Local / custom endpoint**. Ele vem desativado por padrão. Esse botão só aparece em modelos antigos que não estão ligados a uma conta. Os modelos que você adiciona agora nunca o mostram.

Ative para um proxy ou um servidor auto-hospedado que não é um serviço conhecido. Ele faz Marinara sempre tentar as chamadas de ferramenta e permite que a Professor Mari use um método de ferramenta reserva (um protocolo de ferramentas em JSON) em vez de depender só das chamadas de ferramenta nativas. Ative se a Professor Mari parar depois de usar uma ferramenta, ou se o seu servidor diz ser compatível com a OpenAI mas não lida bem com chamadas de ferramenta. Se o seu modelo funciona sem ele, deixe desativado.

## Guias relacionados

- [Conectando a um provedor de IA](connecting-to-a-provider.md)
- [Como configurar o Built-in model](local-model.md)
- [Modelos de decisão](decision-models.md)
- [Referência de configuração do servidor](../CONFIGURATION.md)
