# Ferramentas personalizadas e chamada de funções

Uma ferramenta personalizada (também chamada de função) permite que a IA execute uma pequena ação durante um chat. A ação pode devolver um texto fixo, chamar um endereço web ou rodar um script curto no servidor. Use uma quando quiser que a IA consulte ou calcule algo em vez de chutar.

A chamada de funções significa que a IA pede ao aplicativo que execute uma ação e depois usa o resultado na resposta. Marinara já vem com ferramentas integradas, como rolagens de dados, busca em lorebook e atualizações do estado do jogo. As suas ferramentas personalizadas funcionam ao lado delas. Uma ferramenta personalizada não fica presa a um card de personagem. Você a ativa em um chat ou a anexa a um agente (um ajudante que roda junto com o seu chat).

> **Observação:** as ferramentas precisam de uma conexão que tenha suporte a elas. As conexões de assinatura do Claude e do Grok ignoram definições de ferramentas, então **Chat settings** (configurações do chat) mostra um aviso e desativa os controles de ferramentas para elas. Os comandos de texto e as tags de dados continuam funcionando.

## Criar uma ferramenta

Antes de começar, abra o painel **Presets** pela barra superior. As ferramentas ficam na aba **Tools** (ferramentas) dele. Se você abrir Marinara de outro dispositivo, primeiro salve o segredo de administrador em **Settings → Advanced → Server & updates → Admin access** (Configurações → Avançado → Servidor e atualizações → acesso de administrador). Ele precisa coincidir com o `ADMIN_SECRET` do servidor; veja a [Referência de configuração do servidor](../CONFIGURATION.md).

Para uma primeira tentativa, escolha **Static result** (resultado estático): ele não precisa de mais nada.

<a id="creating-a-tool"></a>

