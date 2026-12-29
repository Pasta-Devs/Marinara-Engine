# Editor de presets e gerenciador de prompts

Um preset é uma planta salva do prompt, o texto que Marinara envia ao modelo a cada resposta. Ele decide o que entra e em que ordem: as suas instruções, o card de personagem, a sua persona, o histórico do chat, as entradas de lorebook e mais. Use o **Preset Editor** (editor de presets) para montar um e depois atribua-o a um chat.

Os presets montam o prompt nos chats de **Roleplay**. Os chats de **Conversation** e **Game** usam um único campo de prompt (veja [Chats de Conversation e Game](#conversation-and-game-chats)). Os presets não precisam de chave de API, mas você ainda precisa de uma conta funcionando para enviar o prompt. Veja [Conectando a um provedor de IA](../connections/connecting-to-a-provider.md).

## Atribuir um preset a um chat

Um preset não faz nada até um chat usá-lo. Em um chat de **Roleplay**, você pode atribuir um preset em um de dois lugares. Para criar seu próprio preset, veja [Criar um preset](#create-a-preset).

Pelo painel **Presets**:

1. Abra o chat.
2. No painel **Presets**, encontre a linha de um preset. No computador, aponte o mouse para a linha para mostrar os botões dela.
3. Clique no botão de chat com um sinal de mais (**Add … to the active chat**, adicionar ao chat ativo). Uma marca de seleção mostra que o preset está em uso. Clique na marca para desfazer a atribuição.

Por **Chat Settings** (configurações do chat):

1. Abra o chat e depois **Chat Settings**.
2. Encontre **Prompt Preset** (preset de prompt) e escolha um preset no menu suspenso.

Se o preset tiver variáveis, a janela **Configure Preset Variables** (configurar as variáveis do preset) abre. Veja [Variáveis de preset](preset-variables.md). Trocar de preset limpa as escolhas de variáveis feitas antes.

<a id="create-a-preset"></a>

## Criar um preset

1. Abra o painel **Presets** pela barra superior.
2. Clique em **Add** (adicionar, o ícone de mais). A janela **Create preset** (criar preset) abre.
3. Digite um **Name** (nome). Ele é obrigatório. Acrescente uma **Description** (descrição), se quiser.
4. Clique em **Create** (criar). O preset abre no **Preset Editor**.
5. Monte o prompt na aba **Sections** (seções).
6. Se você mudou algo nas outras abas, clique em **Save** (salvar), no canto superior direito.

A aba **Sections** (seções) salva sozinha: as seções, os grupos e as variáveis são salvos enquanto você os edita. Nas outras abas, clique em **Save** depois de uma mudança. **Revert** (reverter) volta à última versão salva. Se você sair do editor com edições não salvas, Marinara as salva.

Para exportar um preset, clique em **More** (mais, os três pontos) na barra superior e depois em **Export preset** (exportar o preset). Marinara pede para você salvar antes, se houver edições não salvas. Para excluí-lo, clique em **More** e depois em **Delete preset** (excluir preset).

## O painel Presets

O painel tem quatro abas: **Prompts** (prompts), **Regexes** (scripts de regex), **Tools** (ferramentas) e **Profiles** (perfis). Cada aba tem a mesma fileira de botões no topo e uma caixa de busca. Na aba **Prompts**, use **Add** para criar um preset, ou **Import / Export** (importar / exportar) para carregar um arquivo `.json` ou `.zip` ou salvar presets como arquivos. Para mover, exportar ou excluir vários de uma vez, clique em **More actions** (mais ações, os três pontos ao lado da caixa de busca) e depois em **Select presets** (selecionar presets). **Select all** (selecionar tudo) marca todos os presets nos resultados da busca. A aba **Regexes** reúne os scripts de regex. Veja [Scripts de regex](../extending/regex-scripts.md#manage-your-scripts). A aba **Tools** reúne as ferramentas personalizadas. Veja [Ferramentas personalizadas](../extending/custom-tools.md). A aba **Profiles** reúne os perfis de configurações de chat. Veja [Perfis de configurações](../chats/settings-profiles.md#the-profiles-tab).

- **Search presets** (buscar presets) filtra a lista.
- O menu de ordenação oferece **Manual order** (ordem manual), **A-Z**, **Z-A**, **Newest**, **Oldest**, **Most tokens** (mais tokens) e **Fewest tokens** (menos tokens). A contagem inclui apenas o texto das seções ativadas, ou seja, as instruções que o preset sempre envia. Seções marcadoras, como personagem, lorebook e histórico do chat, são preenchidas para cada chat e ficam fora da contagem. Cada linha mostra a estimativa. Com **Manual order**, arraste uma linha, ou pressione <kbd>Alt</kbd>+<kbd>Up</kbd> ou <kbd>Alt</kbd>+<kbd>Down</kbd> em uma linha selecionada. Em uma tela sensível ao toque, mantenha uma linha pressionada para pegá-la.
- **New Folder** (nova pasta) agrupa os presets. Arraste um preset para uma pasta, e dê um duplo clique ou um toque duplo em uma pasta para renomeá-la. As pastas podem conter pastas: veja [Pastas dentro de pastas](../characters/library-organization.md#folders-inside-folders).

Cada linha mostra o nome, o formato de envelopamento, a quantidade de seções e o autor. O selo **DEFAULT** marca o preset padrão marcado com estrela. Clique em uma linha para abri-la.

### Deixar o painel Presets flutuando (computador)

Clique em **Float Presets** (deixar Presets flutuando) no cabeçalho do painel, o botão de picture-in-picture, ou puxe o cabeçalho com firmeza, para abrir o painel em uma janela própria ao lado do seu trabalho. Quando a janela está larga, a lista de cada aba mostra as linhas em duas colunas, e em três numa janela muito larga. Você move, encaixa e fecha essa janela da mesma forma que a janela Settings: veja [Deixar um painel flutuando ao lado do seu trabalho](../chats/windows-and-layouts.md#float-a-panel-beside-your-work-computer).

## As abas do Preset Editor

| Aba | O que ela contém |
| --- | --- |
| **Overview** (visão geral) | Nome, autor, descrição, imagem e formato de envelopamento. |
| **Parameters** (parâmetros) | As configurações de geração iniciais. Veja [Parâmetros de geração](generation-parameters.md). |
| **Sections** | A estrutura do prompt, montada com blocos e marcadores. |
| **Prompts** | Os prompts de modo dos chats de Conversation e Game. |
| **Regex** | Os scripts de regex vinculados a este preset e o **Scoped regex default** (padrão de regex com escopo). Veja [Scripts de regex](../extending/regex-scripts.md). |

### Aba Overview

- **Name** é o título no painel **Presets**.
- **Description** é um resumo curto.
- **Wrap Format** (formato de envelopamento) controla como as seções são formatadas (veja [Formatos de envelopamento](#wrap-formats)).
- **Author** (autor) é um nome opcional de quem criou o preset, útil quando você compartilha um preset.

Dois cartões somente leitura mostram as contagens de **Sections** e **Groups**.

### Aba Prompts

- **Conversation Mode** é uma caixa de texto para o prompt de Conversation deste preset. Deixe vazia para usar o prompt integrado.
- **Roleplay Mode** não é editável aqui. O Roleplay usa o prompt montado a partir das suas **Sections**.
- **Game Mode** é uma caixa de texto para o prompt de Game deste preset. Deixe vazia para usar o prompt integrado.

<a id="game-story-settings"></a>

#### Configurações de história do jogo

Um preset pode incluir um estilo de história, um nível de violência e limites de conteúdo para o Game Mode, para que você não precise defini-los em cada jogo. Veja [Estilo da história, violência e limites de conteúdo](../game/story-settings.md#story-style-violence-and-content-boundaries).

1. Na aba **Prompts**, em **Game story settings** (Configurações de história do jogo), ative **Bring story settings to games that use this preset** (Levar as configurações de história para os jogos que usam este preset).
2. Escolha um **Story style** (Estilo da história) e um nível de **Violence** (Violência). **Follow rating** (Seguir a classificação) mantém a violência de cada jogo no padrão da classificação dele.
3. Opcional: escreva os **Content boundaries** (Limites de conteúdo), um por linha.
4. Clique em **Save** (Salvar).

Quando você escolhe o preset para um jogo, no assistente de configuração ou em **Chat Settings → Prompt Preset** (Configurações do chat → Preset de prompt), o jogo assume o estilo de história e a violência do preset. Os limites do preset são acrescentados aos que o jogo já tem, então nenhum dos limites do próprio jogo é removido. Edições posteriores no preset não mudam os jogos que já o escolheram. A configuração é mantida quando você duplica, exporta ou importa o preset.

<a id="edit-marinaras-universal-preset"></a>

## Editar o Marinara's Universal Preset

O **Marinara's Universal Preset** é o preset embutido, marcado com o selo **Built-in** no painel **Presets**. Abra-o e edite-o como qualquer outro preset. As suas edições são mantidas quando você atualiza Marinara.

Para desfazer as suas edições, restaure a versão embutida:

1. Abra o preset e clique em **More** (os três pontos) na barra superior. Quando o preset ficar diferente da versão embutida, o menu terá **Restore defaults** (restaurar os padrões).
2. Clique em **Restore defaults** e depois de novo em **Restore defaults** para confirmar. As suas edições salvas e não salvas no preset são substituídas.

Excluir o preset pelo painel **Presets** também restaura os padrões dele, em vez de removê-lo, então os chats que o usam continuam com ele.

Quando uma atualização traz uma nova versão do preset, Marinara só a aplica se você não tiver editado o preset. Se tiver, as suas edições são mantidas, e **Restore defaults** substitui o seu preset pela nova versão.

O preset fornece o texto do prompt, mas nenhum parâmetro de geração, então a aba **Parameters** dele não tem configurações. As configurações antigas de amostragem, raciocínio, formatação e tokens salvas nele são ignoradas, e no lugar delas valem as configurações do seu modelo, as substituições do chat e os padrões do aplicativo.

<a id="sections-and-markers"></a>

## Seções e marcadores

A aba **Sections** é onde você monta o prompt. As seções são montadas de cima para baixo.

1. Clique em **Add Section** (adicionar seção).
2. Escolha **Prompt Block**, um marcador ou uma seção de agente. A lista é agrupada pelo que cada seção insere, e a caixa de busca encontra uma pelo nome ou pela descrição. **In preset** (no preset) mostra o que o preset já tem.

Um **Prompt Block** é um texto que você escreve: instruções de sistema, regras de tom, qualquer coisa que você queira em todo prompt. Um marcador não tem texto próprio. Marinara o preenche com o conteúdo atual do chat quando envia o prompt.

| Marcador | O que insere |
| --- | --- |
| **Character Info** | Os detalhes do card de personagem ativo. |
| **Persona** | Os detalhes da sua persona ativa. |
| **Chat History** | As mensagens do chat. |
| **Recent History** (histórico recente) | As mensagens mais recentes do chat, tiradas de **Chat History**. Veja [Dividir o histórico com Recent History](#split-the-history-with-recent-history). |
| **Chat Summary** | O resumo compilado do chat. |
| **Older Summaries** (resumos mais antigos) | Os resumos mais antigos que **Semantic retrieval** recupera para uma resposta, tirados de **Chat Summary**. Veja [Mover os resumos recuperados com Older Summaries](#move-recalled-summaries-with-older-summaries). |
| **Dialogue Examples** | Os diálogos de exemplo do personagem. |
| **Lorebook Marker (All)** | Todas as entradas de lorebook ativas. |
| **Lorebook Marker (Before)** | As entradas de lorebook configuradas para ir antes. |
| **Lorebook Marker (After)** | As entradas de lorebook configuradas para ir depois. |
| **Recuperação de memórias** | As memórias que a [Recuperação de memórias](../agents/memory.md) encontra para cada resposta. Sem este marcador, elas ficam logo antes do histórico do chat. |

A linha de um marcador mostra o selo **MARKER**. Não é possível digitar na maioria dos marcadores. Use **Lorebook Marker (All)**, a menos que você queira dividir as entradas de lorebook entre antes e depois.

Cinco marcadores mais raros:

- **Current Scene Summary** e **Recalled Scenes** posicionam os resumos que o Advanced Memory Recall cria. Sem um marcador **Recalled Scenes**, eles aparecem antes do histórico do chat. Veja [Advanced Memory Recall](../agents/advanced-memory.md#preset-placement).
- **Others' Public Faces** (faces públicas dos demais personagens) posiciona as faces públicas dos outros personagens em um chat de grupo de Roleplay no modo Individual com **Others' Public Faces** ativado. Coloque-o ao lado de **Character Info** ou **Persona** para manter as descrições dos personagens juntas. Sem esse marcador, ou com ele oculto, elas vão logo depois da primeira mensagem de sistema. Veja [Chats em grupo e conversas em grupo](../chats/group-chats.md).
- **Current Wardrobe** posiciona a nota que diz o que cada personagem está vestindo neste chat. Sem esse marcador, ela vai logo depois do histórico do chat. Oculte o marcador para deixar a nota de fora. Veja [Criando e editando personagens](../characters/creating-and-editing-characters.md).
- **ID Macro Cards** posiciona os cards de personagem que você puxa para um prompt digitando o ID do card de um personagem entre chaves duplas. Sem esse marcador, eles vão para a posição padrão. Veja [Macros de prompt](macros.md).

Sem um marcador **Dialogue Examples** ativado, os diálogos de exemplo preenchidos são acrescentados ao **Character Info** depois do cenário, no formato de envelopamento do preset. Acrescente o marcador para escolher a posição. Marinara nunca os inclui duas vezes.

Se o seu chat tiver lorebooks ativos, mas o preset não tiver marcador de lorebook, um aviso diz: "Add a lorebook marker when this preset should receive active lorebook entries." Acrescente um marcador para que as entradas cheguem ao modelo. Veja [Visão geral dos lorebooks](../lorebooks/overview.md).

Se você tem agentes personalizados com "inject as section" ativado, o menu de adição mostra **Agent Sections** (seções de agente). Cada uma insere a saída mais recente daquele agente, e você pode acrescentar as suas próprias instruções em volta dela.

### Editar uma seção

1. Clique no nome ou na seta de uma seção para expandi-la.
2. Mude o **Name** ou o papel dela (**System**, **User** ou **Assistant**).
3. Em um **Prompt Block**, edite o texto. Ele aceita [macros](macros.md).

Cada mudança é salva sozinha.

Os controles da linha:

- **Duplicate** (duplicar) copia a seção.
- O ícone de olho liga ou desliga a seção.
- **Delete** (excluir) remove a seção.
- Para reordenar, arraste pela alça, use as setas para cima e para baixo, ou pressione e segure em uma tela sensível ao toque.

### Grupos

Um grupo envolve várias seções em um só contêiner.

1. Na aba **Sections**, clique em **Groups** (grupos) e depois em **New Group** (novo grupo).
2. Clique no nome do grupo para renomeá-lo.
3. Expanda uma seção e escolha o grupo no menu suspenso **Group** dela.

Com **XML**, um grupo vira uma marcação pai. Com **Markdown**, ele vira um título. Se as seções de um mesmo grupo não estiverem uma ao lado da outra, cada uma recebe sua própria marcação ou título. Excluir um grupo não exclui as seções dele. As seções permanecem, mas deixam de pertencer a um grupo.

### Posição e profundidade

Cada seção tem uma **Position** (posição) no editor dela.

- **Ordered (in sequence)** (em sequência) coloca a seção onde ela está na lista. Essa é a escolha normal.
- **Depth (from end of chat)** (a partir do fim do chat) coloca a seção um número definido de mensagens acima do fim do chat, usando o número **Depth** (profundidade). Uma profundidade de 0 coloca a seção depois da última mensagem. Use para lembretes que o modelo deve ver perto das mensagens mais recentes.

<a id="wrap-formats"></a>

## Formatos de envelopamento

**Wrap Format**, na aba **Overview**, define como cada seção é envelopada.

| Formato | Resultado |
| --- | --- |
| **XML** | Cada seção fica entre marcações. Os grupos viram marcações pai. Este é o padrão. |
| **Markdown** | Cada seção ganha um título. Os grupos viram títulos de nível mais alto. |
| **None** | Nenhum envelopamento. O conteúdo é enviado como foi escrito. |

XML serve para a maioria dos modelos. Teste os outros só se um modelo responder melhor sem marcações.

Para enviar um único **Prompt Block** sem a marcação ou o título dele, expanda o bloco e ligue **Send without wrapper** (enviar sem envelopamento). A marcação de um grupo ainda pode ficar em volta dele, então, para enviar o bloco sem nenhuma marcação ou título, tire-o também do grupo. Os marcadores sempre mantêm o envelopamento, e o botão liga/desliga fica oculto quando o formato é **None**.

<a id="conversation-and-game-chats"></a>

## Chats de Conversation e Game

Esses chats não montam o prompt a partir das Sections. Eles usam um único prompt de modo. Em **Chat Settings**, a seção **Prompt Preset** tem um menu suspenso **Prompt source** (origem do prompt) com os seus presets. Ele começa em **Default conversation prompt** ou **Default game prompt**, ou mostra **No presets available** quando você não tem nenhum. Enquanto um chat de Conversation está aberto, o painel **Presets** não tem um botão para adicionar um preset ao chat.

Abaixo do menu suspenso, um selo mostra de onde vem o prompt.

| Selo | Significado |
| --- | --- |
| **Default** | O prompt integrado. |
| **Preset** | O prompt do preset escolhido. |
| **Style** | O prompt do estilo de prompt do GM selecionado. Só em chats de Game. |
| **Custom** | Uma edição local, só para este chat. Ela prevalece sobre todas as outras. |

A caixa de texto mostra o prompt em uso. Edite-a para criar uma cópia local deste chat. Se o seu texto for idêntico ao do preset ou ao padrão, Marinara o considera não personalizado. Enquanto existe uma edição personalizada, aparece um ícone de redefinir (dica **Reset to default prompt**).

Os chats de Game acrescentam mais controles. **Story style**, **Violence**, **Content boundaries** e **Rating guidelines** (Diretrizes da classificação) definem o que a história do jogo pode conter. Veja [Mudar durante um jogo](../game/story-settings.md#change-them-during-a-game). Outros dois moldam o prompt. **GM prompt style** (estilo de prompt do GM) substitui só o prompt de Game, e uma edição local do chat ainda prevalece. **Extra instructions** (instruções extras) acrescenta texto ao prompt de Game, até 2000 caracteres, como "Write in the style of Terry Pratchett."

<a id="order-sections-for-prompt-caching"></a>

## Ordenar as seções para o cache de prompts

O cache de prompts permite que um serviço reutilize o começo de um prompt que já leu, para que chats longos custem menos e respondam mais rápido. O serviço só reutiliza o prompt até o primeiro texto que mudou desde a última mensagem. Por isso, mantenha o texto que não muda perto do início e coloque o texto que muda com frequência no fim do prompt. A cobrança e os tamanhos mínimos de cache dependem do provedor e do modelo.

Textos que costumam mudar de uma mensagem para a outra:

- **Memórias recuperadas.** Por padrão, elas vêm antes do histórico do chat, então, quando mudam, o serviço não consegue reutilizar o histórico em cache. Para posicioná-las, adicione um marcador **Recuperação de memórias** ao preset. Arraste-o para baixo de **Histórico do chat**, ou defina sua **Posição** como **Profundidade (a partir do fim do chat)** para colocá-lo dentro do histórico. As respostas seguem as memórias mais de perto quando o modelo as lê antes da história, e é por isso que elas vêm antes do histórico por padrão.
- **Resumos recuperados.** Os resumos que **Semantic retrieval** recupera mudam do mesmo jeito. Um marcador **Older Summaries** os move para baixo do histórico. Veja [Mover os resumos recuperados com Older Summaries](#move-recalled-summaries-with-older-summaries).
- **Detalhes que mudam durante a história**, como entradas de lorebook ou seções de agentes. Coloque-os entre **Chat History** e **Recent History**. Veja [Dividir o histórico com Recent History](#split-the-history-with-recent-history).
- **Blocos de decisão e variáveis de preset.** Uma ramificação de decisão alterada, ou um valor de variável que uma decisão muda, impede a reutilização a partir daquele ponto. Uma parte anterior que não mudou ainda pode ser reutilizada. Veja [Blocos de decisão e cache de prompts](#decision-blocks-and-prompt-caching).
- **Histórico do chat cortado.** Quando **Limit Context Messages** (limitar as mensagens de contexto) descarta a mensagem mais antiga a cada turno, o começo do histórico muda a cada turno. Veja [Descartar mensagens antigas em etapas](generation-parameters.md#drop-old-messages-in-steps).

Em uma conta direta da Anthropic com **Enable prompt caching** (ativar o cache de prompt) ligado, Marinara marca o fim do prompt de sistema e uma mensagem do chat que fica **Cache depth** (profundidade do cache) mensagens antes da mais recente (5 por padrão). Uma mudança antes do histórico pode invalidar o limite do sistema e o histórico posterior. Uma mudança depois do limite marcado no histórico pode preservar a parte em cache. Veja o [guia de cache de prompts da Anthropic](https://platform.claude.com/docs/en/build-with-claude/prompt-caching) ou o [guia de cache de prompts da OpenAI](https://developers.openai.com/api/docs/guides/prompt-caching) atual do provedor.

<a id="decision-blocks-and-prompt-caching"></a>

### Blocos de decisão e cache de prompts

Uma seção pode conter um bloco de decisão, `{{#if decision:"..."}}`, para que essa parte só seja enviada quando uma declaração sobre o chat for verdadeira. Veja [Consultar o modelo de decisão](conditional-prompts.md#asking-the-decision-model).

Coloque os blocos de decisão que mudam com frequência no fim do prompt, como nas instruções pós-histórico ou em uma nota do autor perto do fim. Mantenha uma decisão perto do início só quando a resposta dela raramente muda. As opções de variáveis de preset funcionam do mesmo jeito, porque seu texto é inserido onde `{{name}}` aparece. O cache de respostas do próprio Marinara, que reutiliza respostas de decisão em uma regeneração, é separado do cache de prompts do provedor. Veja [Reutilização de respostas](conditional-prompts.md#answer-reuse).

As declarações em seções e grupos desativados nunca são perguntadas e não contam para **Decision statements per turn** (declarações de decisão por turno).

## Conferir o que a IA recebeu

**Peek Prompt** mostra o prompt montado por inteiro para uma mensagem. É o jeito mais rápido de investigar uma resposta estranha. Veja [Peek Prompt: veja o que a IA recebeu](../chats/peek-prompt.md).

<a id="split-the-history-with-recent-history"></a>

## Dividir o histórico com Recent History

**Recent History** insere as mensagens mais recentes do chat na sua posição na lista, e **Chat History** insere as mais antigas. As seções que você coloca entre os dois marcadores ficam entre as mensagens mais antigas e as mais recentes. Use para detalhes que mudam durante a história, como o local da cena ou quem está presente. Detalhes que nunca mudam ficam acima de **Chat History**.

1. Na aba **Sections**, clique em **Add Section** e depois em **Recent History**. Ele é colocado logo depois de **Chat History**.
2. Expanda o marcador e defina **Recent messages** (mensagens recentes). O padrão é 4.
3. Arraste as seções que mudam, como um **Lorebook Marker** ou uma seção de agente, para entre **Chat History** e **Recent History**.

Isso ajuda de duas formas. O modelo lê os detalhes que mudam perto das mensagens mais recentes, então os mantém em mente. As mensagens mais antigas continuam iguais de uma mensagem para a seguinte, então um serviço com cache de prompts pode reutilizá-las. Com Claude e o cache ativado, o ponto de cache do histórico fica no fim das mensagens mais antigas.

- **Max messages** (máximo de mensagens) em **Chat History** conta as duas partes juntas. Deixe vazio para enviar todas as mensagens.
- Quando há menos mensagens do que o valor de **Recent messages**, todas vão para **Recent History**.
- Uma seção com **Depth (from end of chat)** conta apenas mensagens do chat. Uma profundidade maior que **Recent messages** coloca a seção entre as mensagens mais antigas e impede que o cache as reutilize.
- Sem **Chat History**, **Recent History** envia o histórico inteiro. Um **Recent History** acima de **Chat History**, ou um segundo marcador desse tipo, não envia nada. A linha mostra um aviso em cada caso.
- Com **XML**, as mensagens mais antigas ficam entre marcações `<chat_history>`, as mais recentes entre `<recent_history>`, e a última mensagem entre `<last_message>`.
- Versões mais antigas do Marinara não reconhecem **Recent History** e podem recusar um preset que o contenha quando você o importa.

<a id="move-recalled-summaries-with-older-summaries"></a>

## Mover os resumos recuperados com Older Summaries

Em um chat de Roleplay longo com **Semantic retrieval** ativado, uma resposta recebe os resumos mais recentes e, além deles, os mais antigos que combinam com o que está acontecendo agora. Sem este marcador, **Chat Summary** contém os dois tipos. Com ele, **Chat Summary** mantém os resumos recentes, e **Older Summaries** insere os recuperados na sua posição. Veja [Semantic retrieval](../agents/memory.md#semantic-retrieval).

Esta ordem funciona bem:

1. **Chat Summary**: os resumos recentes, logo antes das mensagens que vêm depois deles.
2. **Chat History**: as mensagens mais antigas.
3. **Older Summaries**: resumos antigos que combinam com o que está acontecendo agora.
4. Marcadores de lorebook e outras seções que mudam.
5. **Recent History**: as mensagens mais recentes.

Os resumos recuperados podem mudar a cada mensagem. Abaixo de **Chat History**, eles deixam de impedir que o histórico seja aproveitado pelo cache de prompts.

Para adicioná-lo, clique em **Add Section** e depois em **Older Summaries**. Ele é colocado logo antes de **Recent History**. Sem **Recent History**, fica logo depois de **Chat Summary**, e você pode arrastá-lo mais para baixo.

- A quantidade de resumos recentes e recuperados vem dos controles deslizantes de **Semantic retrieval** no painel **Chat Summary** do chat.
- Com **Semantic retrieval** desativado, ou sem fonte de embeddings, todos os resumos ficam em **Chat Summary** e o marcador não envia nada.
- Com o marcador oculto, os resumos recuperados voltam para **Chat Summary**.
- Com o Advanced Memory ativado, o marcador não envia nada, porque o Advanced Memory posiciona os resumos por conta própria.
- Só o primeiro **Older Summaries** de um preset é usado.
- **Peek Prompt** mostra para onde cada resumo foi, sob o selo **Exact Text Model Request**. A **Live Preview** não recupera nada, então nela todos os resumos aparecem em **Chat Summary**.
- Versões mais antigas do Marinara não reconhecem **Older Summaries** e podem recusar um preset que o contenha quando você o importa.

## Guias relacionados

- [Variáveis de preset](preset-variables.md)
- [Macros de prompt](macros.md)
- [Parâmetros de geração](generation-parameters.md)
- [Perfis de configurações](../chats/settings-profiles.md)
- [Visão geral do painel Chat Settings](../chats/chat-settings.md)
- [Peek Prompt: veja o que a IA recebeu](../chats/peek-prompt.md)
