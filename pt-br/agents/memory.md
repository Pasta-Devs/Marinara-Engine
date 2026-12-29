# Memory recall e resumos do chat

Todo modelo de IA só consegue ler uma quantidade limitada de texto de cada vez, chamada de janela de contexto. Em um chat longo, as mensagens mais antigas saem dessa janela e a IA esquece o que aconteceu. Marinara Engine (chamado de Marinara daqui em diante) tem várias formas de trazer esse histórico de volta. Este guia mostra como ativar cada uma e o que fazer quando ela não funciona.

## Qual recurso de memória usar?

Comece pelo **Memory recall**. Ele funciona sem nenhuma configuração extra, porque Marinara pode usar um modelo de embeddings embutido, no seu computador. Acrescente os resumos quando os chats ficarem muito longos.

| Recurso | O que ele faz | Funciona em |
| --- | --- | --- |
| **Memory recall** | Procura, nas mensagens antigas que não cabem mais no prompt, os trechos relacionados ao que você acabou de dizer e os acrescenta. | Todos os modos |
| **Chat summary** | Substitui as mensagens antigas por recapitulações curtas. | Roleplay |
| **Automatic summarization** | Resume cada dia e depois cada semana. Sempre ativada. | Conversation |
| [**Advanced memory recall**](advanced-memory.md) | Gerencia em conjunto o histórico atual, os resumos de cena e os trechos recuperados. Opcional. | Roleplay e Game mode |