1. Abra **Presets → Tools** pela barra superior.
2. Clique em **Add** (adicionar). Um editor de ferramenta em branco se abre.
3. Digite um nome em snake_case minúsculo, como `check_weather`. Esse é exatamente o nome que a IA chama. Ele começa com uma letra minúscula e depois usa letras minúsculas, números e sublinhados.
4. Preencha **Description** (descrição). Escreva o texto como uma instrução para a IA, porque a IA o lê para decidir quando chamar a ferramenta. Exemplo: `Get the current weather for a city the user names.`
5. Adicione os parâmetros de que a ferramenta precisa (veja [Adicionar parâmetros](#add-parameters)).
6. Escolha um **Execution type** (tipo de execução): **Static result**, **Webhook** ou **Script**.
7. Preencha o campo desse tipo (veja [Escolher um tipo de execução](#choose-an-execution-type)).
8. Clique em **Save** (salvar). Um aviso verde **Saved** pisca perto do botão.

Regras para nomes e descrições:

- O nome tem de 1 a 100 caracteres. A descrição tem de 1 a 500 caracteres.
- Duas ferramentas não podem ter o mesmo nome, e uma ferramenta não pode usar um nome integrado, como `roll_dice`, `update_game_state`, `set_expression`, `trigger_event`, `search_lorebook`, `web_search`, `web_fetch` ou `update_about_me`. Um conflito mostra uma mensagem como `"your_name" is a reserved built-in tool name.`
- Se você sair do editor com alterações não salvas, uma faixa oferece **Keep editing** (continuar editando), **Discard** (descartar) ou **Save & close** (salvar e fechar).

### Gerencie as suas ferramentas

No topo da aba **Tools** ficam estes botões:

- **Add**, que cria uma ferramenta
- **Import / Export** (importar / exportar), que abre a janela **Import / Export tools** (importar / exportar ferramentas)

Abaixo dos botões, **Search tools** (buscar ferramentas) pesquisa nos nomes e nas descrições das ferramentas. Ao lado, **More actions** (mais ações, **…**) tem **Select tools** (selecionar ferramentas) e **Export tools to ZIP** (exportar ferramentas para ZIP), esmaecido quando você não tem ferramentas.

Cada ferramenta da lista mostra:

- o nome, o tipo, a quantidade de parâmetros e a descrição
- um botão liga/desliga
- **Edit tool** (editar ferramenta) e **Delete tool** (excluir ferramenta)

Arraste uma ferramenta pela alça para reordenar a lista. A ordem serve só para exibição. Durante uma busca, você não pode arrastar as ferramentas. Sem ferramentas, a lista mostra **No tools yet**.

### Organizar ferramentas em pastas

1. Clique em **New folder** (nova pasta) e dê um nome à pasta.
2. Clique no ícone de pasta na linha de uma ferramenta para abrir **Move to folder** (mover para a pasta).
3. Escolha a pasta. Para tirar uma ferramenta de uma pasta, escolha **No folder (top level)** (sem pasta, nível superior).

Clique no nome de uma pasta para expandi-la ou recolhê-la. Desligue a pasta para pausar suas ferramentas. A IA deixa de receber essas ferramentas em todos os chats e elas ficam indisponíveis nas listas de ferramentas de chats e agentes. O cabeçalho mostra **Paused** (pausada). Cada ferramenta mantém a posição do próprio botão liga/desliga. Uma ferramenta ligada em uma pasta pausada aparece com o botão cinza e a etiqueta **Paused by folder** (pausada pela pasta). Ao retomar a pasta, as ferramentas ligadas voltam a ficar disponíveis e as desligadas continuam desligadas. Uma pasta dentro de uma pasta pausada também fica pausada. Excluir a pasta move suas ferramentas para a pasta onde ela estava, ou para o nível superior, onde cada uma segue o próprio botão liga/desliga. As pastas podem conter pastas: veja [Pastas dentro de pastas](../characters/library-organization.md#folders-inside-folders).

Quando há pastas, a lista agrupa as ferramentas por pasta. Clique em **Manual order** (ordem manual) para ver a lista completa e arrastar as ferramentas pelas alças.

### Alterar várias ferramentas de uma vez

1. Abra **More actions** (**…**) e escolha **Select tools**.
2. Marque as ferramentas que você quer alterar ou marque **Select all** (selecionar tudo).
3. Clique em **Enable** (ativar), **Disable** (desativar) ou **Move** (mover). Você também pode exportar ou excluir a seleção.

**Enable** altera os botões de cada ferramenta. Retome uma pasta pausada para disponibilizar suas ferramentas novamente.

<a id="add-parameters"></a>

## Adicionar parâmetros

Os parâmetros são os valores de entrada que a IA envia quando chama a sua ferramenta. Cada um tem um nome, um tipo, uma marcação de obrigatório e uma descrição.

1. No grupo **Parameters** (parâmetros), clique em **Add parameter** (adicionar parâmetro).
2. Digite um nome, como `city`.
3. Escolha um tipo: `string`, `number`, `boolean`, `array` ou `object`.
4. Ative **Required** (obrigatório) se a IA sempre precisar enviar esse valor.
5. Escreva uma descrição que diga à IA o que o valor significa, como `The city name to look up, such as Tokyo.`
6. Opcional: em um parâmetro `string` ou `number`, liste em **Allowed values** (valores permitidos) os valores que a IA pode enviar. Digite-os separados por vírgulas, como `celsius, fahrenheit`, e pressione Enter. Deixe o campo vazio para aceitar qualquer valor.

A IA vê a lista quando chama a ferramenta. Se ela enviar outro valor, Marinara recusa a chamada e informa à IA os valores permitidos, para que ela possa tentar de novo. As maiúsculas contam: `Celsius` não é `celsius`. Para remover um valor, clique no **×** ao lado dele. Mudar o tipo apaga a lista.

> **Observação:** os modelos Gemini não conseguem ler uma lista de números. Escreva os números também na descrição, para que a IA os conheça antes da primeira chamada.

Adicione mais linhas com **Add parameter** ou remova uma linha com o botão de menos dela. Uma linha com o nome vazio é descartada quando você salva.

Se a IA parece nunca chamar uma ferramenta importada, os parâmetros dela podem ser inválidos, e então o aplicativo ignora a ferramenta sem avisar você. Exclua os parâmetros e adicione-os de novo à mão.

<a id="choose-an-execution-type"></a>

## Escolher um tipo de execução

### Static result

Uma ferramenta **Static result** devolve o mesmo texto toda vez. Ela não precisa de nenhum serviço externo. O cartão dela diz **Returns a fixed string when called.**

O único campo é **Static result**, uma caixa de várias linhas. Se você deixá-la vazia, a ferramenta devolve `OK`.

Exemplo: uma ferramenta chamada `store_hours`, sem parâmetros, com este **Static result**:

```text
We are open Monday to Friday, 9am to 5pm. We are closed on weekends.
```

Quando a IA chama `store_hours`, ela recebe esse texto junto com o nome da ferramenta e os argumentos que enviou, e pode informar o seu horário ao usuário.

### Webhook

Uma ferramenta **Webhook** envia a chamada para um endereço web e devolve a resposta desse serviço à IA. Um webhook é um endereço que recebe dados e devolve dados. O cartão dela diz **Sends a POST request to an external URL.**

O único campo é **Webhook URL**. O aplicativo envia uma requisição POST, que é uma forma de mandar dados para um serviço web. O corpo é JSON, um formato de texto simples para dados estruturados, com este formato:

```json
{ "tool": "your_tool_name", "arguments": { ... } }
```

Se você ativar **Include hidden chat context** (incluir o contexto oculto do chat), o corpo também traz um valor `context`. O serviço responde com JSON ou texto simples, e essa resposta volta para a IA.

Um endereço de webhook costuma conter um token secreto, então, depois que você salva, **Webhook URL** mostra pontos no lugar do endereço. Deixe os pontos para manter o endereço salvo ou troque-os por um novo endereço.

Exemplo: uma ferramenta chamada `check_weather` com um parâmetro obrigatório do tipo string, `city`, e este **Webhook URL**:

```text
https://api.example.com/weather
```

Quando a IA a chama com `city` valendo Tokyo, o seu serviço consulta a previsão do tempo e responde, e a IA usa a resposta na mensagem dela.

Limites:

- A resposta tem limite de 512 KB.
- Cada chamada tem um tempo limite. O padrão é 60 segundos (`CUSTOM_TOOL_TIMEOUT_MS`).
- Por padrão, só endereços `https://` são aceitos. Endereços privados e locais, como `localhost` ou um endereço da rede doméstica, ficam bloqueados até que um administrador do servidor os libere. Veja a [Referência de configuração do servidor](../CONFIGURATION.md).
- Se a chamada falhar ou estourar o tempo limite, a IA recebe um resultado de erro e o chat continua.

Se não funcionou: confira se o endereço começa com `https://` e se está acessível. Um endereço local continua bloqueado, a menos que o administrador o libere. Um serviço lento pode bater no limite de 60 segundos.

### Script

Uma ferramenta **Script** roda um trecho curto de JavaScript no servidor e devolve o resultado. JavaScript é uma linguagem de programação comum. O cartão dela diz **Runs a JavaScript expression server-side.**

As ferramentas de script vêm desativadas por padrão. Se o seu servidor não as ativou, o cartão **Script** fica esmaecido e uma nota abaixo dele diz **Script tools are disabled on this server.** (as ferramentas de script estão desativadas neste servidor). Para ativá-las, o administrador do servidor adiciona esta linha ao arquivo `.env` do servidor. Ela vale em instantes, sem reiniciar:

```text
CUSTOM_TOOL_SCRIPT_ENABLED=true
```

Quando o aplicativo do celular roda Marinara no próprio celular, em vez disso ative **Run custom script tools** (executar ferramentas de script personalizadas) em **Settings → Advanced → Custom script tools** (Configurações → Avançado → Ferramentas de script personalizadas). A mudança vale na hora.

O único campo é **Script body** (corpo do script). O script lê `args` (os valores que a IA enviou) e precisa devolver um resultado com `return`. `JSON`, `Math` e `Date` estão disponíveis.

Exemplo: uma ferramenta chamada `add_numbers` com dois parâmetros obrigatórios do tipo number, `x` e `y`, e este **Script body**:

```js
const result = args.x + args.y;
return { sum: result };
```

Quando a IA a chama com `x` valendo 2 e `y` valendo 3, a ferramenta devolve a soma 5. Se o script lançar um erro, a IA recebe um resultado de erro.

Para acompanhar o que um script faz, escreva no console dele com `console.log`, `console.info`, `console.debug`, `console.warn` ou `console.error`:

```js
console.log("Adding", args);
```

A IA nunca vê essa saída. Você a encontra em dois lugares:

- No log do servidor, com o nome da ferramenta. `console.warn` e `console.error` geram um aviso, que o log mostra por padrão. Os outros três só aparecem no nível `debug`. Veja [Níveis de log](../CONFIGURATION.md#logging-levels).
- Junto do erro, em **Recent failures** (falhas recentes) da ferramenta, se a chamada falhou. Veja [Como uma ferramenta se sai nos seus chats](#see-how-a-tool-does-in-your-chats).

Marinara guarda as primeiras 20 mensagens de console de cada chamada e até 512 caracteres de cada mensagem, mesmo quando o script lança um erro ou atinge o tempo limite. `args` e `context` podem conter texto do seu chat, então confira o log antes de compartilhá-lo.

Um script roda código de verdade no seu servidor, dentro de uma sandbox (uma área isolada que limita o que o código pode fazer):

- Sem acesso à rede e sem acesso a arquivos.
- Sem acesso a variáveis de ambiente nem a segredos do servidor.
- Um tempo limite. O padrão é 60 segundos.

A sandbox não é um isolamento completo do sistema operacional. Quem consegue criar ferramentas ainda pode escrever um script que desperdiça CPU ou memória. Ative as ferramentas de script apenas em servidores de confiança e tenha cuidado com scripts escritos por outras pessoas.

Se não funcionou: quando o cartão **Script** estiver esmaecido, peça ao administrador para definir `CUSTOM_TOOL_SCRIPT_ENABLED=true`. Quando Marinara roda no celular, em vez disso ative **Run custom script tools**.

### Incluir o contexto oculto do chat

As ferramentas **Webhook** e **Script** podem receber dados extras do chat que a IA não vê como entradas da ferramenta. Ative **Include hidden chat context** no editor da ferramenta (desativado por padrão). A sua ferramenta então recebe um valor `context` que pode incluir:

- o modo do chat
- o nome da persona ativa e os nomes dos personagens
- as variáveis salvas do chat
- no Game mode, o estado do jogo

Assim, uma ferramenta personaliza o resultado sem que a IA precise passar todos esses dados.

## Ativar ferramentas em um chat

Criar uma ferramenta não faz a IA usá-la. Você também precisa ativar o uso de ferramentas no chat.

1. Abra um chat e depois abra **Chat settings**.
2. Abra a seção **Function calling** (chamada de funções), que tem o ícone de chave inglesa.
3. Ative **Enable tool use** (permitir o uso de ferramentas). A descrição dela diz **Allow AI to call functions (dice rolls, game state, etc.)**. Em um chat novo, ela vem desativada.
4. Confira se funciona: pergunte à IA algo que a sua ferramenta responde, como "What are your store hours?" no exemplo de `store_hours`. A resposta deve usar o texto da ferramenta.

Com **Enable tool use** ativado e nada adicionado abaixo dele, o chat pode usar todas as ferramentas ativadas globalmente que sejam compatíveis com ele: as ferramentas integradas e cada ferramenta personalizada cujo botão liga/desliga está ativado na aba **Tools**. Os chats de Game também precisam de **Let the GM search lore** (permitir que o GM busque lore) para `search_lorebook`.

> **Nota:** Algumas ferramentas integradas ficam desativadas até você marcá-las, mesmo com **Enable tool use** ativado. Uma delas é `web_fetch`, que permite à IA escolher qual endereço da web ler. As ferramentas do Spotify funcionam da mesma forma.

Para limitar um chat a um conjunto escolhido:

1. Clique em **Add functions** (adicionar funções). Abre-se um seletor com um campo de busca que procura só pelo nome das ferramentas.
2. Marque as ferramentas que quiser. A lista mistura ferramentas integradas e personalizadas. Cada marcação vale na hora.

Depois que você adiciona qualquer ferramenta, só essas ferramentas funcionam naquele chat. **New custom function** (nova função personalizada), ao lado de **Add functions**, abre o editor de ferramentas.

Os chats de Game podem usar uma conexão separada para o planejamento de ferramentas. Veja [Planejamento opcional de ferramentas e buscas de lore](../game/getting-started.md#optional-tool-planning-and-lore-searches) para saber o custo e o funcionamento.

Se não funcionou: confirme que **Enable tool use** está ativado, que a ferramenta está na lista do chat, se você adicionou ferramentas específicas, e que o botão liga/desliga da ferramenta na aba **Tools** está ativado. Uma **Description** mais clara e descrições de parâmetros mais claras ajudam a IA a decidir quando chamá-la.

## Anexar ferramentas a um agente

Você também pode dar uma ferramenta a um agente, em vez de a um chat.

1. Abra o painel **Agents** (agentes) e abra um agente.
2. Abra o grupo **Tools / Function calling** dele.
3. Ative as ferramentas que esse agente pode usar.

Você ainda precisa ativar **Enable tool use** na seção **Function calling** do chat. O rodapé do editor de agentes lembra você disso. Para agentes em geral, veja [Como criar agentes personalizados](../agents/custom-agents.md).

<a id="see-how-a-tool-does-in-your-chats"></a>

## Como uma ferramenta se sai nos seus chats

Marinara pode contar quantas vezes a IA chama cada ferramenta personalizada e quantas vezes uma chamada falha. Assim você descobre se a IA envia valores errados ou se é a própria ferramenta que não funciona.

1. Vá em **Settings → Advanced → Features** (Configurações → Avançado → Funcionalidades) e ative **Lorebook and tool stats** (estatísticas de lorebooks e ferramentas). A opção vem desativada por padrão, e só são contadas as chamadas feitas enquanto ela está ativada.
2. Use a ferramenta em um chat ou por meio de um agente.
3. Abra **Presets → Tools** e clique na ferramenta. O grupo **Usage** (uso), no fim do editor, mostra **Calls** (chamadas), **Failed calls** (chamadas com falha) e **Last call** (última chamada).

**Recent failures** lista os últimos cinco erros, do mais recente para o mais antigo. Cada um mostra o horário e os argumentos, que são os valores que a IA enviou. Argumentos longos são cortados. Se um script escreveu no console antes de falhar, clique em **Console output** (saída do console) para ler o que ele escreveu. Na lista de ferramentas, uma marca vermelha aparece ao lado de cada ferramenta que tem chamadas com falha.

Um erro que começa com `Invalid arguments` significa que a IA enviou valores errados e, por isso, a ferramenta não foi executada. Descreva os parâmetros com mais clareza ou desative **Required** em um valor que a ferramenta possa dispensar. Depois clique em **Clear stats** (limpar estatísticas) para recomeçar as contagens.

Excluir uma ferramenta exclui as estatísticas dela. Uma ferramenta exportada não as inclui.

O log do servidor também recebe um aviso a cada chamada com falha, mesmo com o botão liga/desliga desativado. O aviso informa a ferramenta, o tipo dela e o erro, mas nunca o endereço de um webhook. Os argumentos só aparecem no log no nível `debug`. Veja [Níveis de log](../CONFIGURATION.md#logging-levels).

## Exportar e importar ferramentas

- Para exportar uma ferramenta, abra-a e clique em **Export tool** (exportar ferramenta). Isso salva um arquivo `.json`.
- Para exportar algumas ferramentas, clique em **Import / Export**, depois em **Export** (exportar), e marque as ferramentas. Para exportar todas, abra **More actions** (**…**) e escolha **Export tools to ZIP**.
- Para importar, clique em **Import / Export**, depois em **Import** (importar), e escolha um arquivo `.json` ou `.zip`. Uma mensagem informa quantas ferramentas foram importadas.

Uma exportação deixa de fora cada **Webhook URL** salva. Depois de importar uma ferramenta de webhook, informe o endereço dela de novo.

As ferramentas de webhook e de script importadas são sempre salvas desativadas, com **Include hidden chat context** desligado, mesmo que o arquivo peça um dos dois. Marinara então mostra o tipo, o endereço do webhook e as permissões que o arquivo pediu. Abra cada ferramenta importada, inspecione-a e ative-a só se confiar nela. As ferramentas estáticas mantêm o estado de ativação importado.

Uma importação ignora qualquer ferramenta cujo nome conflite com uma ferramenta existente ou integrada. Os pacotes de agente não incluem ferramentas personalizadas: exporte-as e revise-as separadamente e anexe-as depois de importar o agente.

## Guias relacionados

- [Como criar agentes personalizados](../agents/custom-agents.md)
- [Integração com o Home Assistant](../integrations/home-assistant.md)
- [Referência de configuração do servidor](../CONFIGURATION.md)
