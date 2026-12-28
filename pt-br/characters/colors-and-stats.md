# Cores do personagem e Status de Roleplay

As seções **Colors** (cores) e **Game stats** (status de jogo) aparecem tanto no Character Editor (editor de personagem) quanto no Persona Editor (editor de persona). As cores mudam a aparência de um personagem ou de uma persona no chat. Os status criam valores que você pode acompanhar, como vida ou fome.

<a id="the-colors-tab"></a>

## Definir as cores de um personagem

A seção **Colors** define três cores: a cor do nome, a cor do diálogo e a cor da caixa de mensagem. Deixe um campo vazio para usar a cor do tema do aplicativo naquela parte.

1. Abra um personagem ou uma persona no editor correspondente.
2. Abra a seção **Colors**.
3. Um cartão **Preview** (pré-visualização) ao vivo mostra um nome de exemplo e um balão de mensagem de exemplo, com os campos de cor abaixo dele. A prévia muda conforme você altera cada cor, antes de salvar.

### Extract Colors from Avatar

**Extract Colors from Avatar** (extrair as cores do avatar) escolhe as três cores a partir da imagem do avatar. Enquanto não existe avatar, o botão fica desativado e mostra **Upload an avatar first**. Depois, você ainda pode mudar qualquer cor manualmente.

<a id="the-three-colors"></a>

### As três cores

Defina cada uma pelo campo de cor ou digite um valor:

| Campo | O que ele colore | Exemplo de valor |
| --- | --- | --- |
| **Name Display Color** | O nome. Também aceita um gradiente, veja abaixo. | `#f59e0b` |
| **Dialogue Highlight Color** | O texto dentro das aspas de diálogo. | `#ffd700` |
| **Message Box Color** | O fundo do balão de mensagem do Roleplay. | `#123456` |

**Name Display Color** também aceita um gradiente CSS, uma transição suave entre cores:

```text
linear-gradient(90deg, #f59e0b, #ef4444)
```

**Other names** (outros nomes), como apelidos, nomes completos ou títulos, por exemplo `Clark Kent, Kal-El, Mr. Kent`, fica na seção **Basics** (informações básicas), abaixo de **Name** (nome). Nas mensagens dos chats de Roleplay, esses nomes recebem a mesma cor do nome principal. Ative o recurso por chat com **Color Character Names in Text** (colorir os nomes dos personagens no texto) em **Chat Settings → Characters** (configurações do chat → personagens) e **Color Persona Name in Text** (colorir o nome da persona no texto) em **Chat Settings → Persona** (configurações do chat → persona).

Para mudar a transparência, use **Settings → Appearance → Roleplay Presentation → Roleplay Messages Background Opacity** (Configurações → Aparência → Apresentação do Roleplay → Opacidade do plano de fundo das mensagens Roleplay).

O controle deslizante multiplica a transparência salva na cor da caixa de mensagem do seu personagem e da sua persona: uma cor com alfa próprio, como `rgba(255, 255, 255, 0.25)` ou `#FFFFFF40`, aparece com esse alfa multiplicado pelo valor do controle deslizante. Os valores de cor que você salvou continuam como estão. As cores do nome e do diálogo não são afetadas.

Com **Use widget colors in chat** (usar as cores do widget no chat) ativado, a cor de fundo escolhida para o widget do chat define o preenchimento do balão, e o controle deslizante determina a transparência desse preenchimento diretamente.

As configurações de plano de fundo dos temas personalizados e o Card CSS ainda podem substituir o estilo dos balões do aplicativo.

<a id="where-your-colors-show"></a>

### Onde as cores aparecem

- A cor do nome pinta o nome exibido nas mensagens do chat. No caso de um personagem, ela também pinta o nome nas abas da barra lateral. No caso de uma persona, ela também pinta o nome nos seletores de persona.
- A cor do diálogo pinta o texto dentro das aspas de diálogo, com aspas retas e com os outros estilos de aspas. Você também pode deixar esse texto em negrito em **Settings**. Os chats de Conversation não usam essa cor.
- A cor da caixa de mensagem define o fundo dos balões de mensagem daquele personagem ou daquela persona nos chats de Roleplay. Os chats de Conversation e de Game não usam essa cor.