O Memory recall e os resumos fazem trabalhos diferentes e podem rodar juntos. O Game mode tem o Memory recall e, se você quiser, o Advanced memory recall (veja [No Game mode](advanced-memory.md#in-game-mode)). Ele não tem um recurso de resumo próprio.

Os agentes baixáveis [Long-Term Memory](built-in-agents.md#long-term-memory) e [Memory Nag](built-in-agents.md#memory-nag) são pacotes separados com seus próprios cofres de memória.

## Memory recall

O Memory recall usa embeddings. Um embedding é uma impressão digital numérica do significado de uma mensagem. Marinara guarda as mensagens antigas em pequenos grupos chamados de blocos. Ele compara a impressão digital da sua nova mensagem com as impressões digitais guardadas e acrescenta ao prompt os blocos mais parecidos.

### Ativar o Memory recall

1. Abra um chat e clique em **Chat settings** (configurações do chat).
2. Localize a seção **Memory recall**.
3. Ative **Enable memory recall** (ativar o Memory recall).

A configuração vale para cada chat. Ela fica ativada por padrão nos chats de Conversation e nos chats de Roleplay ou Game que têm uma cena ativa. Nos outros chats, ela fica desativada por padrão.

Enquanto o Memory recall está desativado, Marinara não cria blocos novos para o chat, a menos que um dos agentes personalizados dele os leia. Os blocos que já existem são mantidos. Quando você o ativa, Marinara põe tudo em dia em segundo plano e cria blocos com as mensagens escritas enquanto ele estava desativado. Você pode continuar conversando. Em um chat longo, isso leva um momento. Se você usa uma conta para embeddings, essas mensagens antigas são enviadas a esse serviço.

Se não funcionou: o Memory recall precisa de uma fonte de embeddings (próxima seção). Se você não definir nenhuma, Marinara usa o modelo embutido, então a maioria das pessoas pode pular essa seção. Confira se a seção **Memory recall** aparece. Algumas versões em contêiner, conhecidas como Marinara Lite, desativam o recurso por completo.

<a id="set-the-embedding-source-optional"></a>

### Definir a fonte de embeddings (opcional)

O Memory recall precisa de um modelo que crie as impressões digitais. Se você não definir nada, Marinara usa o modelo de embeddings embutido (veja abaixo), que é a resposta simples para a maioria das pessoas. Para usar um serviço, defina-o em uma conta, não nas configurações do chat.

Antes de começar: você precisa de uma conta que ofereça embeddings. Veja [Conectando a um provedor de IA](../connections/connecting-to-a-provider.md).

1. Abra **Connections** (Conexões) e clique no modelo para abrir **Edit model** (editar modelo).
2. Clique em **More** (mais) e localize **Semantic search (embeddings)** (busca semântica por embeddings).
3. Digite o nome de um modelo de embeddings, por exemplo `text-embedding-3-small`.
4. Opcional: defina **Embedding endpoint URL** (URL do endpoint de embedding) para mudar o endereço.
5. Opcional: use **Embedding provider** (provedor de embeddings) para emprestar a chave e o endereço de outra conta. **Same as this provider** (o mesmo deste provedor) mantém os desta conta.

Alguns serviços não oferecem embeddings. Nesse caso, Marinara pede que você escolha uma conta dedicada a embeddings, como uma compatível com OpenAI, a Google ou o modelo embutido.

Para usar uma única fonte em todo lugar, escolha-a na tarefa **Embeddings**, na aba **Jobs** (tarefas) de **Connections**. As contas sem um modelo de embeddings próprio passam a usá-la. A configuração própria de uma conta continua tendo prioridade.

Sem uma conta de embeddings e sem um padrão em **Embeddings**, Marinara recorre a um modelo de embeddings embutido. Ele é baixado uma única vez e roda no seu computador, sem chave de API. Veja [Como configurar o Built-in model](../connections/local-model.md).

A mesma configuração alimenta a busca semântica dos lorebooks, então você a configura uma vez para os dois.

### Ver e gerenciar as memórias guardadas

1. Abra **Chat settings → Memory recall**.
2. Clique em **Access memories for this chat** (acessar memórias deste chat). A janela **Memories for this chat** (memórias deste chat) se abre. Com o Advanced memory ativado, o visualizador fica dentro do painel lateral **Chat settings**.

A janela mostra a quantidade de blocos guardados e uma contagem aproximada de tokens. Cada cartão de bloco mostra o período, a quantidade de mensagens, a hora de criação e um status.

| Status | Significado |
| --- | --- |
| **Vectorized** | A impressão digital foi criada e está pronta para a busca. |
| **Waiting for vector** | A impressão digital ainda está sendo criada. |
| **Embedding unavailable** | Nenhuma fonte de embeddings conseguiu criá-la. |

A barra de ferramentas tem botões para exportar, importar, vetorizar de novo e limpar as memórias.

- O ícone de lixeira de um bloco abre **Forget memory** (esquecer memória). Confirme em **Forget**.
- O ícone de limpar tudo abre **Clear memories** (limpar memórias). Confirme em **Clear**. Isso remove as memórias da recuperação, não as mensagens do chat.
- **Re-vectorize all** (vetorizar tudo de novo) reconstrói todos os blocos a partir das mensagens atuais. Use-o depois de trocar o modelo de embeddings.
- A exportação salva um arquivo `.marinara.json`. A importação aceita arquivos `.json` ou `.marinara` e os mescla com as memórias que já existem.

<a id="what-memory-recall-adds"></a>

### O que o Memory recall acrescenta

Memory recall recupera apenas mensagens que já não estão no prompt. Enquanto o chat inteiro cabe na janela de contexto, ele não acrescenta nada, porque a IA já lê todas as mensagens. Quando as mensagens antigas ficam de fora para que o prompt caiba, a recuperação passa a buscar nelas.

- Um bloco só é recuperado quando nenhuma das suas mensagens está no prompt.
- As lembranças recuperadas também ocupam espaço. Quando são acrescentadas, as mensagens mais antigas que ainda caberiam podem ficar de fora para abrir esse espaço. A recuperação também pode trazê-las de volta.
- As mensagens deixadas de fora pelo **Limite de mensagens de contexto** contam como fora do prompt.
- As lembranças importadas de outro chat podem ser recuperadas a qualquer momento.

Para permitir que a recuperação escolha qualquer mensagem anterior, ative **Recuperar mensagens do chat inteiro** abaixo de **Enable memory recall**. As lembranças passam a repetir com frequência mensagens que já estão no prompt. As repetições custam tokens e, como as lembranças ficam antes do histórico do chat e mudam a cada turno, o cache de prompt do serviço não consegue reutilizar o histórico.

As memórias recuperadas entram logo antes do histórico do chat. Para posicioná-las você mesmo, adicione um marcador **Memory recall** ao preset do chat. Veja [Ordenar seções para o cache de prompt](../prompts/presets.md#order-sections-for-prompt-caching). Em um prompt de Conversation, a macro `{{memories}}` define a posição delas.

A prévia ao vivo de [Espiar o prompt](../chats/peek-prompt.md) não executa o Memory recall. Com a recuperação ativada, ela pode listar mais histórico do que uma resposta recebe.

### Como o Memory recall se comporta

- Marinara cria blocos em segundo plano depois de cada resposta enquanto **Enable memory recall** está ativado. Com ele desativado, só cria blocos quando o chat usa um [agente personalizado](custom-agents.md) que tem **Access vectors and embeddings** (Acessar vetores e embeddings) e a fonte **Recalled memories** (memórias recuperadas).
- Um bloco só é criado depois de pelo menos 5 mensagens novas.
- Correspondências fracas são ignoradas, então a recuperação pode não trazer nada mesmo quando existem memórias. Só uma pequena parte do prompt é usada para as memórias recuperadas.
- Depois que você troca o modelo de embeddings, os blocos antigos deixam de corresponder. Reconstrua-os.
- Excluir as mensagens de um chat também exclui os blocos dele.

## Chat summary (Roleplay)

O Chat summary comprime as mensagens antigas em recapitulações curtas, chamadas de entradas de resumo. Cada entrada pode ser escrita pela IA ou por você, e cada uma pode ser ativada ou desativada. Ele existe só nos chats de Roleplay.

Abra **Chat settings** e expanda **Chat summary**, abaixo de **Lorebooks**. No computador, você pode abri-lo em uma janela própria. Veja [Abrir uma seção em uma janela própria](../chats/windows-and-layouts.md#pop-a-section-out-into-its-own-window).

### Criar uma entrada de resumo

1. Em **Summary scope** (escopo do resumo), escolha **Last** para as mensagens mais recentes ou **Range** para um intervalo de mensagens.
2. Clique em **Generate** (gerar) para a IA escrever uma entrada, ou em **Write** (escrever) para digitar uma você mesmo.

Cada entrada mostra um título, o intervalo de origem ou a quantidade de mensagens, o período, se houver, e uma estimativa de tokens. O período informa quando a entrada acontece na história, como "Dia 3, à noite". A IA o preenche quando o prompt de resumo pede essa informação, como faz o prompt integrado. Você também pode defini-lo em **Edit**. Você pode ativá-la ou desativá-la, expandi-la, editá-la com **Edit** ou excluí-la com **Delete**. **Show inactive** e **Hide inactive** mudam o que a lista mostra. **Activate all** e **Deactivate all** ativam ou desativam todas as entradas de uma vez.

Para mudar várias entradas, marque-as (no computador, clique com Shift para selecionar um intervalo) e use **Enable selected** (ativar selecionadas) ou **Disable selected** (desativar selecionadas).

Se **Review agent outputs** (revisar as saídas dos agentes) estiver ativado, os resumos da IA esperam a sua aprovação. Veja [Aprovações de agentes e o Agent suite](approvals-and-agent-suite.md).

### Automatic summaries

O painel **Automatic summaries** (resumos automáticos) mantém os resumos em dia enquanto você conversa.

1. Ative **Enabled** (ativado).
2. Defina em **Every** quantas mensagens, suas e da IA, passam entre um resumo e outro. O padrão é 5. A faixa vai de 1 a 200.
3. Defina **Read behind** como a quantidade de respostas mais recentes da IA que um resumo deve esperar. O padrão é 1: a resposta mais recente é resumida quando a próxima chega, para que dar swipe nela nunca altere uma resposta já coberta por um resumo. 0 inclui a resposta mais recente. A faixa vai de 0 a 20.
4. Opcional: clique em **Backfill summary** (preencher resumos) para resumir um chat antigo que nunca teve resumos. Aparece uma barra de progresso. Clique em **Stop** (parar) para encerrar antes do fim.

Cada resumo automático cobre apenas mensagens que nenhum resumo cobre ainda. A contagem começa depois da mensagem mais recente coberta por qualquer resumo, então, após um **Backfill** ou um resumo que você criou, o próximo resumo automático espera a quantidade de mensagens novas definida em **Every**. Em um chat sem resumos, o primeiro resumo automático cobre apenas as mensagens mais recentes. Use **Backfill summary** para o restante.

### Prompt, provedor e tamanho da saída do resumo

- **Summary prompt** (prompt de resumo): escolha um prompt salvo na lista. **Edit** abre os prompts para você mudar as instruções que a IA usa, adicionar um com **New template** (novo modelo) ou duplicar, editar e excluir os salvos. Os modelos de prompt são globais: escolher um em um chat de Roleplay muda o prompt de todos os chats de Roleplay.
- **Summary provider** (provedor de resumos): a conta que escreve os resumos. Ele usa primeiro a sua conta padrão dos agentes e, depois, a do próprio chat.
- **Maximum output size** (tamanho máximo da saída): o comprimento máximo de um resumo. O padrão é 4096 tokens. A faixa vai de 1 a 32768.

### Fontes de contexto

O que o modelo de resumo recebe além do prompt e das mensagens que ele resume, escolhido como as fontes de contexto de um agente. Toda requisição de resumo também lista pelo nome todos os personagens do chat, inclusive os que não estão na cena atual, para que o resumo use os nomes certos. Isso vale para **Generate**, **Range**, **Backfill** e Automatic summaries; **Combine** não recebe nada disso.

- **Characters** (personagens): os cards de todos os personagens do chat. **Public face** (face pública) envia só o nome e o Public face de cada um. Ativado por padrão, com **Face pública** selecionado.
- **Persona**: o card da sua persona, em **Public face** ou **Full card** (card completo). Ativado por padrão, com **Face pública** selecionado.
- **Tracker data**: o tracker como estava na última mensagem resumida, ou só as seções que você escolher, mais a data, a hora e o local onde mudaram dentro dessas mensagens. Desativado por padrão.
- **Lorebook entries**: as entradas sempre ativas e as entradas cujas palavras-chave aparecem em qualquer lugar das mensagens resumidas, qualquer que seja o Scan depth do lorebook. Desativado por padrão.
- **Author notes** (notas do autor): as notas do autor atuais do chat. Desativado por padrão.

Como as opções de exibição abaixo, elas valem para todos os chats de Roleplay até você alterá-las em um chat. Nesse caso, **Save as default** (salvar como padrão) torna a escolha desse chat o padrão, e **Reset** volta a ele.

### Opções de exibição

- **Summary headers & present range**: identifica cada entrada no prompt da resposta com suas mensagens, período e título, por exemplo `Messages #40–#55 · Day 3 — The harbor`, e informa quais mensagens o prompt envia na íntegra. Essa linha vai no bloco `<context>`, logo antes da mensagem mais recente, junto com os dados dos trackers, porque muda a cada mensagem. Desativado por padrão. Vale para todos os chats de Roleplay, a menos que você altere a opção em um chat. Nesse caso, **Save as default** torna a escolha desse chat o padrão, e **Reset** volta a ele.
- **Private notes**: permite que os resumos guardem fatos que só alguns personagens conhecem. Desativado por padrão, com **Save as default** e **Reset** como acima. Veja [Notas privadas](#private-notes).
- **Hide summarised messages**: esconde as mensagens originais assim que um resumo passa a cobri-las. Desativado por padrão.
- **Recent message tail**: mantém visível esta quantidade das mensagens mais recentes, mesmo com a ocultação ativada. O padrão é 10. Qualquer número inteiro a partir de 0 funciona. Com 0, todo o lote resumido fica oculto. Valores mais altos deixam os prompts maiores e mais caros.
- **Collapse hidden messages**: muda a aparência das mensagens ocultas na transcrição.

A cauda de mensagens recentes limita as mensagens resumidas. Uma mensagem resumida mais antiga que a cauda fica de fora do prompt na hora, antes mesmo que o próximo resumo a oculte. Uma mensagem mais antiga que ainda não é coberta por nenhum resumo continua sendo enviada, porque deixá-la de fora faria com que ela se perdesse. Quando há mensagens assim, o Chat summary mostra, abaixo de **Recent message tail**, quantas são. Clique em **Backfill summary** para resumi-las.

Com **Remover mensagens antigas em blocos** ativado (Configurações do chat → Parâmetros avançados), a cauda conta para trás a partir da mensagem mais recente coberta por um resumo, em vez da mensagem mais recente. As mensagens resumidas só saem do prompt no turno em que um novo resumo é salvo, então o início do histórico do chat fica igual entre os resumos e o cache de prompt continua reutilizando esse histórico. Veja [Remover mensagens antigas em blocos](../prompts/generation-parameters.md#drop-old-messages-in-steps).

<a id="private-notes"></a>

### Notas privadas

Alguns fatos pertencem só a alguns personagens: um segredo, uma mentira que só o mentiroso conhece, uma cena que outro personagem não presenciou. Com **Private notes** ativado, o modelo de resumo pode acrescentar esses fatos a uma entrada como notas privadas, cada uma com os personagens que a conhecem. Uma nota cita os personagens pelo nome; um nome que não corresponde a nenhum personagem do chat é ignorado, e uma nota sem nenhum nome conhecido é ignorada junto com ele.

No prompt da resposta, cada personagem vê apenas as notas que o citam, depois do texto de resumo compartilhado, em um bloco por grupo de personagens, por exemplo `[Known only to Kaito: Kaito took the key from the desk.]`. Em um chat em grupo mesclado, os personagens que respondem juntos compartilham um só prompt: cada bloco aparece uma vez, marcado com os personagens que ele cita, e o modelo é informado de quem o conhece, em vez de o bloco ser mostrado só a esses personagens. As notas são associadas pelo nome do personagem, então dois personagens com o mesmo nome as compartilham. Os agentes que recebem o resumo do chat, o Advanced memory e os embeddings do resumo nunca veem notas privadas. Um agente que edita o prompt da resposta lê esse prompt como está, notas incluídas.

Enquanto **Private notes** está ativado, o cartão **Summary prompt** ganha uma aba **Private notes**. O prompt dela diz ao modelo de resumo o que conta como privado e como escrever cada nota. O prompt integrado pede fatos na terceira pessoa, com uma frase curta que o personagem realmente disse quando ela mostra como ele fala, para que a voz dele possa ser imitada depois. Selecione **Edit** para mudar o prompt ali mesmo, por exemplo para que cada personagem guarde uma lembrança em primeira pessoa; isso também funciona em um chat com um só personagem. **Reset to default** (voltar ao padrão) restaura o prompt integrado. O aplicativo acrescenta o formato da resposta depois do seu prompt, então editá-lo não pode quebrar a leitura das notas. O prompt vale para todos os chats, e o prompt de importação do Long-Term Memory nunca o recebe.

Expanda uma entrada para ler as notas dela. Em **Edit**, altere o texto de uma nota, escolha quem a conhece, adicione uma nota com **Add private note** ou exclua uma. Uma entrada pode ter notas e nenhum texto de resumo.

Quando as entradas são combinadas, só o texto do resumo é encurtado. As notas passam sem alteração, cada uma identificada com a entrada de onde veio, como `Messages #12–#20 — The harbor`. Entradas com mais de 50 notas no total não podem ser combinadas. Exclua algumas notas primeiro.

Desativar **Private notes** interrompe as notas novas. As notas já salvas continuam nas entradas delas e continuam chegando aos personagens; exclua-as em **Edit** para removê-las. Com o Advanced memory ativado, as respostas recebem os resumos pelo Advanced memory, que usa só o texto compartilhado deles, então nenhum personagem recebe as notas privadas.

### Semantic retrieval

Chats longos acumulam muitos resumos. Com **Semantic retrieval** ativado, uma resposta mantém os resumos mais recentes e recupera dos mais antigos só os que combinam com o que está acontecendo agora, em vez de enviar todos. Ele precisa de uma fonte de embeddings, a mesma que o Memory recall usa (veja [Definir a fonte de embeddings](#set-the-embedding-source-optional)). Com o Advanced memory ativado, é ele que cuida da recuperação dos resumos, e esta configuração não é usada.

- **Recent summaries** são sempre mantidos.
- **Older summaries** define quantos dos mais antigos uma resposta pode recuperar.
- **Relevance threshold** deixa de fora os resumos recuperados que combinam pouco.

Uma resposta recebe os dois tipos na seção **Chat summary** do preset, com os recuperados primeiro. Para enviar os recuperados para outro lugar, por exemplo depois do histórico do chat, adicione um marcador **Older summaries** ao preset. Veja [Mover os resumos recuperados com Older summaries](../prompts/presets.md#move-recalled-summaries-with-older-summaries).

Para comparar os resumos com a conversa, Marinara transforma cada um em um vetor (um embedding) e o salva com o chat. Enquanto o Semantic retrieval está ativado, cada resumo ganha o seu vetor logo depois de ser salvo ou editado, seja você quem o escreveu, o Automatic summaries quem o criou ou um backfill ou combine quem o gerou. Abaixo dos controles deslizantes, o Chat summary mostra quantos resumos têm um vetor, por exemplo `12/15 summaries vectorized`, e qual modelo de embeddings os cria:

- **Vectorize N missing** cria agora os vetores que faltam. Use depois de ativar o Semantic retrieval em um chat que já tem resumos.
- **Re-vectorize all** refaz todos os vetores. Use depois que o modelo de embeddings mudar.

<a id="see-which-summaries-a-reply-used"></a>

### Ver quais resumos uma resposta usou

**Active context** (contexto ativo) em **Chat settings** lista, em **Chat summary**, os resumos que a última resposta recebeu, como lista as entradas de lorebook. A linha de contagem diz quantos são e quantos tokens eles ocupam, aproximadamente. **Chat summary** na lista do topo abre o painel do Chat summary.

- **RECALLED** (recuperado): um resumo mais antigo que o Semantic retrieval trouxe de volta, com sua pontuação de correspondência, por exemplo `Vector 0.312`.
- **RECENT** (recente): um dos resumos mais novos, que o Semantic retrieval sempre mantém.
- **ALWAYS** (sempre): enviado porque o Semantic retrieval está desativado, ou está ativado mas não conseguiu escolher (por exemplo, sem uma fonte de embeddings).

Os resumos recuperados vêm primeiro, depois os recentes. Cada linha mostra as mensagens que cobre, como `#12–#40`, e uma linha `Known only to …` para cada grupo de personagens que as notas privadas dela citam. Selecione uma linha para ler o texto e as notas. **Open** (abrir) vai até essa entrada no painel do Chat summary.

Uma resposta escrita por uma versão mais antiga do Marinara não tem esse registro. Até a próxima resposta, o Active context mostra os resumos que toda resposta recebe e marca a lista como estimativa; os resumos recuperados aparecem depois dessa resposta. Com o Advanced memory ativado, o Active context mostra uma única linha em vez de várias linhas, porque o Advanced memory decide o que cada resposta recebe.

<a id="when-messages-change"></a>

### Quando as mensagens mudam

Cada entrada lembra o texto das mensagens que cobre. Quando você edita uma dessas mensagens, passa para outra versão dela com swipe ou a exclui, a entrada mostra **Messages changed** (mensagens alteradas). Ocultar ou mostrar uma mensagem não conta. As entradas escritas antes de esse recurso existir passam a ser acompanhadas na primeira vez que o Chat summary as verifica, então as edições feitas antes disso não aparecem.

Uma entrada marcada oferece dois botões, e nada muda até você escolher um:

- **Re-summarize** (resumir de novo) escreve a entrada de novo a partir das mensagens dela, inclusive as que ela escondeu, com o **Summary prompt** atual e as fontes de contexto atuais. Uma mensagem que você mesmo escondeu da IA fica de fora, e a entrada deixa de cobri-la. A entrada mantém o lugar dela na lista, continua ativada ou desativada e mantém as mensagens que escondeu. Se você editou a entrada à mão, o Chat summary pergunta antes, porque as suas edições são substituídas. Ele também pergunta nas entradas escritas antes de o acompanhamento começar, já que não consegue saber se foram editadas. Com **Private notes** ativado, as notas novas substituem as antigas; com ele desativado, a entrada mantém as notas dela. Uma entrada que cobre mais de 500 mensagens não pode ser resumida de novo.
- **Keep as is** (manter como está) deixa o texto como está e limpa a marca até as mensagens mudarem de novo.

Combinar uma entrada marcada gera uma entrada combinada que também fica marcada. Com o Advanced memory ativado, as entradas nunca são marcadas: o Advanced memory mantém os próprios resumos atualizados.

<a id="deleting-messages"></a>

### Excluir mensagens

Excluir mensagens também atualiza as entradas de resumo, quer as mensagens vão para a aba **Trash** (lixeira) ou não:

- Uma entrada cujas mensagens são todas excluídas é excluída junto com elas.
- Excluir as últimas mensagens do chat também exclui cada entrada que cobre uma delas, da mesma forma que **Branch from here** (ramificar a partir daqui) deixa essas entradas de fora. Uma entrada que você digitou com **Write** em **Last** não cobre nenhuma mensagem, então ela fica.
- Uma entrada que perde parte das suas mensagens enquanto outras permanecem continua como está e mostra **Messages changed**. Veja [Quando as mensagens mudam](#when-messages-change).

As mensagens restantes que uma entrada excluída ocultava voltam a aparecer, como quando você exclui a entrada manualmente. Restaurar mensagens da aba **Trash** não traz as entradas de volta.

### Chats em grupo mesclados

Em um chat em grupo mesclado, uma única resposta fala por todos os personagens. Uma parte de uma entrada escrita para determinados personagens, como `{{#if char == "Kaito"}}…{{/if}}`, é mantida para todos os personagens a quem ela se aplica e marcada com quem a conhece, por exemplo "known only to Kaito". Partes que só o **Narrator** (narrador) do Advanced memory recebe ficam de fora. Em chats em grupo em que os personagens respondem um de cada vez e em chats com um só personagem, cada personagem lê as entradas como antes, e o Narrator lê todas as partes.

## Automatic summarization (Conversation)

Os chats de Conversation resumem cada dia do calendário e depois juntam as semanas concluídas em um resumo semanal. O prompt então inclui só os resumos semanais, os resumos diários da semana atual e as mensagens de hoje. Isso roda sozinho e não pode ser desativado.

### Editar os resumos

1. Abra um chat de Conversation e clique em **Chat settings**.
2. Localize **Automatic summarization**.
3. Clique em **Edit summaries** (editar resumos).

A janela lista primeiro as semanas e depois os dias que ainda não foram combinados em uma semana. Expanda uma entrada para editar o texto de **Summary** (resumo) e as linhas de **Key details** (detalhes principais).

### Definir quando um dia termina

- **Day rollover hour**: a hora em que um novo dia começa para os resumos. O padrão é 4 AM. Você pode escolher qualquer hora entre 12 AM e 11 AM. As mensagens enviadas antes desse horário contam como parte do dia anterior. Escolha um horário em que você não está conversando. Se você mudar a opção depois que já existem resumos, Marinara avisa que os resumos antigos usaram o horário anterior.
- **Recent message tail**: quantas das mensagens mais recentes de hoje continuam palavra por palavra depois de resumidas. O padrão é 10. Valores mais altos deixam os prompts maiores e mais caros.

### Preencher os dias que faltam

Um dia pode ficar sem resumo, por exemplo depois que você importa um chat antigo. Na janela, o painel **Missing summaries** (resumos que faltam) tem um botão **Backfill** (preencher). Ele tenta de novo até 14 dias recentes de cada vez. Trocar o modelo de resumo não reescreve as entradas de dia ou de semana que já existem.

<a id="advanced-memory-recall-roleplay-and-game-mode"></a>

## Advanced memory recall (Roleplay e Game mode)

<a id="fixing-memory-problems"></a>
<a id="optional-decision-model"></a>
<a id="deciding-who-sees-new-messages"></a>
<a id="turn-it-on"></a>
<a id="settings"></a>
<a id="prepare-existing-history"></a>
<a id="re-scan-scenes"></a>
<a id="character-recollections"></a>
<a id="in-game-mode"></a>
<a id="advanced-memory-reference"></a>
<a id="how-scenes-are-detected-and-summarized"></a>
<a id="the-live-window-and-the-budget"></a>
<a id="what-recall-returns"></a>
<a id="access-memories-for-this-chat"></a>
<a id="who-can-read-a-scene"></a>
<a id="how-decision-recall-works"></a>
<a id="preset-placement"></a>
<a id="limits"></a>

O Advanced memory recall é um modo opcional que gerencia em conjunto a janela do histórico atual, os resumos de continuidade e os trechos antigos. Ele divide o chat em cenas, resume cada cena encerrada e recupera as cenas e as mensagens exatas que importam para cada resposta. Ele funciona sem o botão liga/desliga Agents e não precisa de nenhum agente baixado. A configuração, os ajustes e a referência têm um guia próprio: veja [Advanced memory recall](advanced-memory.md). Vá direto para [Corrigir problemas de memória](advanced-memory.md#fixing-memory-problems), [Modelo de decisão opcional](advanced-memory.md#optional-decision-model) ou [Decidir quem vê as novas mensagens](advanced-memory.md#deciding-who-sees-new-messages). Para entender como funciona, veja a [Referência de Advanced memory](advanced-memory.md#advanced-memory-reference).

<a id="troubleshooting"></a>

## Solução de problemas

| Problema | Solução |
| --- | --- |
| O Memory recall não recupera nada | Confira se há uma fonte de embeddings configurada. Se os blocos mostram **Embedding unavailable**, defina um modelo em **Semantic search (embeddings)** ou use o modelo embutido. Veja [Como configurar o Built-in model](../connections/local-model.md). |
| Os blocos mostram **Waiting for vector** | Dê tempo a eles. As impressões digitais são criadas depois das respostas enquanto **Enable memory recall** está ativado. |
| Nada parece relacionado | A recuperação só acrescenta memórias bem relacionadas. Não acrescentar nada é normal. |
| Memory recall não acrescenta nada enquanto o chat é curto | É esperado. A recuperação acrescenta apenas mensagens que não cabem mais na janela de contexto. Veja [O que o Memory recall acrescenta](#what-memory-recall-adds). |
| A recuperação piorou depois de trocar de modelo de embeddings | Clique em **Re-vectorize all** em **Memories for this chat**. |
| Os resumos não são gerados | O chat precisa de uma conta de texto que funcione. O Chat summary usa o **Summary provider**. Se nenhuma funcionar, a geração é pulada. |
| Os resumos da IA nunca aparecem | **Review agent outputs** pode estar esperando a sua aprovação. |
| Um resumo está travado | Resumos com falha são tentados de novo depois de um intervalo. Use **Backfill summary** (Roleplay) ou **Backfill** (Conversation). |

Para outros problemas, veja [Solução de problemas do Marinara Engine](../TROUBLESHOOTING.md).

## Guias relacionados

- [Advanced memory recall](advanced-memory.md)
- [Como configurar o Built-in model](../connections/local-model.md)
- [Conectando a um provedor de IA](../connections/connecting-to-a-provider.md)
- [Conversation mode: primeiros passos](../conversation/getting-started.md)
- [Roleplay mode: primeiros passos](../roleplay/getting-started.md)
- [Solução de problemas do Marinara Engine](../TROUBLESHOOTING.md)
