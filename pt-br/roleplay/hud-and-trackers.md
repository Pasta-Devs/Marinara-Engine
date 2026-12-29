# HUD e trackers do Roleplay

O HUD (heads-up display) mostra detalhes atuais da história em um chat de Roleplay: a hora, o clima, quem está presente, os seus atributos, os seus itens e as suas missões. Você pode corrigir qualquer valor na mão, bloquear um valor para que a IA pare de mudá-lo e executar um tracker de novo quando quiser.

Os valores vêm dos agentes de tracker. Um agente é um ajudante que roda junto com as respostas. Um agente de tracker acompanha a história e atualiza uma parte do HUD depois de cada mensagem. Um widget só aparece quando está ativado no chat o agente dele, ou um [agente personalizado](../agents/custom-agents.md) que atualiza o mesmo tracker.

## Ativar o HUD

Antes de começar: instale os agentes de tracker que quiser, como **World State**, em **Agents → Agent Organizer** (agentes → Organizador de agentes).

1. Abra **Chat Settings** (configurações do chat) pelo botão de controles deslizantes no chat.
2. Vá até **Agents** (agentes) e ative **Enable Agents** (ativar agentes).
3. Adicione os agentes pelas listas abaixo do botão liga/desliga. Para um HUD básico, adicione primeiro **World State**. Adicione **Persona Stats**, **Character Tracker** ou **Quest Tracker** para ter mais.
4. Envie uma mensagem.

Depois da resposta, o tracker aparece. No celular, você vê o botão **World State**. No computador, você vê o **Tracker Panel** ou a janela **Trackers** (veja abaixo). A tabela de widgets mostra qual agente alimenta cada widget.

Se não funcionou: sem nenhum agente de tracker ativado, o HUD não mostra widgets. Confira se **Enable Agents** está ativado.

## Onde o HUD aparece

No celular, os trackers são os botões móveis **World State** e **Player & Tracker**. Toque em um deles para abrir o painel e em **X** para fechá-lo. Assim que World State tem detalhes, o botão dele mostra um pequeno banner com o local, o dia, a hora, o clima e a temperatura. Você pode arrastar qualquer um dos dois botões para qualquer lugar, e o chat lembra onde você o deixou. Os botões seguem o **Chat widget style** (estilo dos widgets do chat) escolhido em **Settings → Appearance → App Style** (Configurações → Aparência → Estilo do aplicativo). Se você não quiser o botão World State flutuando sobre o chat, ative **World State in the top bar** (estado do mundo na barra superior) em **Settings → Appearance → Tracker Panel**: o botão dele passa para a barra superior e não pode ser arrastado.

No computador, os mesmos trackers aparecem em um de dois lugares:

- O **Tracker Panel** (painel de trackers): um painel lateral ao lado das suas mensagens. Ele vem ativado por padrão. O botão do dado na barra de título de **Chat Settings** o liga e desliga.
- A janela **Trackers**: uma janela móvel que reúne os trackers quando o Tracker Panel está desligado.