<a id="the-stats-tab"></a>

## Configurar os status

A seção **Game stats** define números como HP (pontos de vida), STR (força) ou uma barra de fome. Quando você ativa os status, Marinara acrescenta os valores ao prompt para que a IA conheça a situação atual. Os valores que você define são o ponto de partida padrão dos chats novos. Depois, os agentes podem mudar alguns deles durante o jogo (veja [Como os agentes atualizam os status](#how-agents-update-your-stats)).

As seções **Game stats** do personagem e da persona são organizadas de formas diferentes.

### Status do personagem

O personagem tem um botão liga/desliga, **Enable Roleplay Stats** (Ativar Status de Roleplay). Desligado, nada do que vem abaixo aparece nem é enviado. Ligado, surgem duas seções:

- **Pools** são barras com nome, valor atual, máximo e cor. Personagens novos começam com HP e MP, cada um com 100 de 100.
- **Attributes** são números com nome. Personagens novos começam com STR, DEX, CON, INT, WIS e CHA, cada um em 10.

Clique em **Add** (adicionar) para criar um pool ou um atributo, e no X de uma linha para removê-lo.

<a id="persona-stats"></a>

### Status da persona

A seção **Game stats** de uma persona tem dois blocos separados, cada um com seu próprio botão liga/desliga.

- **Persona Status Bars** (barras de status da persona), ativadas com **Enable Persona Stats**, acompanham necessidades físicas e mentais. As barras iniciais são Satiety, Energy, Hygiene e Mood, cada uma com 100 de 100. Em **Status Bars**, cada barra tem cor, ícone, nome e máximo. Clique em **Add** para criar uma e no X para remover uma.
- **Enable Roleplay Stats** (Ativar Status de Roleplay) funciona como em um card de personagem. Ele dá à sua persona **Pools** (começando com HP e MP em 100 de 100) e **Attributes** (começando com STR, DEX, CON, INT, WIS e CHA em 10).

<a id="say-what-a-status-bar-means"></a>

#### Dizer o que uma barra de status significa

Embaixo de cada barra de status, clique em **More options** (mais opções) para definir como ela funciona. Todas as opções são opcionais. Uma barra que você não altera vai de 0 até o máximo dela, e o valor ruim é o baixo.

| Opção | O que faz |
| --- | --- |
| **Minimum** (mínimo) | O menor valor da barra. Pode ser menor que 0. Deixe vazio para usar 0. |
| **Bad end** (lado ruim) | **Low is bad** (baixo é ruim) serve para uma barra como energia. **High is bad** (alto é ruim) serve para uma barra como cansaço. **Neither** (nenhum) serve para uma barra em que o meio é bom, como a temperatura do corpo. Essa opção decide quando um medidor circular mostra a cor de aviso, e o agente **Persona Stats** lê essa informação. |
| **Tracking note** (nota de acompanhamento) | Diz ao agente **Persona Stats** o que as pontas da barra significam e com que rapidez ela muda. Cabem até 2.000 caracteres. Só esse agente lê a nota, não o modelo que escreve a história. |
| **Ranges** (faixas) | Nomes para partes da barra, como Descansada, Cansada e Exausta. Uma barra aceita até 20. |

Para adicionar uma faixa:

1. Em **Ranges**, clique em **Add range** (adicionar faixa).
2. Defina **From** (de) e **To** (até). Os dois valores fazem parte da faixa.
3. Digite um **Label** (rótulo). Ele aparece ao lado da barra enquanto o valor está nessa faixa.
4. Opcional: em **Effect in the story (macros work)** (efeito na história), escreva o que esse estado faz com a sua persona, por exemplo `Sluggish; yawns and tires more easily.`
5. Opcional: clique em **Add a color** (adicionar uma cor). A barra fica dessa cor enquanto o valor está na faixa.
6. Salve a persona.

O rótulo e o efeito da faixa atual vão para o prompt da história, ao lado do valor da barra. Faixas sem efeito, e faixas em que o valor não está, não acrescentam nada ao prompt. As [macros](../prompts/macros.md) do efeito são preenchidas de novo a cada resposta, então `{{random::stumbles::yawns}}` pode escolher outra palavra a cada vez.

- Quando duas faixas se sobrepõem, vale a primeira da lista.
- Quando um valor cai entre duas faixas, como 49,5 entre 0-49 e 50-79, vale a faixa de baixo.

Essas opções ficam no card da persona. Uma mudança vale na hora em todos os chats que usam a persona.

Se o rótulo da faixa não aparecer, confira se a barra do chat tem o mesmo nome da barra do card.

#### Copiar ou colar barras de status como JSON

JSON é um formato de dados em texto simples. Com ele, você copia um conjunto inteiro de barras de status para outra persona ou cola um conjunto tirado de um guia.

1. Na seção **Game stats** da persona, ative **Enable Persona Stats**.
2. Ao lado de **Status Bars**, clique em **JSON**. As barras aparecem como uma lista, cada uma com `name`, `value`, `max` e `color`. O `value` é o valor com que a barra começa em um chat novo.
   Uma barra com [mais opções](#say-what-a-status-bar-means) também tem `min`, `direction` (`low_bad`, `high_bad` ou `neutral`), `trackingNote` ou `ranges`. Uma faixa tem `min`, `max` e `label`, e pode ter `color` e `effect`.
3. Copie o texto ou substitua-o pela lista que você quiser.
4. Clique em **Save** (salvar) no cabeçalho.

Se o texto não for um JSON válido, se uma barra estiver sem `name`, `value`, `max` ou `color`, ou se algum dos outros valores dela não puder ser usado, um erro acima da caixa diz o que corrigir. As barras continuam como estavam até você corrigir. Para ver as barras como linhas de novo, clique em **Fields** (campos).

<a id="tracker-custom-fields"></a>

### Campos personalizados do tracker

**Tracker Custom Fields** (campos personalizados do tracker) são campos de texto que os trackers mantêm atualizados, como ferimentos ou reputação. Cada um tem um nome e um valor inicial. Personagens e personas têm esses campos, e eles funcionam mesmo com os status desativados.

- Os campos de um personagem são copiados para cada chat novo de Roleplay com ele. O agente **Character Tracker** os atualiza.
- Os campos de uma persona precisam de **Custom fields** (campos personalizados) ativado em **Persona fields** (campos da persona), no agente **Persona Stats**. Um chat que ainda não tem campos da persona começa com os nomes das configurações do agente e com os da persona. Quando os dois têm o mesmo nome, vale o valor inicial da persona.

Para adicionar um campo a uma persona:

1. Na seção **Game stats** da persona, encontre **Tracker Custom Fields** e clique em **Add**.
2. Digite um **Field name** (nome do campo) e um **Initial value** (valor inicial).
3. Opcional: na caixa abaixo deles, escreva como o agente deve acompanhar o campo, por exemplo quando mudá-lo. Só o agente Persona Stats lê essa nota.
4. Clique em **Save** no cabeçalho.

Um chat que já tem campos da persona mantém a própria lista quando você muda o card ou troca de persona. Para adicionar os novos campos a ele, use [Sync from card](../roleplay/hud-and-trackers.md#bring-card-changes-into-a-chat).

<a id="mrpg-picks-on-a-card"></a>

### Escolhas de MRPG em um card

As duas seções **Game stats** têm uma seção **Game Mode** com um bloco **MRPG**, para partidas com classes MRPG (toda partida nova). Cada partida rola de novo os status MRPG de cada personagem, então o card não guarda números, só três escolhas. Um assistente guiado pede cada uma delas em uma etapa:

1. **Árvore**: a árvore em que o personagem começa. **Auto** deduz a árvore a partir da descrição e da personalidade do card e mostra em qual árvore isso resulta.
2. **Forte em**: até dois status que crescem mais rápido neste personagem. O assistente mostra o que cada status faz.
3. **Fraco em**: um status que cresce mais devagar, ou nenhum.
4. **Revisão**: a classe em que o personagem começa uma partida nova, no nível 1, com a fileira, todos os status, MP e Stamina.

Cada escolha é preservada à medida que você a faz, e **Voltar**, **Avançar** e os nomes das etapas permitem mudar de etapa. Clique em **Concluir** na última etapa. Em seguida, o bloco mostra a revisão: a classe inicial e os status dela, com os fortes e o fraco marcados. Clique em **Editar** para passar pelo assistente de novo. Salve o card normalmente para manter as mudanças.

As escolhas **Forte em** e **Fraco em** tornam o crescimento de alguns status mais ou menos provável em cada partida. A árvore irmã do personagem depende do temperamento dele na partida, e não do card. Veja [Game Mode: classes MRPG](../game/mrpg-classes.md#choose-a-characters-trees).

Os **Status de Roleplay** abaixo do bloco são os pools e os atributos descritos acima. Os chats de Roleplay e as partidas Legacy usam esses valores. Uma partida MRPG usa o bloco MRPG e nunca cria uma ficha a partir deles.

### Ícone de Game Mode

As duas seções **Game stats** têm um bloco **Game Mode Icon** (ícone de Game Mode). Ele define a imagem no token redondo deste personagem ou desta persona no tabuleiro durante um combate em Game Mode. Um pequeno token ao lado das opções mostra como ele vai ficar no tabuleiro.

- **Avatar** é o padrão. Usa o avatar ou, quando não há avatar, as iniciais.
- **Custom image** (imagem personalizada) usa uma imagem da própria galeria do card. Escolha uma das imagens exibidas ali ou envie uma nova, que é adicionada à galeria. Salve o card uma vez antes de usar esta opção.
- **Initials** (iniciais) sempre mostra as iniciais, mesmo com um avatar.

A mesma imagem aparece para este personagem nos outros estilos de combate. Se você excluir a imagem escolhida da galeria, o bloco avisa. Escolha outra ou volte para **Avatar**.

<a id="ruleset-sheets"></a>

### Fichas de conjuntos de regras

Quando um conjunto de regras de Game Mode está instalado, como 5e (SRD 5.1), as duas seções **Game stats** ganham um bloco **Ruleset sheets** (fichas de conjuntos de regras) abaixo das seções acima. Ele tem uma entrada recolhível para cada conjunto instalado. O bloco também aparece quando um card ainda guarda uma ficha de um conjunto que você não tem mais.

Uma ficha é a configuração inicial desse personagem para aquele conjunto. Uma nova partida com o conjunto leva uma cópia. As mudanças feitas dentro de uma partida ficam nessa partida e nunca voltam para o card.

1. Abra a entrada e clique em **Add a sheet** (adicionar uma ficha). Você recebe uma ficha em branco, com todos os valores no padrão do conjunto.
2. Preencha a ficha. O layout vem do próprio conjunto: valores de atributo com os modificadores, campos agrupados por seção, listas como ataques e magias, e as perícias e salvaguardas, cada uma com um nível de treinamento e um bônus extra. Valores calculados, como o bônus de proficiência ou a Percepção passiva, se atualizam enquanto você digita e não podem ser editados.
3. Salve o personagem ou a persona normalmente.

Você também pode pedir à Professor Mari que preencha ou altere uma ficha, por exemplo "dê a Rook um Brawn de 2 e acrescente um pé de cabra ao equipamento de Rook". Ela escreve apenas na ficha daquele conjunto, mantém todos os valores dentro dos limites dele e mostra a alteração em um card de mudança.

Alguns conjuntos trazem magias, ataques e características prontas. As listas que eles preenchem têm um botão **Add from catalog** (adicionar do catálogo), que abre um seletor com busca. As linhas que ele adiciona são cópias que você edita como qualquer outra.

- Algumas células são preenchidas pelo conjunto de regras, como um número de usos baseado em um valor de atributo ou um recurso de classe que cresce com o nível. Você vê essas células, mas não pode digitar nelas. Elas mostram a observação "Set by the ruleset" e são recalculadas toda vez que você edita a ficha.
- Quando o texto do próprio conjunto para uma dessas linhas mudou desde que você a escolheu, uma linha abaixo da lista diz quantas linhas têm texto mais novo, com um botão **Review** (revisar). A revisão mostra cada linha com o seu texto ao lado do texto do conjunto, e uma marcação por linha. **Update selected** (atualizar as selecionadas) grava só as linhas marcadas. Só o texto é comparado. Números, botões liga/desliga e tudo o que você digitou em outra coluna ficam como estão.

Uma ficha de um conjunto que você não tem instalado é mantida. Ela aparece como uma linha com um botão **Remove** (remover), nunca é enviada à IA, volta a ser editável quando você instala esse conjunto e vai junto com o card quando você o exporta. Uma ficha de um conjunto instalado que esta versão não consegue ler, por exemplo uma salva por uma versão mais nova, também é mantida como está. A entrada dela só oferece **Remove this sheet** (remover esta ficha), para que uma ficha nova nunca a sobrescreva por acidente. Cada ficha tem um limite de 64 KB.

As fichas de conjuntos de regras são independentes de **Enable Roleplay Stats**. Uma partida com as regras próprias do Marinara as ignora. Uma partida com um conjunto de regras usa a ficha no lugar dos Attributes acima para os testes.

<a id="how-agents-update-your-stats"></a>

## Como os agentes atualizam os status

A seção **Game stats** define o estado inicial do chat. Os agentes atualizam só os valores controlados pelos trackers.

| Valor | Quem muda |
| --- | --- |
| **Pools** do personagem, como HP | O agente **Character Tracker**, conforme o combate, a cura e os acontecimentos da história. Ele não acompanha a persona do jogador. |
| **Persona Status Bars** | O agente **Persona Stats**, depois de cada mensagem. |
| **Pools** da persona, como HP | O agente **Persona Stats**, quando **RPG pools** (recursos de RPG) está ativado em **Persona fields** (campos da persona). Cada chat começa com os valores desta aba. |
| **Tracker Custom Fields** | Nos personagens, o agente **Character Tracker**. Na sua persona, o agente **Persona Stats**, quando **Custom fields** está ativado em **Persona fields**. |
| **Roleplay Stats** (Status de Roleplay), como STR e DEX | Nenhum agente. Eles são enviados com o card para o combate e o Game Mode, e para as rolagens opcionais no Roleplay ou no Game Mode. |

Se você não ativar o agente correspondente, os valores controlados pelos trackers ficam nos padrões que você definiu. A seção **Game stats** sozinha não atualiza nada durante o jogo. Para ativar esses agentes, veja [Referência dos agentes para download](../agents/built-in-agents.md).

## Como os status aparecem no HUD

Os status ativados aparecem no HUD durante um chat. O HUD é o painel pequeno que mostra os seus valores ao vivo. As barras aparecem como gradientes com cores. Uma barra de status também mostra o rótulo da [faixa](#say-what-a-status-bar-means) atual, e as duas pontas quando o mínimo dela não é 0. Veja [HUD e trackers](../roleplay/hud-and-trackers.md) para saber como mover ou esconder esse painel.

## Guias relacionados

- [Criando e editando personagens](creating-and-editing-characters.md)
- [Personas](personas.md)
- [HUD e trackers](../roleplay/hud-and-trackers.md)
- [Referência dos agentes para download](../agents/built-in-agents.md)
