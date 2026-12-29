# Game Mode: jogar com um conjunto de regras

Um conjunto de regras informa ao Marinara como funciona um sistema de mesa: quais dados um teste rola, o que há na ficha, quais recursos são gastos, o que um descanso recupera e, em alguns conjuntos de regras, como uma luta inteira é resolvida. Este guia explica como obter ou criar um conjunto de regras e usar seus testes e fichas, no Game Mode e no Roleplay. Uma partida sem conjunto de regras usa as regras do próprio Marinara, descritas nos outros guias de Game Mode.

Para jogar um chat de Roleplay com um conjunto de regras, veja [Roleplay: jogar com um conjunto de regras](../roleplay/rulesets.md).

<a id="get-a-ruleset"></a>

## Obter um conjunto de regras

Para instalar um conjunto de regras oficial, como 5e (SRD 5.1):

1. Abra o painel **Agents** (agentes) pelo ícone de estrelinhas.
2. Selecione **Agent Organizer** (organizador de agentes).
3. Encontre o conjunto de regras. Os conjuntos de regras aparecem marcados como **Rules** (regras).
4. Selecione **Install** (instalar).

Depois, comece uma partida nova e escolha o conjunto (veja abaixo). Os conjuntos de regras vêm de três lugares:

- Os conjuntos **Official** (oficiais) são instalados como descrito acima.
- Os conjuntos **Community** (da comunidade) são importados de um arquivo ou do repositório GitHub de um autor. Eles são organizados por origem, como `local/ember-roads` ou `alice/v20`.
- Os conjuntos **criados por você** são feitos com o [construtor de conjuntos de regras](#make-your-own-ruleset).

Qualquer um destes também funciona em um chat de Roleplay. Veja [Roleplay: jogar com um conjunto de regras](../roleplay/rulesets.md).

A importação usa o mesmo botão liga/desliga **Allow custom Agent imports** (permitir importações de agentes personalizados) dos agentes importados (**Settings → Advanced → Danger Zone**, Configurações → Avançado → Zona de perigo). Enquanto ele está desligado, os conjuntos importados ficam de fora das partidas novas, e as partidas que já usam um continuam funcionando. Uma partida com um conjunto importado fica na versão em que foi criada. Quando uma versão mais nova é importada, o **Journal** (Diário) mostra **Update this game** (Atualizar este jogo), que passa a partida para essa versão. Uma partida não pode voltar a uma versão mais antiga.

### Importar um arquivo de conjunto de regras

Antes de começar: ative **Allow custom Agent imports**.

1. Abra o painel **Agents** e escolha **Import agents** (importar agentes, o ícone de download no topo do painel).
2. Escolha **Game Mode ruleset** (conjunto de regras do Game Mode) e selecione o arquivo `.json` ou `.ruleset.json` do conjunto de regras.
3. Leia a revisão e escolha **Import** (importar).

O conjunto de regras aparece na seção **Rules** do painel e na opção **Rules** do assistente de configuração. Para saber mais, como importar uma versão alterada, veja [Testar seu conjunto de regras](../extending/writing-rulesets.md#try-your-ruleset). Para escrever um arquivo de conjunto de regras à mão, veja [Escrever conjuntos de regras de Game Mode](../extending/writing-rulesets.md).

O texto do próprio conjunto de regras, como os nomes das perícias, as magias e o texto do Game Master (GM), segue o idioma definido em **Settings** (Configurações). Um conjunto de regras oficial baixa apenas a tradução desse idioma, busca uma nova quando você muda de idioma e usa o inglês para um idioma que ele não tem. Um conjunto de regras importado de um arquivo mantém apenas a tradução do idioma que você usava ao importá-lo. Para mudar, importe o arquivo de novo.

## Escolher um conjunto de regras para uma partida

**Rules** aparece na etapa **World** (mundo) do assistente só quando há pelo menos um conjunto de regras instalado, e só para uma partida nova. Essa opção é separada de **Combat Preference** (preferência de combate): **Rules** define como funcionam os testes e as fichas de personagem, e **Combat Preference** define como as batalhas são mostradas.

1. No assistente de configuração, abra a etapa **World**.
2. Em **Rules**, mantenha **Marinara's own rules** (regras próprias do Marinara: os testes d20 integrados e a ficha de seis atributos) ou escolha um conjunto de regras como **5e (SRD 5.1)**.
3. Leia o resumo. Ele lista o que o conjunto cobre e traz uma linha sobre as batalhas (veja [O que acontece nas batalhas](#what-happens-in-battles)).
4. Opcional: ative as **layers** (camadas), descritas abaixo.
5. Na etapa **Party**, confira quem **Has a sheet** (tem ficha) e quem **Starts on a blank sheet** (começa com ficha em branco). Uma ficha é formada pelos números do personagem neste conjunto de regras, como os valores de atributo e os pontos de vida. Uma ficha em branco usa os valores padrão do conjunto. Você pode preenchê-la depois.

O conjunto de regras é definido quando a partida é criada. Não é possível trocá-lo nem acrescentar um depois.

**Layers** são variantes nomeadas de um conjunto de regras, como Low magic ou Hard winter. Elas aparecem como botões liga/desliga abaixo do conjunto, com uma descrição curta de cada uma. Uma camada pode:

- deixar as dificuldades mais duras,
- restringir uma escolha na ficha,
- esconder algumas entradas prontas do seletor do editor de fichas,
- mudar o que as lojas vendem e quais tesouros caem,
- dar instruções extras ao GM, inclusive para o mundo que ele cria.

Algumas camadas são incompatíveis entre si, e o assistente desativa as que você não pode combinar. As camadas ficam fixas quando a partida começa. Uma ficha que já usa algo que uma camada retira continua com isso.

Uma ficha é adicionada em **Stats** no editor de personagem ou de persona (veja [Fichas de conjuntos de regras](../characters/colors-and-stats.md#ruleset-sheets)). A partida copia cada ficha quando gera o mundo, e nada do que você muda na partida volta para o personagem ou a persona. Um integrante sem ficha recebe uma em branco, com todos os valores no padrão do conjunto. A geração do mundo nunca inventa valores.

Um arquivo de configuração compartilhado registra o conjunto de regras dele. Se você importar um arquivo de configuração e não tiver esse conjunto, ou tiver uma versão mais antiga, o assistente mostra qual conjunto o arquivo usou, e a partida usa as regras próprias do Marinara, a menos que você o instale e o escolha.

<a id="what-happens-in-battles"></a>

## O que acontece nas batalhas

O que um conjunto de regras faz em uma luta depende de como ele foi escrito. A linha do assistente abaixo do conjunto diz qual destas opções se aplica.

| O conjunto de regras | Batalhas |
| --- | --- |
| Resolve as próprias lutas, como 5e (SRD 5.1) | Travadas segundo as regras do próprio conjunto, na tela de batalha dele. Veja [Lutas com um conjunto de regras](fighting-on-a-ruleset.md). |
| Usa a ficha de personagem nas batalhas do Marinara | O combate do próprio Marinara, usando a saúde, os espaços de magia e as habilidades da ficha (veja abaixo). |
| Não tem regras de batalha | O combate do próprio Marinara, exatamente como sem conjunto de regras. Veja [Combate](combat.md). |

Com **Combat Preference** (preferência de combate) em **Narrated** (narrado), nada disso se aplica: o GM narra as batalhas na história. Veja [Batalhas Narrated](combat.md#narrated-battles).

Quando um conjunto usa a ficha de personagem no combate do Marinara, o combate usa a ficha assim:

- Cada integrante da equipe começa a luta com a reserva de recursos e os espaços de magia que o conjunto preparou para batalhas, com os valores atuais da ficha.
- As habilidades escolhidas nos catálogos do conjunto viram habilidades de combate quando o combate do Marinara consegue usá-las. Uma entrada que só descreve algo fora de combate, uma reação ou uma cujo custo não pode ser pago na batalha do Marinara fica de fora.
- Os pontos de vida são levados como porcentagem do máximo, e não como o número da ficha. Um personagem com metade da vida começa com metade da barra de vida da tela de batalha, então um personagem com 9 de vida na ficha nunca entra em uma luta em que um golpe causa 12 de dano.
- Quando a luta termina, a vida perdida ou recuperada volta do mesmo jeito, e os espaços e recursos gastos são gravados como estão.

O resto não muda. A matemática dos dados continua sendo a do Marinara (veja [Como funciona a matemática do combate](combat.md#how-combat-math-works)), e as rolagens de ataque, as salvaguardas e a concentração do sistema de mesa não são aplicadas. Se você sair de uma luta excluindo a mensagem em que ela começou, nada é gravado de volta na ficha.

<a id="checks-on-a-ruleset"></a>

## Testes com um conjunto de regras

O GM pede testes como em qualquer partida (veja [Testes de perícia](dice-and-skill-checks.md#skill-checks)), mas o conjunto de regras decide como eles são rolados.

- O GM só nomeia a perícia ou a salvaguarda e define uma dificuldade. Ele recebe a escala de dificuldade do conjunto, e não a integrada. Uma dificuldade pode ir até onde essa escala for, mesmo além do intervalo de 1 a 40 das regras do Marinara. Um caminho continua limitado a 1 a 40: a alternativa que rola um teste ainda pendente em um turno salvo.
- Marinara rola os dados do conjunto e soma o modificador da **ficha do conjunto** do personagem: o modificador de atributo quando a perícia ou a salvaguarda nomeia um atributo, o bônus do nível de treinamento (um múltiplo de um bônus de proficiência, um número fixo ou os dois) e qualquer bônus extra da ficha. Os bônus de perícia e os atributos integrados não são usados.
- Os resultados seguem o conjunto. Em 5e (SRD 5.1), um 20 natural ou um 1 natural não tem efeito especial em testes e salvaguardas, então um 20 natural que não alcança a dificuldade falha.
- Se o pacote do conjunto estiver ausente ou for mais antigo que aquele com que a partida foi criada, os testes são salvos sem números e continuam pendentes. Eles nunca são rolados com as regras de outro sistema.

Marinara não confia nos números que o GM escreve. Uma marcação com cara de concluída é rolada de novo e substituída quando o modificador não é o da ficha, quando a marcação rolou uma quantidade ou um tamanho de dados diferente do que o conjunto usa, quando o dado que a marcação contou não é o que o modo de rolagem mantém, ou quando a marcação alega um resultado natural que o conjunto não tem.

### O que o GM pode acrescentar a um teste

| O GM escreve | Efeito |
| --- | --- |
| `who="Name"` | O teste usa a ficha desse integrante da equipe. Sem isso, o teste é do jogador. Um integrante sem ficha rola com uma em branco. Um nome que não corresponde a ninguém, ou que dois integrantes compartilham, rola sem modificador. Se um integrante tiver o mesmo nome do seu próprio personagem, esse nome continua significando você. Marinara nunca usa a ficha de outra pessoa. |
| `with="Ability"` | Rola a perícia ou a salvaguarda com outro atributo. Só vale um atributo que o conjunto declara. Qualquer outro é ignorado. |
| `difficulty="Hard"` | Nomeia um degrau da escala em vez de um número. Marinara rola contra o número desse degrau, e o teste salvo mostra o número. Um nome desconhecido é ignorado. |
| Marcadores de rolagem | Podem nomear os atributos, as perícias e as salvaguardas do conjunto, e `PROF` para o bônus de proficiência quando o conjunto tem um. |

Um dado que você mesmo rolou antes do teste só é usado quando o conjunto rola um único d20. Um conjunto que rola outros dados, como 2d6 ou uma parada, o ignora.

### Efeitos da ficha em uma rolagem

- **Amuletos que mudam uma rolagem.** O GM nomeia o amuleto no teste, e Marinara cobra o custo dele, aplica o efeito e rola. Um amuleto que você não escolheu, ou que não consegue pagar, não faz nada e não custa nada.
- **Gastar um recurso para melhorar uma rolagem.** O GM indica o gasto no teste. Marinara cobra os pontos, soma o bônus que eles compraram e rola. Se a reserva não tiver pontos suficientes, nada é gasto. O registro mostra o que realmente foi pago. O conjunto define quanto um teste pode comprar: um número fixo, um número da sua ficha ou tantos quantos dados o teste tiver.
- **Modificadores automáticos da ficha.** Se o conjunto diz que um número da ficha vale em certas rolagens, como uma mochila pesada em toda rolagem de Brawn, Marinara o soma a todo teste em que ele se aplica, e o cartão de dados diz o que a ficha acrescentou.
- **Perícias sem treinamento.** Um conjunto pode fazer um teste sem treinamento custar dados ou pontos, ficar um degrau mais difícil ou ser impossível. Um teste que você não pode tentar não é rolado, e a narração diz isso. A sua ficha não mostra número para uma perícia assim até você treiná-la.
- **Ferimentos.** Se o conjunto tem uma trilha de ferimentos e diz que a penalidade dela vale nas rolagens, estar ferido deixa todo teste mais difícil. Em um conjunto de paradas, a penalidade tira essa quantidade de dados da parada, nunca abaixo da menor parada que o conjunto permite (alguns permitem zero dados). Em um conjunto que soma os dados, a penalidade é um modificador fixo. O teste diz quanto foi aplicado. Veja [A ficha do conjunto](#the-ruleset-sheet).

O GM também mantém atualizados na ficha os recursos, as condições e os descansos de cada personagem, e Marinara recusa uma alteração que a ficha não permite.

### Conjuntos que rolam uma parada de dados

Alguns sistemas contam dados bem-sucedidos em vez de somar um bônus. O número da ficha é quantos dados você rola, e você conta os que saem altos o bastante.

- **O número da ficha é uma quantidade de dados.** Um atributo 3 e um ofício que vale 2 rolam cinco dados. A ficha mostra "5 dice" em vez de "+5".
- **A dificuldade é uma contagem de sucessos.** Um trabalho difícil pede três sucessos, não um total de 15. A escala do conjunto diz quantos cada degrau exige.
- **Marinara rola e conta.** O conjunto decide quais faces contam, se uma face alta rola outro dado ou conta em dobro, se faces baixas cancelam sucessos e o que conta como tropeço (fumble) ou como sucesso excepcional. O cartão de dados mostra todos os dados, destacando os que alcançaram o alvo, e compara o número de sucessos com o número exigido. Uma parada grande ocupa mais linhas. O cartão não mostra a soma dos dados, porque um teste de parada não os soma.
- **O GM pode ajustar um teste**, se o conjunto permitir: um alvo por dado mais difícil ou mais fácil, dados acrescentados ou retirados pelas circunstâncias, e uma face mais baixa a partir da qual os dados rolam de novo ou contam em dobro. Cada ajuste fica dentro do intervalo do conjunto. Um degrau da escala pode ter o próprio alvo por dado. O cartão de dados avisa quando um teste usou uma face diferente da habitual do conjunto.
- **Os dados podem ser rolados de novo**, se o conjunto tiver uma regra para isso. O GM nomeia a regra no teste, e os dados que caíram baixo são rolados de novo, uma vez ou até saírem mais altos. Você também pode gastar um recurso para rolar de novo. Só uma regra de nova rolagem se aplica a cada rolagem. Se duas regras se aplicarem, Marinara usa a que rola mais dados de novo.
- **Dois atributos podem ser rolados juntos**, se o conjunto disser: dois valores são rolados como uma só parada.
- **Um teste bem-sucedido ainda pode incluir um tropeço.** Alguns conjuntos contam um tropeço quando metade dos dados ou mais mostram faces baixas. Nesse caso, um teste que ainda conseguiu sucessos suficientes mantém o resultado, e o cartão acrescenta que algo deu errado. Sem nenhum sucesso, é uma falha crítica.
- **O GM nunca fornece os números.** Um resultado de parada escrito na narração é substituído pela rolagem do próprio Marinara. Vantagem e um dado rolado antes não se aplicam.
- **Deixar o Game Master ver um dado de cada tamanho não se aplica.** Os dados mostrados ao GM são de vinte lados. Um teste de parada é rolado às cegas e narrado como qualquer rolagem às cegas.

### Outras formas de um conjunto rolar

Marinara continua rolando os dados, e o cartão de dados segue o conjunto:

- **Ficar com os dados mais altos.** Role vários dados e leia o mais alto, os dois mais altos ou os três mais altos.
- **Rolar contra a ficha.** Role um valor igual ou menor que um número da sua ficha, como a porcentagem de uma perícia.
- **Dados com faces próprias.** As faces podem valer outra coisa além do número, como menos, branco e mais, ou trazer símbolos, como sucesso, vantagem e os opostos deles.
- **Resultados em patamares.** Um teste pode cair em um patamar, como um sucesso crítico ou um sucesso com custo, em vez de um simples passou ou falhou. O cartão nomeia o patamar, e o GM o narra.
- **Alguns testes rolados de outro jeito.** Um conjunto pode rolar a maioria dos testes de um jeito e listar alguns que rolam de forma diferente.

<a id="the-ruleset-sheet"></a>

## A ficha do conjunto

Em uma partida com um conjunto de regras, cada ficha de personagem começa com um bloco **Ruleset sheet** (ficha do conjunto). A disposição dele vem do conjunto, então uma ficha de 5e e a de outro sistema têm aparências diferentes. Uma partida sem conjunto de regras não tem esse bloco. Veja também [Character Profiles](party-and-npcs.md#character-profiles).

| Parte | Como funciona |
| --- | --- |
| **Recursos** | Pontos de vida, espaços de magia ou um recurso de classe mostram quanto resta do máximo. Use os botões de menos e de mais, ou digite um número. Um recurso com uma reserva temporária também mostra **Temp** (temporário). |
| **Trilhas** | Como exaustão. Você pode aumentar e diminuir cada trilha dentro do intervalo dela. |
| **Notas** | Caixas de texto curtas, como aquilo em que um personagem está concentrado. |
| **Condições** | As condições que o personagem tem agora. Encontre outra na caixa de pesquisa para adicioná-la e selecione o X de uma delas para removê-la. |
| **Estados** | Uma forma ou uma postura: um valor de uma lista por vez. Um estado pode mudar os números que vêm depois dele, como dados acrescentados às rolagens, e um descanso pode redefini-lo. |
| **Botões de descanso** | Aplicam um dos descansos do conjunto. O conjunto define o que um descanso recupera. Um descanso também pode recuperar cargas de itens, como as de uma varinha, e a linha abaixo dos botões diz o que foi recuperado. Em 5e (SRD 5.1), um descanso longo recupera os pontos de vida e os espaços de magia e devolve metade dos dados de vida, no mínimo um. |
| Resumo da criação | Modificadores de atributo, perícias e salvaguardas treinadas, e valores que o conjunto escolhe, como a classe de armadura. |

**Trilhas de ferimentos** são uma fileira de caixas em vez de um número, para sistemas que marcam ferimentos em vez de contar pontos de vida. Cada caixa indica um nível de ferimento e mostra a penalidade que esse nível aplica às suas rolagens.

1. Se o conjunto tiver mais de um tipo de dano, escolha o tipo primeiro.
2. Clique em **Mark** (marcar) ou em **Limpar uma marca**. Você também pode clicar na próxima caixa vazia para acrescentar uma marca, ou na última caixa marcada para limpar uma. As outras caixas não respondem a cliques.

Uma marca mais grave ocupa a caixa mais alta e empurra as mais leves para baixo. A linha abaixo da trilha mostra qual penalidade se aplica no momento e qualquer dano que não coube na trilha. Alguns conjuntos numeram as caixas em vez de dar nome a elas, e o número de caixas pode ser igual a um dos seus valores de atributo. Alguns conjuntos põem cada marca na caixa específica à qual o dano se destina. Nesses conjuntos, você pode clicar em qualquer caixa livre, **Limpar uma marca** tira a marca mais leve da caixa mais alta, e uma trilha cheia recusa outra marca em vez de piorar uma antiga. Um conjunto pode acrescentar caixas a partir de uma lista da sua ficha, e fazer um descanso ou uma cura limpar só um tipo de dano.

### Como o GM muda a ficha

O GM mantém a ficha atualizada enquanto narra. Quando um personagem gasta um recurso, sofre dano, se cura, ganha ou perde uma condição, muda de estado ou descansa, o GM registra a mudança, e Marinara a confere com a ficha. Uma mudança impossível, como uma magia lançada sem nenhum espaço sobrando, é recusada. Nada muda, e um aviso informa você.

Quando um personagem usa algo escolhido nos catálogos do conjunto, como uma magia ou uma característica de classe, o GM o nomeia e Marinara paga o preço inteiro: o custo que o conjunto define, mais um uso de cada contador que veio junto. Uma magia que custa um espaço é paga com o nível de espaço que o conjunto indica, e o GM pode pedir um nível mais alto. Marinara nunca sobe para um espaço mais alto por conta própria. Se qualquer parte do preço não puder ser paga, tudo é recusado e nada é gasto. Se algo não custa nada, como um truque, o GM apenas narra.

Alguns números da ficha pertencem ao conjunto: um recurso de classe cujo máximo acompanha o seu nível, ou usos que acompanham um valor de atributo, são definidos pelo conjunto e mantidos corretos quando você edita a ficha. Um conjunto também pode calcular um número a partir do valor atual de um recurso ou de uma trilha, dar um número para cada valor de um estado, somar uma coluna de uma lista (como o peso do equipamento na mochila) ou limitar uma perícia a um número assim, de modo que uma perícia pode diminuir enquanto um recurso está baixo. A ficha da partida mostra esses valores atuais, e um teste ou uma luta usa o valor daquele momento. O editor de ficha de um card de personagem não está conectado a uma partida, então mostra os valores como estão no início do jogo.

Os valores ao vivo pertencem à mensagem em que aconteceram. Se você der swipe para outra versão de um turno, ou regenerá-lo, a ficha volta a ser como era antes daquele turno, então nada é gasto duas vezes.

<a id="edit-the-ruleset-sheet"></a>

### Editar a ficha do conjunto

Mude a própria configuração do personagem, por exemplo depois de subir de nível.

1. Abra a ficha do personagem e clique em **Edit ruleset sheet** (editar a ficha do conjunto).
2. Mude os valores, os campos, as listas como as magias e o treinamento de perícias e salvaguardas. Os valores calculados se atualizam enquanto você digita. Quando o conjunto tem um construtor passo a passo, escolha **Guided** (guiado) para fazer cada escolha passo a passo (valores, perícias, equipamento inicial), ou **All fields** (todos os campos) para ver tudo de uma vez.
3. Clique em **Save sheet** (salvar ficha).

É o mesmo editor do card de personagem. Dá para acrescentar linhas a partir dos catálogos do conjunto, as células que o conjunto controla aparecem mas não podem ser editadas, e uma lista cujo texto no conjunto mudou oferece **Review** (revisar). Salvar muda só a cópia desta partida. A ficha guardada no personagem ou na persona nunca é alterada por uma partida.

O botão separado **Edit card** (editar card) edita a ficha geral, com classe, habilidades e pontos fortes, e não mexe na ficha do conjunto. Veja [Editar a ficha à mão](party-and-npcs.md#edit-a-sheet-by-hand).

Se não funcionou e o pacote do conjunto foi removido ou é mais antigo que aquele com que a partida foi criada, o bloco mostra um aviso no lugar. Os testes não podem ser rolados até o pacote ser instalado de novo.

## A ficha da equipe e os relógios de progresso

Alguns conjuntos mantêm uma ficha para a equipe inteira, como uma tripulação ou uma companhia. Ela aparece na tela do jogo perto do mapa, com o nome que o próprio conjunto dá a ela. Clique no nome para abri-la. O GM a mantém atualizada como a ficha de cada personagem e, onde o conjunto permite, você também pode editá-la. Se outra pessoa salvou a ficha da equipe enquanto você editava, você vê a versão dessa pessoa. **Save** (salvar) a substitui pela sua, e **Cancel** (cancelar) mantém a dela.

Um conjunto também pode usar **Progress clocks** (relógios de progresso): círculos divididos em segmentos que o GM preenche conforme algo avança, como um alarme sendo dado. Eles aparecem perto do mapa, cada um com quantos segmentos estão preenchidos, e mostram **Done** (concluído) quando ficam cheios.

<a id="make-your-own-ruleset"></a>

## Criar seu próprio conjunto de regras

O construtor de conjuntos de regras cria um conjunto de regras pequeno a partir de um formulário: como os testes são rolados, o que vai na ficha e quais instruções o narrador ou o GM recebe. Use-o para um sistema que o Marinara não tem. Um conjunto de regras criado por você funciona como um instalado, no Roleplay e no Game Mode: ele aparece na opção **Rules** do assistente de configuração de partidas novas.

O construtor abre pela seção **Chat Settings → Ruleset** (configurações do chat → conjunto de regras) de um chat de Roleplay. As salas multijogador não têm esta seção.

Antes de começar: ative **Allow custom Agent imports** (**Settings → Advanced → Danger Zone**), porque o construtor salva o conjunto de regras do mesmo jeito que uma importação.

1. Abra um chat de Roleplay, depois **Chat Settings → Ruleset**, e clique em **New ruleset…** (novo conjunto de regras).
2. Digite um **Name** (nome).
3. Em **Dice** (dados), escolha como os testes são rolados (veja a tabela abaixo). Escolher um preenche os atributos, as reservas e as trilhas iniciais, que você pode mudar.
4. Mude **Difficulties** (dificuldades), **Stats** (atributos), **Skills** (perícias) e o resto do formulário. A maioria das seções tem uma explicação curta abaixo do título.
5. Clique em **Create ruleset** (criar conjunto de regras).

O Marinara salva o conjunto de regras. Em um chat sem conjunto de regras, ele também ativa o novo. Um chat que já tem um conjunto de regras continua com ele e com as fichas dele; para trocar, escolha o novo conjunto de regras na lista.

Se um conjunto de regras instalado já rola do jeito que você escolheu, a seção **Dice** o nomeia. Cada conjunto de regras acrescenta uma ficha separada a cada personagem, então, para manter uma só ficha por personagem, jogue com esse conjunto de regras ou edite-o em vez de criar outro.

| Dados | Como um teste é rolado |
| --- | --- |
| **d20 + modifier** (d20 + modificador) | Um d20 mais o atributo e a perícia, contra um número de dificuldade. |
| **2d6 bands** (patamares de 2d6) | 2d6 mais o atributo: 10 ou mais é um acerto forte, 7 a 9 um acerto fraco e 6 ou menos uma falha. |
| **Dice pool** (parada de dados) | Um dado por ponto de atributo e de perícia. Cada dado que alcança o número-alvo conta. Você escolhe d6 ou d10 e o alvo. |
| **Highest d6** (d6 mais alto) | Um d6 por ponto, ficando com o mais alto: 6 é um sucesso completo, 4 ou 5 um parcial, e dois 6 um crítico. |
| **Percentile** (percentil) | Um d100. O teste é bem-sucedido com um resultado igual ou menor que o número da perícia. |
| **Hope and Fear** (Esperança e Medo) | Dois d12 mais o atributo. O dado mais alto diz se o resultado vem com Esperança ou com Medo. |
| **No dice** (sem dados) | Nenhum dado é rolado. O atributo e a perícia são somados e comparados com a dificuldade. |

<a id="change-a-ruleset-you-made"></a>

### Mudar um conjunto de regras que você criou

1. Ative o conjunto de regras em um chat de Roleplay.
2. Em **Chat Settings → Ruleset**, clique em **Edit ruleset** (editar o conjunto de regras).
3. Faça suas alterações e clique em **Save new version** (salvar nova versão).

O chat passa para a nova versão e mantém todas as fichas. Renomear um atributo, uma perícia, uma reserva ou uma coluna de lista mantém o que cada personagem tem ali. Outro chat com o mesmo conjunto de regras passa para a nova versão quando você clica em **Add missing sheets** nesse chat. Uma partida de Game Mode mantém a versão dela até você clicar em **Update this game** (Atualizar este jogo) no **Journal** (Diário) da partida.

**Edit ruleset** aparece para um conjunto de regras que você criou ou importou de um arquivo, quando o formulário consegue contê-lo inteiro: um feito pelo construtor, ou um arquivo escrito à mão que usa só o que o formulário mostra. Ele não aparece para um conjunto de regras de um pacote ou de um repositório. O construtor nunca abre um conjunto de regras com algo que o formulário não pode mostrar, como regras de combate ou comentários, então salvar não pode excluir essas partes. Ele também só aparece em um chat que joga a versão mais nova; em um chat com uma mais antiga, clique primeiro em **Add missing sheets**.

<a id="lay-out-the-sheet"></a>

### Organizar a ficha

| No formulário | Na ficha |
| --- | --- |
| A ordem das linhas | Atributos, perícias, reservas, trilhas, campos e abas de listas aparecem na ordem do formulário. Arraste uma linha pela alça para movê-la, ou dê foco à alça e pressione as setas para cima e para baixo. |
| O **Group** (grupo) de um atributo ou de uma perícia | Atributos ou perícias com o mesmo grupo aparecem sob um mesmo título. |
| **Skill ranks** (graduações de perícia) | As graduações que você escolhe para cada perícia na ficha, cada uma com o que acrescenta: ao total em uma rolagem de d20 ou de 2d6, dados em uma parada, pontos em um percentil. |
| **Show ranks on the sheet as** (mostrar as graduações na ficha como) | O que a ficha mostra ao lado de cada perícia e salvaguarda treinada: **Check value (+2)** (valor de teste), o **Rank name** (nome da graduação), **Dots (●●○)**, **Roman numerals (II)** ou o **Rank number (2)**. Os testes e a cópia da ficha que o narrador recebe continuam iguais. |
| **Practice meter** (medidor de prática) | Cada perícia treinada mostra quanto já avançou rumo à próxima graduação, de 0 a 99%. A prática na história faz o medidor subir, e uma subida de graduação o faz recomeçar. Você pode corrigi-lo na ficha. Em **No meter for:** (sem medidor para), marque um grupo para deixar as perícias dele de fora. |
| **Number** (número), **Bar** (barra) ou **Dots** (bolinhas) em uma reserva ou trilha | Só o número, uma barra de preenchimento ao lado dele ou uma fileira de bolinhas preenchidas até ele, uma bolinha por ponto. Mais de 20 bolinhas aparecem como uma barra. |
| **Lists** (listas) | Cada lista ganha a própria aba, com o nome da lista, a menos que você digite outro nome de aba. Listas com o mesmo nome de aba dividem uma aba. |
| As colunas de uma lista | Toda linha tem um nome, mais as suas colunas: **Text** (texto), **Number** ou **Checkbox** (caixa de seleção). A primeira coluna de caixa de seleção aparece como uma marca de seleção ao lado de cada nome. |

<a id="tell-the-narrator-about-your-rules"></a>

### Contar as suas regras ao narrador

A seção **Prompts** contém as instruções sobre o seu conjunto de regras que o narrador, ou o GM de uma partida, recebe. **Checks** (testes) e **Keeping the sheets** (manter as fichas) mostram um texto padrão; deixe qualquer um dos dois vazio para usá-lo. As quebras de linha viram espaços. Nomes e prompts não podem conter colchetes nem chaves duplas, porque as marcações e as macros do narrador os usam.

| Caixa | Para que serve |
| --- | --- |
| **Checks** | Quando pedir um teste e como escolher a perícia e a dificuldade. |
| **Keeping the sheets** | Como as fichas mudam durante o jogo. |
| **Rules reference** (referência de regras) | Regras da casa e qualquer outra coisa que o narrador deva ter sempre diante de si. |
| **World (Game Mode)** (mundo: Game Mode) | É lido uma vez quando uma partida de Game Mode é criada com o conjunto de regras, para que o mundo dela combine com as regras. |

## Guias relacionados

- [Game Mode: lutas com um conjunto de regras](fighting-on-a-ruleset.md)
- [Game Mode: dados e testes de perícia](dice-and-skill-checks.md)
- [Game Mode: equipe e NPCs](party-and-npcs.md)
- [Cores do personagem e Status de Roleplay: fichas de conjuntos de regras](../characters/colors-and-stats.md#ruleset-sheets)
- [Escrever conjuntos de regras de Game Mode](../extending/writing-rulesets.md)
