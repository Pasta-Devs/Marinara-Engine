# Como criar agentes personalizados

Um agente personalizado é um ajudante que você mesmo escreve: as instruções são suas, assim como a decisão de quando ele roda e do que ele pode alterar. Crie um quando nenhum [agente para download](built-in-agents.md) fizer o que você quer. Se um agente instalado chegar perto, passe o mouse sobre o cartão dele no painel **Agents** (agentes) e clique em **Copy agent** (copiar agente) para ganhar uma cópia editável.

Antes de começar: leia [Agentes: ajudantes de IA para os seus chats](agents-overview.md). Criar um agente não faz ele rodar. Depois, você adiciona o agente a um chat. Os agentes personalizados funcionam em todos os modos de chat.

## Como criar um agente personalizado

1. Abra o painel **Agents**.
2. Clique em **Add** (o ícone de mais), perto do topo. O editor de agentes abre em tela cheia.
3. Digite um nome no campo de título, por exemplo `Weather Reporter`.
4. Preencha **Description** (descrição) e **Author** (autor).
5. Escolha uma **Pipeline Phase** (veja [Pipeline Phase](#pipeline-phase)).
6. Ative os poderes de que ele precisa em **Custom Agent Abilities**.
7. Escolha um **Result Type** que combine com o que o agente produz. Se estiver em dúvida, escolha **Context Injection**. Ele não exige nenhuma habilidade nem um formato de saída rígido.
8. Escreva as instruções do agente em **Prompt Template** (modelo de prompt).
9. Clique em **Save** na barra superior. Um selo verde **Saved** aparece.

O agente passa a aparecer na seção **Custom Agents** do painel **Agents**. Para usar o agente, abra um chat, vá em **Chat Settings** (configurações do chat), ative **Enable Agents** e adicione o agente pela seção **Custom Agents**.

## Pipeline Phase

A **Pipeline Phase** (fase do fluxo) define quando o agente roda.

- **Pre-Generation**: antes da resposta. Pode acrescentar contexto ou alterar o prompt.
- **Parallel**: ao mesmo tempo que a resposta. Não enxerga a resposta pronta.
- **Post-Processing**: depois da resposta. Consegue ler a resposta e, em alguns tipos de resultado, editá-la.

Certos tipos de resultado forçam uma fase. **Text Rewrite** muda a fase para **Post-Processing**. **Prompt Patch** e **Character Activity** mudam a fase para **Pre-Generation**.

Os agentes de Post-Processing ganham também uma seção **Turn Data Access**, com dois botões liga/desliga: **Pre-generation injections** e **Parallel agent results**. Ative-os para que o agente leia o que os outros agentes produziram no mesmo turno.

## Custom Agent Abilities

As habilidades são poderes que você escolhe ativar. Cada uma fica bloqueada até você ligar o botão liga/desliga dela.

- **Create lorebooks** (Criar lorebooks): criar um novo lorebook feito pelo agente quando a saída de lore dele não tem destino.
- **Edit lorebooks** (Editar lorebooks): escrever entradas de lorebook ou devolver resultados de atualização de lorebook.
- **Edit chat messages** (Editar mensagens do chat): substituir o texto da mensagem gerada ou acrescentar opções de continuação a ele.
- **Edit trackers** (Editar trackers): atualizar o estado de trackers de jogo, de personagem, de persona ou personalizados.
- **Change frontend styling** (Mudar o estilo da interface): aplicar um estilo visual temporário durante a geração.
- **Change chat backgrounds** (Mudar os planos de fundo do chat): trocar e salvar o plano de fundo de um chat.
- **Change character sprites** (Mudar os sprites dos personagens): trocar as expressões de personagem e de persona mostradas no chat.
- **Control media playback** (Controlar a reprodução de mídia): controlar o Spotify, o YouTube ou a música local.
- **Control haptic devices** (Controlar dispositivos hápticos): enviar comandos limitados para um dispositivo háptico conectado.
- **Edit About Me details** (Editar os detalhes de Sobre mim): alterar o texto de About Me específico do chat. Mudanças no card público continuam exigindo a sua aprovação.
- **Trigger image generation** (Acionar a geração de imagens): enviar um prompt de imagem para o gerador de imagens.
- **Access vectors and embeddings** (Acessar vetores e embeddings): usar contexto de vetores. Os vetores permitem que Marinara busque texto por significado.
- **Edit the main prompt** (Editar o prompt principal): editar o prompt enviado ao modelo principal.
- **Create character cards** (Criar cards de personagem): propor um novo card de personagem. Ele só é salvo depois que você revisa e aceita.
- **Choose active chat characters** (Escolher os personagens ativos do chat): escolher quais personagens anexados ficam ativos na resposta atual de Conversation ou de Roleplay.

Ao ativar **Edit lorebooks**, surge uma seção **Lorebook Writer**. Ative **Allow lorebook entry writes** e escolha um lorebook em **Target lorebook**. O agente só consegue escrever nesse lorebook.

## Result Type

O **Result Type** (tipo de resultado) diz a Marinara como interpretar a resposta do agente. A maioria dos tipos espera JSON, um formato de texto escrito com chaves e aspas. Um tipo fica acinzentado até você ativar a habilidade de que ele precisa.

Tipos que não exigem nenhuma habilidade:

- **Context Injection**: acrescenta texto antes da geração ou registra uma anotação depois dela. É o ponto de partida mais fácil.

Tipos que exigem **Edit chat messages**:

- **Text Rewrite**: substitui o texto da mensagem depois da resposta.
- **Interactive Choices**: acrescenta opções de continuação à mensagem.

Tipos que exigem **Edit trackers** (para o formato exato, veja [O que um agente de tracker pode retornar](#what-a-tracker-agent-may-return)):

- **Character Tracker**: atualiza os personagens presentes.
- **Persona Stats**: atualiza as barras de status e a linha de status da sua persona.
- **Custom Tracker**: atualiza os campos do seu tracker personalizado, pelas mudanças ou com uma lista nova inteira.
- **Inventory Tracker**: atualiza moedas, equipamento em uso e itens carregados.
- **Game State**: atualiza dados de jogo no estilo estado do mundo.

Outros tipos, cada um com a própria habilidade:

- **Lorebook Update** (Edit lorebooks ou Create lorebooks): cria ou atualiza entradas de lorebook.
- **Image Prompt** (Trigger image generation): pede ao gerador de imagens que desenhe uma cena.
- **Prompt Patch** (Edit the main prompt): acrescenta, insere no início ou substitui seções do prompt.
- **Frontend Style** (Change frontend styling): aplica um efeito visual temporário.
- **Background Change** (Change chat backgrounds): escolhe e salva um plano de fundo disponível.
- **Sprite Change** (Change character sprites): troca as expressões mostradas no chat.
- **Spotify Control**, **YouTube Control**, **Local Music Control** (Control media playback): controlam a reprodução.
- **Haptic Command** (Control haptic devices): envia um comando limitado a um dispositivo háptico.
- **About Me Update** (Edit About Me details): atualiza o texto de About Me específico do chat e propõe edições públicas.
- **Character Card Creation** (Create character cards): propõe um card de personagem editável para a sua aprovação.
- **Character Activity** (Choose active chat characters): seleciona os cards de personagem usados na resposta atual. Roda antes da resposta e precisa selecionar pelo menos um personagem anexado.

<a id="what-a-tracker-agent-may-return"></a>

### O que um agente de tracker pode retornar

Um agente que edita um tracker pode retornar só o que mudou ou uma lista nova inteira. Retornar as mudanças é mais curto, e o agente não consegue excluir um campo ao omiti-lo. Os exemplos são do **Custom Tracker**. Eles partem de três campos: `Coins` é 12, `Torches` é 3 e `Reputation` é neutra.

Para retornar mudanças, coloque os campos alterados e os novos em `updates` e os nomes a excluir em `removed`. Você pode usar um sem o outro. Esta resposta altera `Coins`, adiciona `Rations`, exclui `Torches` e deixa `Reputation` como está:

```json
{
  "fields": {
    "updates": [
      { "name": "Coins", "value": "10" },
      { "name": "Rations", "value": "4" }
    ],
    "removed": ["Torches"]
  }
}
```

A forma curta omite `fields` e faz o mesmo:

```json
{
  "updates": [
    { "name": "Coins", "value": "10" },
    { "name": "Rations", "value": "4" }
  ],
  "removed": ["Torches"]
}
```

Para substituir todos os campos, retorne uma lista. Depois desta resposta, só restam `Coins` e `Rations`. Uma lista vazia exclui todos os campos:

```json
{
  "fields": [
    { "name": "Coins", "value": "10" },
    { "name": "Rations", "value": "4" }
  ]
}
```

Quando nada mudou, o agente pode retornar `{}`.

- **Nomes**: Marinara encontra um campo pelo nome. Letras maiúsculas e espaços a mais não importam. Um campo sem nome é ignorado. Uma lista inteira salva cada nome do jeito que o agente escreveu, menos em um campo com bloqueio, então peça os nomes exatos.
- **Valores**: escreva o texto entre aspas. Um número funciona com ou sem elas: Marinara salva `10` como o texto `"10"`.
- **Bloqueios**: um valor [bloqueado](../roleplay/hud-and-trackers.md#lock-mode) fica como está. Nem `removed` nem uma lista sem o campo o excluem. Isso vale para todos os tipos de resultado de tracker.
- **Fase**: escolha **Parallel** ou **Post-Processing**. Marinara não salva o resultado de tracker de um agente em **Pre-Generation**, e o editor mostra um aviso quando você combina os dois.
- **Onde aparece**: no Roleplay, o que o agente salva aparece no [HUD](../roleplay/hud-and-trackers.md#the-hud-widgets) e entra no prompt principal. Você não precisa do tracker para download correspondente. Lá você pode editar e bloquear os valores. Em **Persona Stats**, as opções de **Persona fields** do próprio agente decidem o que aparece enquanto o agente para download **Persona Stats** está desativado.

Os outros tipos funcionam do mesmo jeito, com estas diferenças:

- **Character Tracker**: a chave é `presentCharacters`. Marinara encontra um personagem por `characterId`, ou por `name` quando o agente não informa um ID. Os detalhes omitidos em `updates` ficam. Uma lista inteira remove os personagens que ela omite. Dos outros, ela mantém só os detalhes que cita, além dos campos personalizados e dos atributos. Uma lista vazia não muda nada.
- **Persona Stats**: as chaves são `stats` para as barras de status e `status` para a linha de status. O agente só pode mudar o valor das barras que a sua persona tem. Uma lista funciona como `updates`, então as barras omitidas ficam. Barras novas e `removed` são ignorados. Um valor acima do máximo da barra é reduzido a esse máximo, e um valor abaixo do mínimo dela (0, a menos que o card da persona defina outro) é elevado a esse mínimo. `pools`, `outfit` e `customFields` funcionam quando as opções deles estão ligadas em **Persona fields** (campos da persona).
- **Inventory Tracker**: as chaves são `currencies`, `equipped` e `inventory`. Cada uma aceita mudanças ou uma lista inteira, e uma chave omitida mantém os itens dela. Um item adicionado a `equipped` sai de `inventory`. A forma curta só funciona com itens que já estão no tracker. Basta um item sem nome, ou com `qty` abaixo de 1, para Marinara recusar a resposta inteira.
- **Game State**: as chaves são `date`, `time`, `location`, `weather`, `temperature` e `worldCustomFields`. Uma chave omitida ou com valor `null` fica como está. Em `worldCustomFields`, uma lista mantém os campos que omite, então só `removed` exclui um campo. A forma curta não faz nada aqui.

### Permitir que um agente de tracker leia os valores atuais

Um agente personalizado novo não vê os trackers. Em **Context Sources** (fontes de contexto), defina **Tracker data** (dados dos trackers) como **All** (todos), ou como **Pick** (escolher) e escolha seções como **Custom fields** (campos personalizados). O agente passa a receber os valores de antes da resposta como JSON dentro de `<current_game_state>`. Com **Custom fields** escolhido, fica assim:

```json
{
  "playerStats": {
    "customTrackerFields": [
      { "name": "Coins", "value": "12" },
      { "name": "Torches", "value": "3" }
    ]
  },
  "fieldLocks": { "player.custom.name:Torches.value": true }
}
```

`fieldLocks` lista os valores bloqueados. Você pode usar esses nomes no seu **Prompt Template**, por exemplo: "Atualize os campos de `customTrackerFields` que mudaram. Use os nomes exatos deles."

### Controles por chat para agentes de imagem

Um agente com a habilidade **Trigger image generation** ganha dois controles extras em **Chat Settings → Agents → Custom Agents**.

- **Image model** (modelo de imagem): substitui a conexão de imagem deste agente apenas neste chat. Deixe em **Agent default** (padrão do agente) para manter a configuração do próprio agente. A opção **Image Style** do chat também vale para as imagens de agentes personalizados.
- **Camera button** (botão da câmera): cria uma imagem na hora, sem esperar pelas palavras-chave de ativação. Se o modelo de prompt do agente se recusar a escrever um prompt, você recebe uma notificação de erro em vez de uma imagem.

## Activation Keywords

Por padrão, um agente roda na cadência normal dele (a frequência com que ele roda). As **Activation Keywords** (palavras-chave de ativação) pulam o agente quando a cena não é relevante, o que economiza tokens.

1. Em **Activation Keywords**, digite uma palavra-chave ou frase por linha, como `tavern` ou `secret door`.
2. Ajuste **Scan Depth** para o número de mensagens recentes a pesquisar. O padrão é 5 e o máximo é 200.

A partir daí, o agente só roda quando uma palavra-chave aparece nessas mensagens. Deixe a caixa vazia para desativar o filtro. A cadência e qualquer pergunta de ativação continuam valendo.

Os agentes para download têm a mesma seção. Veja [Activation Keywords e perguntas](built-in-agents.md#activation-keywords-and-questions).

## Como anexar ferramentas

Um agente pode chamar ferramentas: funções que a IA executa para buscar ou alterar alguma coisa e cujo resultado ela lê em seguida. Isso também se chama function calling.

1. No editor de agentes, abra **Tools / Function Calling** e ative cada ferramenta que você quiser. A lista traz as ferramentas nativas e as suas próprias. Para criar uma, veja [Ferramentas personalizadas](../extending/custom-tools.md).
2. Em **Chat Settings**, abra **Function Calling** e ative **Enable Tool Use**. Sem isso, as ferramentas do agente continuam desligadas.

Agentes importados nunca recebem acesso a ferramentas. Revise um agente importado e depois selecione você mesmo as ferramentas dele.

Um agente recebe no máximo 16 rodadas de chamadas de ferramenta por execução (menos, se o `MAX_TOOL_ROUNDS` do servidor for menor) e depois responde com o que tiver. Um modelo que chama uma ferramenta por vez gasta uma rodada em cada chamada, então um agente que salva muitas entradas deve fazer várias chamadas em uma mesma resposta. Uma execução de preenchimento retroativo de lorebook recebe até 64 rodadas.

## Named prompt options

Um agente pode ter várias variações de prompt, para que cada chat escolha uma sem precisar editar o agente.

1. Em **Prompt Template**, localize **Named prompt options**.
2. Clique em **Add option** (adicionar opção).
3. Dê à opção um nome e uma descrição curta e depois escreva o prompt completo dela.

Quando alguém adiciona o agente a um chat, um menu suspenso **Prompt Mode** lista as suas opções. Se você não adicionar nenhuma opção, só o prompt padrão fica disponível.

<a id="other-settings"></a>

## Outras configurações

- **Model override**: usa um modelo diferente para este agente, por exemplo um mais barato. Deixe vazio para usar o modelo da tarefa **Agents** ou, se não houver, o modelo do chat. O agente envia os parâmetros de geração salvos nessa conexão. Veja [Parâmetros para agentes](../prompts/generation-parameters.md#parameters-for-agents).
- **Agent Budget**: **Context Size** é quantas mensagens recentes o agente lê (padrão 5). **Max Output Tokens** é o número de tokens reservados para a resposta do agente (padrão 4096, de 128 a 32768).
- **Add as Prompt Section**: disponibiliza a última saída do agente como uma seção que você pode posicionar em um preset de prompt.
- **Context Sources** (fontes de contexto): o que o agente lê além das instruções. **Characters** (personagens) e **Persona** têm três opções cada: **Off** (desativado), **Full card** (card completo) ou **Public Face** (face pública). **Public Face** envia apenas o nome e o campo **Public Face** do card. Se esse campo estiver vazio, só o nome é enviado. Para escrever um, veja [Personalidade e história](../characters/creating-and-editing-characters.md#personality--story). Quando vários agentes compartilham uma solicitação, cada fonte usa a opção mais abrangente entre eles: **Full card**, depois **Public Face**, depois **Off**.
- **Previous output** (saída anterior, em **Context Sources**): o agente lê a própria última saída bem-sucedida. Com **JSON context output** (saída de contexto em JSON), retorne `{"text":"main prompt content","agent-context":"private continuation context"}`. Só `text` vai para o prompt principal. **Hide output as spoilers** (ocultar a saída como spoiler) mantém as saídas salvas recolhidas. As regenerações deixam de fora o turno substituído, e mensagens excluídas ou swipes inativos não podem fornecer contexto.

Macros como `{{user}}` e `{{char}}` funcionam no **Prompt Template**. Veja [Macros](../prompts/macros.md).

## Um exemplo completo

Este agente reescreve cada resposta em inglês britânico.

1. Dê a ele o nome `British English Editor`.
2. Em **Custom Agent Abilities**, ative **Edit chat messages**.
3. Em **Result Type**, escolha **Text Rewrite**. A fase muda para **Post-Processing**.
4. Cole isto em **Prompt Template**:

   ```text
   You are a copy editor. Rewrite the latest reply into British English.
   Change spelling and vocabulary only. Do not change the meaning, tone, or events.
   Return JSON with an "editedText" field holding the full rewritten reply,
   and a "changes" array of short notes describing what you changed.
   ```

5. Clique em **Save**.
6. Abra um chat de Roleplay, ative **Enable Agents** em **Chat Settings** e adicione o agente pela seção **Custom Agents**.

Depois de cada resposta, o agente devolve um JSON como este:

```json
{"editedText":"The colour of the harbour caught her eye.","changes":[{"description":"color to colour, harbor to harbour"}]}
```

Marinara substitui a resposta pelo `editedText`. As anotações de `changes` aparecem como um resumo curto.

<a id="import-and-export-agents"></a>

## Como importar e exportar agentes

Para exportar um agente, clique em **Export agent** (o ícone de upload) na barra superior do editor. O arquivo guarda o prompt e as configurações do agente, nunca definições de ferramentas personalizadas. Para exportar vários, use **Select agents** no menu **⋯** do painel **Agents**, escolha os agentes e exporte.

As importações externas vêm bloqueadas por padrão.

1. Abra **Settings → Advanced → Danger Zone** (Configurações → Avançado → Zona de perigo) e ative **Allow custom Agent imports**. Nenhuma alteração no `.env` é necessária.
2. No painel **Agents**, clique em **Import / Export**, depois em **Import**, e escolha arquivos de agente ou uma pasta. Para sincronizar agentes de um repositório, veja [Adicionar um repositório de agentes personalizado](agent-repositories.md#add-a-custom-agent-repository).
3. Revise a lista de permissões que Marinara mostra. Aprove só o que o agente precisa. As capacidades não marcadas continuam bloqueadas.

Esse bloqueio afeta apenas agentes vindos de arquivos, pastas ou repositórios personalizados. Os agentes que você cria e os agentes oficiais do **Agent Organizer** (organizador de agentes) funcionam normalmente. Cada arquivo importado recebe uma nova identidade personalizada, então não consegue substituir um agente oficial.

Por segurança, Marinara ignora funções embutidas no pacote, limpa as ferramentas selecionadas, higieniza o CSS temporário e confere as capacidades aprovadas antes que um agente importado possa alterar mensagens, trackers, lorebooks, planos de fundo, sprites, mídia, dispositivos hápticos, dados de About Me, prompts ou imagens. Importe funções confiáveis separadamente, revise essas funções e anexe-as você mesmo ao agente. Desligar o botão da **Danger Zone** faz os agentes importados pararem de rodar.

<a id="activation-questions"></a>

## Perguntas de ativação

Uma pergunta de ativação pergunta se a cena recente precisa do seu agente. Ela reconhece paráfrases que as palavras-chave deixam passar. Ela exige um **Decision model** (modelo de decisão), um modelo pequeno que responde a perguntas de sim ou não. Escolha um no painel Connections. Veja [Modelos de decisão](../connections/decision-models.md). Com **Decision model** em **None** (nenhum), o padrão, os campos de pergunta ficam desativados, e um agente com pergunta roda como se não tivesse nenhuma.

1. Abra o agente personalizado.
2. Digite uma **Question** (pergunta) de até 500 caracteres. As macros `{{user}}` e `{{char}}` funcionam nela.
3. Ajuste **Run when probability is at least** (rodar quando a probabilidade for pelo menos) para o limiar deste agente. O agente roda quando a probabilidade de "sim" atinge o limiar, então valores maiores pulam mais execuções. O editor mostra um valor recomendado para o seu modelo: 0,5 para modelos de chat locais e contas Decision, 0,3 ou 0,5 para a maioria dos modelos de decisão embutidos, ou 0,1 para os modelos Open-Jev integrados. Confira esse valor nos seus próprios chats depois de trocar de modelo. Veja [Limiares](../connections/decision-models.md#thresholds).
4. Opcional: em **Show the decision model** (mostrar ao modelo de decisão), escolha **Pictures** (imagens: as 1 a 3 mais recentes) ou **Clips** (clipes) para a pergunta analisar, e **Ask only when a picture or clip is in** (perguntar só quando houver uma imagem ou clipe em) para limitar às mensagens mais recentes. Isso exige um modelo de decisão embutido que os leia (Liquid d1, Valen ou Winnow, e a versão completa do Valen para clipes); caso contrário, fica desativado. Com uma janela definida, o agente é pulado nos turnos sem imagem ou clipe nela. Cada imagem ou clipe torna a pergunta mais lenta. Veja [Imagens e clipes](../connections/decision-models.md#pictures-and-clips).
5. Opcional: ajuste **Bypass the question after this many messages without a successful run** (ignorar a pergunta após este número de mensagens sem uma execução bem-sucedida). Depois desse número de mensagens, a pergunta é ignorada, então um modelo que continua respondendo "não" não consegue impedir para sempre que o agente rode. Palavras-chave e cadência continuam valendo.

Escreva a pergunta como uma declaração sobre a mensagem mais recente, como `The latest message moves the scene to a new place.` Um modelo pequeno respondeu a isso com mais confiabilidade do que a `Did the scene change?` Veja [Escrever declarações](../prompts/conditional-prompts.md#writing-statements).

Como funciona:

- Palavras-chave e cadência são verificadas primeiro, então um agente pulado não custa nenhuma solicitação de decisão. Perguntas com a mesma profundidade de busca são agrupadas por fase.
- **Scan Depth** define as mensagens usadas tanto pelas palavras-chave quanto pela pergunta.
- Agentes de pré-geração e paralelos usam o chat antes da resposta. Agentes de pós-processamento também veem a resposta concluída.
- Tempo esgotado, modelo indisponível ou resposta inválida deixam o agente rodar normalmente. O tempo limite depende do tipo de modelo e de o modelo precisar pensar antes. Veja [Tempos limite](../connections/decision-models.md#time-limits).
- Agentes importados com pergunta de ativação ou declarações de decisão mostram um aviso com link para o guia de modelos de decisão. Sem modelo de decisão, o agente roda sempre que as palavras-chave e a **Trigger Cadence** permitirem, e as declarações de decisão nos prompts são tratadas como "no" (não).

As perguntas de ativação funcionam da mesma forma para agentes para download, exceto os listados em [Activation Keywords e perguntas](built-in-agents.md#activation-keywords-and-questions).

<a id="decision-statements-in-the-agents-prompt"></a>

## Declarações de decisão no prompt do agente

Uma pergunta de ativação decide se o agente roda. Uma declaração de decisão no **Prompt Template** controla quais instruções um agente em execução recebe. A sintaxe está em [Prompts condicionais](../prompts/conditional-prompts.md#asking-the-decision-model):

```text
{{#if decision:"In the latest message, the characters move to a different location"}}
Update the location field.
{{else}}
Leave the location as it is.
{{/if}}
```

Use-as para enviar um prompt menor nos turnos tranquilos. Um tracker pode atualizar o local só quando ele mudou. Um agente de imagens pode descrever uma nova imagem só quando a cena mudou. Um agente de música pode trocar de faixa só quando o clima mudou. Para escolher um entre vários conjuntos de instruções, use `{{#if decision_choice:"The kind of scene in the latest message" == "combat"}}`, depois `{{else if decision_choice:"The kind of scene in the latest message" == "dialogue"}}`, e assim por diante. Veja [Prompts condicionais](../prompts/conditional-prompts.md#asking-the-decision-model).

- Agentes de pré-geração e paralelos leem o chat antes da resposta e compartilham as respostas com o prompt principal. Agentes de pós-processamento leem a resposta concluída, e as declarações deles são perguntadas de novo com ela.
- Rodar um agente novamente reutiliza respostas bem-sucedidas ainda em cache para o mesmo turno, modelo e declarações. Veja [Reutilização de respostas](../prompts/conditional-prompts.md#answer-reuse).
- No prompt de um agente, `{{char}}` é substituído pelos nomes de todos os personagens do chat, então, em um grupo, `{{char}} is angry` vira "Kaelen, Alyssa is angry". Nomeie o personagem ou escreva "a character".
- Sem resposta, uma declaração é tratada como "no" (não). Deixe o ramo `{{else}}` sensato, porque muitos usuários não têm modelo de decisão.

Agentes instalados pelo Marinara-Agents processam os prompts da mesma forma.

## Guias relacionados

- [Agentes: ajudantes de IA para os seus chats](agents-overview.md)
- [Repositórios de agentes e extensões externas](agent-repositories.md)
- [Modelos de decisão](../connections/decision-models.md)
- [Referência dos agentes para download](built-in-agents.md)
- [Ferramentas personalizadas](../extending/custom-tools.md)
- [Macros](../prompts/macros.md)