Você usa só um dos dois de cada vez. Veja [O Tracker Panel](#the-tracker-panel) e [A janela Trackers](#the-trackers-window).

<a id="the-hud-widgets"></a>

## Os widgets do HUD

| Widget | Precisa deste agente | Mostra |
| --- | --- | --- |
| **World State** | World State | Local, data, hora, clima, temperatura e os seus campos de mundo personalizados |
| **Persona Stats** | Persona Stats | As barras de status da persona e uma linha de status, além de recursos de RPG, roupa e campos personalizados quando ativados |
| **Present Characters** | Character Tracker | Quem está na cena, com humor, aparência e campos personalizados |
| **Inventory** | Inventory Tracker | Listas separadas para moedas, equipamento em uso e itens carregados |
| **Active Quests** | Quest Tracker | O seu objetivo atual |
| **Custom** | Custom Tracker | Os seus próprios campos com nome, como contadores ou moeda |

O widget **Inventory** organiza as entradas em três grupos, **Currencies**, **Equipped** e **Inventory**, e nunca lista o equipamento em uso duas vezes.

Cada entrada aparece como uma pequena etiqueta arredondada. Uma quantidade, como `×4`, só aparece quando é maior que um. Para mudar a quantidade de uma entrada que tem só um, ative o modo de adição ou o modo de bloqueio: os dois mostram o controle de quantidade em todas as entradas. O modo de adição é o botão **+** atrás do ícone de controles deslizantes no cabeçalho do Tracker Panel. O [modo de bloqueio](#lock-mode) é explicado abaixo.

Um [agente personalizado](../agents/custom-agents.md#what-a-tracker-agent-may-return) pode mostrar um widget sem o agente da tabela. O **Result Type** (tipo de resultado) dele decide qual. **Game State** mostra **World State**. **Persona Stats**, **Character Tracker**, **Inventory Tracker** e **Custom Tracker** mostram o widget do agente com o mesmo nome.

Uma seção recolhida na janela Trackers mostra uma pequena prévia: **Inventory** mostra o número de entradas, e **Custom** mostra os campos um de cada vez.

## Editar o valor de um tracker

Todos os campos são editáveis, então você pode corrigir um valor que a IA errou. A sua edição é salva na hora. A próxima resposta parte do valor que você corrigiu, inclusive quando você regenera ou dá swipe na resposta corrigida.

1. Abra o tracker: toque no botão dele no celular, ou abra a seção dele no Tracker Panel ou na janela Trackers no computador.
2. Clique no valor e digite o novo. No celular, toque duas vezes no valor em **Player & Tracker**.
3. Para um texto longo, clique em **Expand editor** (expandir o editor, as duas setas acima do campo) e escreva em um editor grande. No celular, ele ocupa a tela inteira. Feche-o para salvar.

**Expand editor** aparece enquanto você edita um texto como **Look**, **Outfit**, **Thinks**, um valor do mundo, um campo personalizado ou uma missão. Quando o campo tem só uma linha, um texto com quebras de linha abre direto no editor grande. Se uma resposta mudar o campo enquanto o editor estiver aberto, ao fechá-lo fica o texto que você digitou, ou o texto da resposta, se você não digitou nada. Quando uma resposta reescreve ou remove o objetivo de missão que você está editando, o editor fecha sem salvar. Um tracker destacado em uma janela própria do navegador não tem **Expand editor**.

- **World State**: **Location**, **Date**, **Time**, **Weather**, **Temperature** e os campos de mundo personalizados. Para escolher a data em um calendário, clique no ícone de calendário ao lado dela, escolha um dia e clique em **Set date** (definir a data). O Marinara salva a data em inglês com o dia da semana, por exemplo "Wednesday, October 14, 2026".
- **Persona Stats**: uma linha **Status** e barras com nome, com valor atual e valor máximo. Adicione ou remova barras. Uma barra com [faixas no card da persona](../characters/colors-and-stats.md#say-what-a-status-bar-means) também mostra o nome da faixa atual. Uma barra com mínimo próprio mostra as duas pontas, e o valor dela fica entre as duas. Com as opções correspondentes de **Persona fields** (campos da persona) ligadas no agente, aparecem abaixo das barras uma linha **Outfit** (roupa), os campos personalizados e os recursos de RPG, como HP e MP. Edite e trave esses valores como os das barras. Os recursos vêm da persona, e os nomes dos campos, das configurações do agente.
- **Present Characters**: adicione ou remova personagens. Edite o emoji, o nome, **Mood**, **Look**, **Outfit**, **Thinks** (pensamentos particulares) e os campos personalizados de cada um. Você pode enviar um avatar para cada um. No Tracker Panel e na janela Trackers, o botão de estrelinhas liga ou desliga os avatares automáticos.
- **Inventory**: adicione ou remova entradas em **Currencies**, **Equipped** e **Inventory**. Edite os nomes e as quantidades. Para mover um item para outro grupo, remova-o e adicione-o lá.
- **Active Quests**: adicione ou remova missões. Cada missão tem objetivos com caixas de seleção.
- **Custom**: adicione, remova ou edite os campos de nome e valor.

Para corrigir muitos valores de uma vez, use o [State Editor](#the-state-editor).

<a id="lock-mode"></a>

## Modo de bloqueio

Os agentes de tracker sobrescrevem os valores do HUD depois de cada turno. O modo de bloqueio permite proteger um valor. A próxima execução automática não altera um campo bloqueado. Use o modo de bloqueio quando a IA insiste em mudar um valor para algo errado.

1. Abra o tracker.
2. Clique no botão liga/desliga de bloqueio perto do topo do tracker (dica **Enter lock mode**). No Tracker Panel, ele fica atrás do ícone de controles deslizantes no cabeçalho. Um pequeno botão de cadeado aparece ao lado de cada valor editável.
3. Clique no cadeado ao lado do valor (dica **Lock field**). Os campos bloqueados ficam marcados.

Para desbloquear, clique no mesmo botão de novo (**Unlock field**). Para sair do modo de bloqueio, clique de novo no botão liga/desliga do topo (**Exit lock mode**). O modo de bloqueio vale para o HUD inteiro, então ativá-lo em um tracker mostra os cadeados em todos.

Os bloqueios também se aplicam aos [agentes personalizados](../agents/custom-agents.md#what-a-tracker-agent-may-return) que editam trackers.

O tracker pode já listar alguém como personagem secundário. Se depois você adicionar ao chat um card de personagem para essa pessoa, a próxima execução do tracker vincula a entrada dela a esse card e mantém os bloqueios e os campos ocultos da entrada. O card mantém o próprio retrato. Um nome mais curto é vinculado ao card se estiver listado em **Other names**, e o tracker continua exibindo o nome usado na história.

## Executar um tracker de novo

Para atualizar um tracker agora em vez de esperar a próxima mensagem, clique no botão de seta circular dentro dele. Ele executa de novo só aquele tracker no turno mais recente. A dica traz o nome do tracker, por exemplo **Re-run world state tracker only**. Um tracker que só um agente personalizado atualiza não tem esse botão.

Para que um tracker rode só quando você pedir, abra **Chat Settings → Agents → Trackers Control** e ative o tracker em **Individual tracker schedule** (programação individual dos trackers). Um tracker manual não roda depois de cada resposta.

Enquanto pelo menos um tracker for manual, aparece um botão de atualizar: no topo do chat no celular e ao lado do título da janela Trackers no computador. Clique nele para executar os trackers manuais no turno atual.

**Agent activity** (atividade dos agentes) é onde você executa todos os trackers de novo, tenta novamente os agentes que falharam e usa **Clear Trackers**. Veja [Agent activity](getting-started.md#agent-activity).

> **Aviso:** **Clear Trackers** apaga todo o estado do mundo registrado no chat e não pode ser desfeito.

<a id="fill-in-trackers-from-earlier-messages"></a>

## Preencher os trackers com mensagens anteriores

Os trackers leem só as mensagens mais recentes. Depois de ativar um em um chat longo, ou de adicionar uma barra ou um campo personalizado, use **Backfill Trackers** (preencher os trackers) para que ele leia as mensagens que perdeu.

Antes de começar: ative os trackers neste chat. O preenchimento envia muitas requisições ao modelo, então confira primeiro o número que a janela mostra.

1. Abra [Agent activity](getting-started.md#agent-activity) e clique em **Backfill Trackers**, abaixo de **Re-run Trackers** (executar os trackers de novo).
2. Em **Trackers**, desmarque a caixa de cada tracker que não deve ser executado.
3. Em **Messages** (mensagens), escolha **Whole chat** (o chat inteiro), ou **Last messages** (últimas mensagens) e um número. O chat inteiro começa na mensagem que você marcou com **Mark as new start** (marcar como novo início), se houver uma. As mensagens ocultas da IA ficam de fora.
4. Defina **Messages per step** (mensagens por etapa). Os trackers leem essa quantidade de mensagens por vez, da mais antiga para a mais recente.
5. Confira a linha de baixo, por exemplo "12 steps, about 12 requests." (12 etapas, cerca de 12 requisições), e clique em **Start Backfill** (iniciar o preenchimento).

A janela mostra quais mensagens os trackers estão lendo. Você pode fechá-la e continuar lendo o chat, mas não pode enviar uma mensagem até o preenchimento terminar. Para vê-la de novo, clique em **Show Backfill Progress** (mostrar o progresso) em Agent activity. No fim, um aviso aparece e os trackers mostram os novos valores, salvos na resposta mais recente.

- **Keep values that are already filled in** (manter os valores já preenchidos; ativado por padrão): preenche só o que está vazio ou ainda está no valor inicial. Desative para substituir os valores que você tem agora. Os [campos bloqueados](#lock-mode) mantêm o valor nos dois casos.
- **Messages per step**: de 5 a 100, 20 por padrão. Menos mensagens por etapa captam mais detalhes e cabem em modelos com uma janela de contexto pequena (a quantidade de texto que um modelo consegue ler de uma vez). Mais mensagens por etapa fazem menos requisições.

Nada é salvo antes do fim. Se você clicar em **Stop** (parar), fechar o Marinara ou uma etapa falhar duas vezes, os trackers ficam como estavam.

Se não funcionou: o erro informa as mensagens que os trackers não conseguiram ler. Comece de novo com menos **Messages per step**, ou use um modelo com uma janela de contexto maior para os agentes de tracker.

<a id="the-trackers-window"></a>

## A janela Trackers

No computador, os trackers aparecem na janela **Trackers** quando o Tracker Panel está desligado. Se houver espaço ao lado das suas mensagens, a janela abre à esquerda. Caso contrário, começa como um pequeno botão **Trackers** no canto superior esquerdo do chat. Clique no botão para abri-la. Um chat com layout salvo mantém a sua disposição.

Mova a janela pela barra de título e redimensione-a pelas bordas. Os botões no canto superior direito são:

- **Pin** (fixar): mantém a janela aberta quando você clica fora. A janela começa fixada.
- **Lock** (travar): impede que a janela seja movida ou redimensionada e impede que o botão dela seja arrastado. O botão continua abrindo a janela.
- **Close** (fechar): reduz a janela ao botão móvel **Trackers**.

**Reset View** (redefinir a visualização), em Chat Settings, limpa a disposição salva. Marinara então mostra a janela ou o botão, dependendo do espaço disponível.

Cada tracker tem uma seção recolhível. Clique no cabeçalho dela para recolhê-la até uma pequena prévia, e clique de novo para abri-la. Marinara lembra quais você recolheu.

Para dar a um tracker uma janela própria, clique no botão de destacar ao lado da seta dele, ou arraste o título dele para fora da janela Trackers. A nova janela começa sem fixação. Fixe a janela para mantê-la aberta. O **X** reduz a janela a um pequeno botão com o ícone do tracker. Já **World State** vira um banner, com o mesmo local, data, hora, clima e temperatura do celular, para que você possa arrastá-lo para qualquer lugar, como o centro do topo do chat. Passe o cursor sobre um ícone do banner para ver o valor dele. Para devolvê-lo, clique em **Put back in Trackers** (a seta curva à esquerda do **X**) ou arraste-o sobre a janela Trackers. Cada chat lembra quais trackers você destacou e onde os colocou.

<a id="the-tracker-panel"></a>

## O Tracker Panel

O **Tracker Panel** é um painel lateral maior, com os mesmos dados. Ele também mostra os retratos e os pensamentos dos personagens.

1. Abra **Chat Settings**.
2. Clique no botão **Tracker Panel** (o dado) na barra de título, ao lado de fixar e travar. Ele fica destacado enquanto o painel está ativado.
3. Clique nele de novo para ocultar o painel. No computador, os trackers passam a aparecer na janela Trackers.

No computador, o painel cabe ao lado das suas mensagens, até a largura definida em **Desktop size** (tamanho no computador). Quando a janela é estreita demais para os dois, por exemplo com a barra lateral de chats aberta, as suas mensagens e a caixa de mensagem ficam um pouco mais estreitas. No celular ou no tablet, ativar o painel acrescenta um botão Tracker Panel que você pode arrastar. Toque nele para abrir o painel e toque de novo para fechá-lo. Enquanto o painel ou outra tela cobre o chat, os botões móveis do chat ficam ocultos e voltam aos mesmos lugares.

### Personalizar os campos dos trackers

Clique no ícone de controles deslizantes (**Open tracker settings**) no cabeçalho do painel. Os botões dele mudam a estrutura do tracker:

- **+** entra no modo de adição. A seção World ganha **Add world field** (adicionar campo de mundo), e cada cartão de personagem presente ganha **Add custom field** (adicionar campo personalizado). Os nomes dos campos continuam visíveis no modo normal.
- O ícone de lixeira entra no modo de exclusão, em que você remove campos personalizados de mundo ou de personagem. Remover um campo também remove os bloqueios dele.
- O ícone de cadeado entra no modo de bloqueio. Os campos personalizados seguem o mesmo comportamento de bloqueio dos campos nativos.
- O ícone de olho riscado entra no modo de ocultação. Escolha **Mood**, **Look**, **Outfit** ou **Thoughts** em um cartão de personagem. Um campo oculto desaparece do Tracker Panel e do HUD, é limpo e continua bloqueado, para que os agentes não o preencham de novo. Entre de novo no modo de ocultação para mostrá-lo como um campo vazio. Para impedir que o tracker escreva um campo para todos os personagens em todos os chats, desative-o em **Character fields** (campos de personagem) nas configurações do [Character Tracker](../agents/built-in-agents.md#character-tracker).

Os agentes atualizam os valores dos seus campos personalizados. Um agente também pode excluir um campo de mundo ou um campo do **Custom Tracker** ao citar o nome dele em `removed` na resposta. Para manter um campo, [bloqueie-o](#lock-mode).

<a id="bring-card-changes-into-a-chat"></a>

### Levar as mudanças de um card para um chat

Um chat guarda as próprias barras e os próprios campos personalizados. Quando você adiciona um a um card, ou muda o máximo ou a cor de uma barra, um chat já iniciado fica como estava. **Sync from card** (sincronizar com o card) atualiza o chat e não envia nada a nenhum modelo.

1. Clique no ícone de controles deslizantes (**Open tracker settings**) no cabeçalho do Tracker Panel.
2. Clique no botão do card (**Sync from card**). Uma mensagem informa o que foi adicionado ou atualizado.

O [State Editor](#the-state-editor) tem o mesmo botão. Ele só aparece quando o chat tem o agente **Persona Stats** ou **Character Tracker** ativado.

- **Barras da persona**: adiciona as barras que o chat não tem e pega do card o máximo e a cor das outras. Um valor acima do novo máximo desce até ele, e um valor abaixo do novo mínimo sobe até ele. Um valor ou máximo bloqueado fica como está.
- **Campos personalizados da persona**: adiciona os que faltam, do card e das configurações do agente **Persona Stats**.
- **Personagens na cena**: adiciona os campos personalizados que o card deles tem e eles não.

Os valores atuais ficam, assim como as barras e os campos que só o chat tem.

### Criar um retrato novo

O cartão grande de um personagem pode criar um retrato novo assim que o Character Tracker tiver uma conexão de imagem. Em um cartão compacto, clique em **Feature character card** (destacar o cartão do personagem) para abrir o grande. A janela Trackers sempre mostra cartões grandes. Passe o mouse sobre o retrato e clique no botão de olho para criar um a partir do **Look** (aparência), ou no botão de camisa para usar o **Look** e o **Outfit** (roupa). O botão de camisa só aparece quando o personagem tem uma roupa. Nos cards de personagem, isso salva um retrato só para a cena atual e não substitui o avatar do próprio card, e você pode clicar em **Revert to card portrait** (voltar ao retrato do card), no canto superior direito, para voltar ao retrato do card. O retrato antigo continua até o novo ficar pronto; se a criação falhar, você fica com o antigo. Os personagens exibidos no momento com um sprite de expressão escondem esses botões até que **Use expression sprites for tracker portraits** seja desativado ou até que não exista um sprite correspondente.

Ative **Rewrite portrait prompts with AI** (reescrever os prompts de retrato com IA) nas configurações do agente Character Tracker para que o modelo do Illustrator junte **Look**, **Mood** e a parte de cima do **Outfit** em um único prompt de retrato, com um campo de prompt editável caso você queira ajustar as instruções dele.

### Escolher uma imagem você mesmo

Use isto quando você já tem uma imagem do personagem, por exemplo na entrada de lorebook dele.

1. Clique na imagem redonda do personagem em um cartão compacto, ou no botão de upload no canto inferior direito do retrato em um cartão grande.
2. Escolha de onde vem a imagem:
   - **Lorebook** mostra as imagens das entradas dos lorebooks que este chat usa. As entradas com o nome do personagem aparecem primeiro.
   - **Gallery** (galeria) mostra as imagens do próprio chat e as galerias e os sprites dos personagens e da persona dele.
   - **Upload from this device** (enviar deste dispositivo) abre os seus arquivos.
3. Clique em uma imagem. Ela substitui a imagem do personagem no tracker.

O Marinara salva uma cópia, então você pode excluir o original depois. Nos cards de personagem, a imagem vale só para a cena atual, e **Revert to card portrait** restaura o retrato do próprio card.

Enquanto um personagem é exibido com um sprite de expressão, o cartão grande não tem botão de upload e não mostra a imagem que você escolheu. Desative **Use expression sprites for tracker portraits** para vê-la ali.

### Configurações do Tracker Panel

Abra **Settings → Appearance → Tracker Panel**.

| Configuração | O que faz |
| --- | --- |
| **Tracker Panel** | Liga ou desliga o painel, como o botão do dado. Vem ativado por padrão. Quando ativado, o rótulo diz "Shown in the Roleplay HUD". |
| **Dock Tracker Panel to edge** | Encosta o painel na borda da tela e mantém os controles do chat próximos fora do caminho dele. |
| **Use expression sprites for tracker portraits** | Usa o sprite de expressão atual do personagem em vez do avatar simples, quando existe um. Veja [Sprites de personagem](../characters/sprites.md). |
| **Panel background** | Uma cor ou um gradiente para o painel. |
| **Desktop size** | A largura do painel: **Compact**, **Standard** ou **Expanded**. |
| **Thought display mode** | **Docked** abre os pensamentos dentro do cartão do personagem. **Floating** os abre como um balão ao lado do retrato. |
| **Always show Docked thoughts** | Com **Docked**, mantém visível o pensamento de cada personagem em destaque, em vez de deixá-lo atrás de um botão. |
| **Stat display mode** | Mostra os atributos como barras ou como medidores circulares. |
| **Temperature unit** | **°C** (padrão) ou **°F**. Isso muda só a exibição, não o valor salvo. |

<a id="the-state-editor"></a>

## O State Editor

O **State Editor** mostra todos os valores dos trackers do turno atual em uma só janela, para você achar um valor e corrigi-lo sem abrir cada tracker. Ele também funciona no celular.

Abra o editor por qualquer um destes caminhos:

- O ícone de controles deslizantes (**Open tracker settings**) no cabeçalho do Tracker Panel e depois o botão **{ }** (**Open in State Editor**).
- O botão **{ }** na barra de título da janela **Trackers**, ou de um tracker que você destacou.
- No celular, o botão **{ }** nos painéis **World State** e **Player & Tracker**.
- O link **Open in State Editor** em **Tracker Data**, no **Agent Suite**.

Ele abre na seção do tracker de onde você veio. World State abre em **Scene**, por exemplo.

- **Linha do turno**: a linha abaixo da caixa de busca. Ela indica a mensagem e o swipe que você está editando, por exemplo "Editing message #12 · swipe 2 of 3". **Latest** (mais recente) marca o turno mais novo. Cada swipe tem o próprio estado, então dê swipe primeiro para editar outro.
- **Seções**: **Scene**, **Present Characters**, **Persona Stats**, **Inventory Tracker**, **Custom Tracker Fields** e **Active Quests**. No celular, elas são chips acima do editor. Um ponto marca a seção alterada. **Persona Stats** também mostra os campos que estão desligados nas configurações do agente.
- **Sync from card**: traz para este turno as novas barras e os novos campos personalizados dos cards. Veja [Levar as mudanças de um card para um chat](#bring-card-changes-into-a-chat).
- **Busca**: digite uma chave ou um valor, como `mood`. Clique em um resultado para ir até ele.
- **Fields** (campos): cada seção abre como **Fields**, com caixas para texto, números e valores de liga/desliga.
- **No value** (sem valor): um campo vazio mostra uma escolha entre **Text**, **Number** ou **On/off**.
- **Add item** (adicionar item): adiciona uma entrada, copiando a de cima.
- **Add** (adicionar): adiciona um campo com nome a uma seção, a um cartão vazio ou aos campos personalizados de um personagem.
- **×**: remove uma entrada ou limpa um valor.
- **JSON**: edite os dados brutos. **Format** (formatar) organiza o JSON. Uma seção com JSON quebrado não pode ser salva até você corrigi-lo.
- **Revert** (reverter): desfaz as suas alterações em uma seção.

Você não pode adicionar novos cartões de personagem ou de missão aqui, porque é a história que os cria. Você pode editar as listas dentro deles, como os atributos de um personagem.

Para salvar:

1. Clique em **Review changes** (revisar alterações) para ver cada mudança, linha por linha.
2. Clique em **Save changes** (salvar alterações). Isso grava todas as seções de uma vez no turno que você estava editando.

Até você salvar, as suas mudanças ficam na janela. Se você fechar a janela, Marinara pede confirmação antes de descartá-las.

Se não funcionou: se a história avançou enquanto você editava, o editor não sobrescreve os novos valores. Depois de uma resposta ou um swipe novo, ou de uma atualização de tracker em uma seção que você alterou, o salvamento é recusado, e aparece um botão **Reload** (recarregar). **Reload** mostra o estado mais recente e descarta os seus rascunhos.

## Guias relacionados

- [Referência dos agentes para download](../agents/built-in-agents.md)
- [Agentes: ajudantes de IA para os seus chats](../agents/agents-overview.md)
- [Cores do personagem e Status de Roleplay](../characters/colors-and-stats.md): a seção **Game stats** (atributos de jogo) define as barras e os atributos com que uma persona ou um personagem começa.
- [Roleplay Mode: primeiros passos](getting-started.md)
- [Game Mode: widgets do HUD](../game/hud-widgets.md)
