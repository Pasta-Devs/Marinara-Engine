# Game mode: combate

O combate no Game mode tem quatro tipos: batalhas **Turn-based** (por turnos), com menus, batalhas **Tactical** (táticas), em grade, batalhas **Choose Your Action** (escolha a sua ação), em que cada turno é uma escolha importante, e batalhas **Narrated** (narradas), que o Game Master narra na história, sem tela de batalha. Em todos os tipos, exceto Narrated, o Game Master (GM, a IA que conduz o jogo) monta a luta e narra o resultado, mas Marinara resolve cada ação com uma matemática de dados fixa, então a IA nunca decide quem acerta.

<a id="which-combat-is-this"></a>

## De qual combate estamos falando?

Marinara tem três tipos de combate, cada um com seu próprio guia:

| Onde você luta | Quem decide o resultado | Guia |
| --- | --- | --- |
| Um chat de Roleplay com o agente **Combat** | A tela de batalha do agente | [Encontros de combate (Roleplay)](../roleplay/combat-encounters.md) |
| Uma partida de Game mode com as regras do próprio Marinara (MRPG ou Legacy) | A matemática de dados do Marinara | Esta página |
| Uma partida de Game mode com um conjunto de regras que resolve as próprias lutas, como 5e (SRD 5.1) | As regras do conjunto | [Lutas com um conjunto de regras](fighting-on-a-ruleset.md) |

Um conjunto de regras que usa a própria ficha nas batalhas do Marinara mantém o combate desta página. Veja [O que acontece nas batalhas](rulesets.md#what-happens-in-battles).

## Escolher um sistema de batalha

Você escolhe entre Turn-based, Tactical, Choose Your Action e Narrated em **Combat preference** (preferência de combate), na etapa **World** (mundo) do assistente de configuração. Para mudar depois, abra **Chat settings** (configurações do chat), expanda **Combat style** (estilo de combate) e escolha um **Battle system**. Um conjunto de regras que conduz as próprias lutas pode limitar as opções. Choose Your Action está disponível em uma partida com classes MRPG sem conjunto de regras e em uma partida cujo conjunto de regras tenha regras para esse sistema. Em uma batalha Narrated, você escreve o que o seu personagem faz e o GM narra a luta. Veja [Batalhas Escolha a sua ação](#choose-your-action-battles) e [Batalhas Narrated](#narrated-battles).

## Começar um encontro

Você não começa o combate. O GM inicia uma luta quando a história pede, por exemplo quando você provoca um inimigo ou cai numa emboscada. Em uma partida Turn-based ou Tactical, uma tela de batalha completa então se abre por cima da narração, montada a partir do que está acontecendo na história: a sua equipe, os inimigos, os atributos deles e eventuais regras especiais.

A tela mostra a sua equipe de um lado e os inimigos do outro. Cada combatente tem uma barra de vida (HP, pontos de vida) e, se usar habilidades, uma barra de magia (MP, pontos de magia). A tela também mostra quem age em seguida e o número da rodada (**Round**).

O modo como uma luta é decidida depende do sistema de personagens da partida. Toda partida nova usa classes **MRPG**: cada combatente luta com os status, as habilidades e o equipamento da própria classe (veja [Batalhas numa partida MRPG](#battles-in-an-mrpg-game)). Uma partida **Legacy**, criada antes das classes MRPG, usa as regras antigas de Ataque e Defesa de [Referência: partidas Legacy](#reference-legacy-games). As telas e os botões abaixo são os mesmos nos dois casos.

<a id="interrupt-the-gm"></a>

Para interromper enquanto o GM escreve, veja [Interromper o GM](getting-started.md#interrupt-the-gm).

## Jogar uma batalha Turn-based

Uma batalha Turn-based não tem tabuleiro. Todos os integrantes da equipe participam. Você escolhe a ação de um personagem, o primeiro integrante vivo da equipe. Os outros companheiros agem por conta própria, a menos que você tenha desativado **Companions fight on their own** (companheiros lutam por conta própria) ao configurar o jogo ou os tenha colocado em **Player** (jogador) em **Party control and combat styles** (controle do grupo e estilos de combate).

No seu turno, escolha uma ação:

| Ação | O que faz |
| --- | --- |
| **Attack** (atacar) | Golpeia um inimigo com um ataque básico. |
| **Skills** (habilidades) | Usa uma habilidade especial. Habilidades podem custar MP. Algumas curam um aliado, outras atingem um inimigo e outras aplicam um efeito positivo ou negativo (buff ou debuff). |
| **Special** (ação livre) | Só em jogos criados antes da versão 2.5.0. Digite uma ação livre com as suas próprias palavras e depois pressione **Ask GM** (perguntar ao GM), por exemplo "Eu chuto areia na lente rachada do Ruin Guard." O GM decide o que acontece. |
| **Defend** (defender) | Aumenta a sua Defesa até o fim da rodada, então você sofre menos dano. |
| **Items** (itens) | Usa um item da sua bolsa. |
| **Flee** (fugir) | Sai da luta na hora. Sempre funciona e encerra o combate imediatamente. |

Depois da escolha, a rodada acontece. Os resultados aparecem como números de dano flutuantes, mudanças nas barras de vida e linhas em **Combat log** (registro de combate). Uma faixa **Victory!** aparece quando você vence, e uma faixa **Defeat...** se a sua equipe cair.

Em uma partida com um conjunto de regras, **Items** faz o que o conjunto de regras diz para os itens do próprio conjunto: quanto eles curam ou ferem e quais condições acrescentam. Você pode usar um item com cargas enquanto ele tiver usos. Se um item exigir um teste, Marinara rola o teste primeiro e, se o teste falhar, o item é gasto sem efeito. Itens para os quais o conjunto de regras não dá uso não são oferecidos. Os outros itens fazem o que o GM avaliou quando a luta começou, a menos que o conjunto de regras desative os itens próprios do Game mode.

## Narração de batalha

Em uma batalha Turn-based, **Registro de combate** descreve cada ataque como uma frase curta em prosa, como "Os chifres de Xerneas brilham em prata antes de uma rajada de energia atingir o flanco de Houndoom". O dano, a cura e o acerto ou erro sempre vêm do jogo e aparecem em negrito após a frase. O modelo só descreve como o ataque se parece.

A linha simples aparece primeiro e é substituída pela descrição logo depois. Marinara pede a rodada inteira em uma solicitação, não uma por ataque. As frases vêm da primeira fonte disponível:

1. O modelo integrado, que roda de graça no seu computador. Veja [Configuração do modelo integrado](../connections/local-model.md).
2. O modelo do jogo definido em **Conexão dos efeitos de cena**.
3. Frases escritas pela própria Marinara sem custo.

O modelo que executa o GM nunca é usado na narração de batalha.

Para mudar quantos ataques são narrados, abra **Configurações do chat**, expanda **Estilo de combate** e escolha uma opção de **Narração de combate**:

| Opção | O que faz |
| --- | --- |
| **Cada golpe** | Narra cada ataque em prosa. É o padrão. |
| **Momentos-chave: críticos, nocautes, reações** | Só pede ao modelo acertos críticos, nocautes, reações elementais e ataques superefetivos. Os demais usam as frases da Marinara. |
| **Desativado: registro de combate simples** | Mostra o registro de batalha simples. |

Batalhas Tactical nas regras próprias do Marinara não usam narração de batalha. Lutas em um conjunto de regras usam, com ou sem campo de batalha.

## Jogar uma batalha Tactical

O combate Tactical coloca a sua equipe e os inimigos em um campo de batalha em grade. Cada quadrado é uma casa, como **Plains** (planície) ou **Forest** (floresta).

1. Quando for o seu turno (o tabuleiro mostra **Player phase**, ou o nome de uma unidade seguido de "'s turn"), clique na sua unidade na grade. O alcance de movimento dela aparece no tabuleiro. Na ordem de turnos em que a equipe age primeiro, escolha antes quem age abaixo do tabuleiro, por exemplo **Begin Mira’s turn** (começar o turno de Mira).
2. Clique em uma casa de destino e depois em **Confirm move** (confirmar movimento). Clique em **Reset move** (refazer movimento) para escolher de novo.
3. Depois de mover, o tabuleiro diz "Already moved — choose an action." Escolha **Attack**, **Skills**, **Item**, **Defend** ou **Wait** (esperar). **Attack** só aparece com um alvo ao alcance. **Flee** fica no topo, ao lado de **End turn**, e pede a sua confirmação.
4. Em **Attack**, o tabuleiro diz **Select a target** (selecione um alvo). Clique em um inimigo. A previsão de ataque mostra o resultado esperado. Nela, clique em **Attack** (ataque) para efetivar. **← Back** (voltar) volta um passo.
5. Clique em **End turn** (encerrar turno) quando terminar. Na ordem de turnos em que a equipe age primeiro, a **Enemy phase** (fase inimiga) acontece em seguida.

Se o tabuleiro mostrar **Resolving…**, espere um momento. Em jogos criados antes da versão 2.5.0, **Restart** (reiniciar) recomeça a batalha do início no mesmo campo de batalha, depois que você confirmar.

Quem age e quando depende de **Turn order** (ordem dos turnos). Veja [Ordem dos turnos](#turn-order). Os tabuleiros e as regras de terreno estão em [Batalhas táticas e terreno](#tactical-battles-and-terrain).

<a id="choose-your-action-battles"></a>
## Batalhas Choose Your Action

Uma batalha Choose Your Action tem tela de batalha, mas não tem tabuleiro. No turno de um personagem, você escolhe uma ação e o alvo dela, e vê as chances antes de decidir. O jogo rola os dados e diz o que acontece. Esse sistema combina com histórias em que uma luta se resume a algumas decisões importantes e em que conversar é uma saída tão boa quanto vencer.

- **Em uma partida nova**, escolha **Choose Your Action** em **Preferência de combate**, na etapa **Mundo** do assistente.
- **Em uma partida que você já joga**, abra **Configurações do chat**, expanda **Estilo de combate** e defina **Sistema de batalha** como **Choose Your Action** (escolha cada ação, e as regras rolam os dados). A mudança vale a partir da próxima batalha.

Em uma partida sem conjunto de regras, a sua equipe luta com as mesmas classes, habilidades, status e equipamentos de qualquer outra [batalha MRPG](#battles-in-an-mrpg-game). Estas partes são diferentes:

- **Esquiva e proteção.** Todos podem adotar uma postura junto com um ataque. Esquivar-se dificulta que os ataques acertem você e custa estamina. Firmar-se para receber os golpes deixa todos os ataques acertarem, mas reduz o dano deles. Velocidade e Sorte melhoram a esquiva, e Defesa e Resistência melhoram a proteção.
- **Brechas.** O local pode oferecer algo para usar, como uma luminária para derrubar ou uma cobertura para se proteger. Um inimigo pode ter um ponto fraco, que **Read the foe** (analisar o inimigo) revela. Depois de descobrir o ponto fraco de um tipo de inimigo, você o vê desde o início na próxima vez.
- **Conversar.** Você pode tentar conversar em qualquer turno. A maioria dos inimigos só cede quando está com menos da metade da vida, mas alguns escutam antes. Um inimigo que você paga para ir embora dá metade da experiência e não deixa itens.
- **Misericórdia.** Quando os únicos inimigos restantes já se renderam, você decide se os poupa ou acaba com eles.
- **Itens.** Poções, curas, bombas e outras coisas nas suas bolsas que tenham utilidade em uma luta também aparecem na lista. Usar um item consome a sua ação e o retira das bolsas na hora.

A luta é salva após cada passo, então você pode recarregar a página ou voltar depois. Quando você vence, a experiência e o saque vão para as fichas e bolsas da equipe. Seja qual for o desfecho, o GM continua a história a partir do resultado. Como em toda batalha MRPG, todos os integrantes da equipe que ainda estiverem vivos começam a próxima com a vida cheia.

<a id="choose-your-action-with-a-ruleset"></a>
### Choose Your Action com um conjunto de regras

Com um conjunto de regras, é ele que decide quais ações existem, como um alvo pode responder e quais dados são rolados. A sua equipe luta com os números, armas e poderes das fichas de personagem. Estas partes dependem do conjunto de regras:

- **Respostas.** Quando um inimigo ataca você, o jogo pode perguntar como você responde, por exemplo com uma esquiva ou um contra-ataque.
- **Pagar por um resultado.** Depois de uma rolagem, o jogo pode oferecer uma forma de mudá-la, como gastar sorte ou aceitar um custo.
- **Dano.** Sofrer dano pode significar perder saúde, marcar caixas, sofrer consequências duradouras ou receber uma condição. Um inimigo também pode ser um perigo que você supera em etapas, sem ter saúde alguma.
- **Ceder.** Alguns conjuntos de regras permitem que a sua equipe conceda a luta nos próprios termos.

Tudo que um personagem perde, gasta ou ganha é registrado na ficha dele na hora. A munição é a exceção: a luta a conta conforme é disparada, e ela sai das bolsas quando a luta termina. O que é recuperado, e quando, depende dos descansos e da cura do próprio conjunto de regras.

<a id="choose-your-action-in-a-multiplayer-room"></a>
### Choose Your Action em uma sala multijogador

Em uma sala multijogador, uma partida definida como Choose Your Action usa batalhas Narrated nas lutas.

<a id="narrated-battles"></a>

## Batalhas Narrated

Escolha **Narrated** (narrado) para passar por uma luta escrevendo, em vez de jogá-la em uma tela de batalha. O GM começa e termina a luta na história. Você continua escrevendo na mesma caixa de texto: diga o que o seu personagem faz, e o GM narra o que acontece e decide o resultado. Se a sua partida tem música, a música de batalha toca durante a luta.

- **Em uma partida nova**, escolha **Narrated** em **Combat preference**, na etapa **World** do assistente.
- **Em uma partida que você já joga**, abra **Chat settings**, expanda **Combat style** e defina **Battle system** como **Narrated: no battle screen, the Game Master narrates fights** (sem tela de batalha, o Game Master narra as lutas). A mudança vale a partir da próxima batalha.

Uma batalha Narrated deixa de fora tudo o que pertence à tela de batalha:

- **A tela.** Não há barras de vida, menu de ações, tabuleiro nem registro de combate.
- **Battle narration** (narração da batalha) e **Turn order** (ordem dos turnos). As duas configurações ficam ocultas enquanto Narrated está escolhido.
- **Recompensas.** Marinara não solta loot nem concede experiência, então personagens com classes MRPG não sobem de nível com essas lutas. O GM ainda pode dar itens na história.

Se a música de batalha continuar tocando depois de uma luta, o GM ainda não terminou a luta. Escreva o que termina a luta, por exemplo: "O último bandido foge, e nós recuperamos o fôlego".

### Batalhas narradas com um conjunto de regras

Se a partida usa um conjunto de regras com regras de combate, o GM continua narrando a luta, e Marinara faz as contas que o GM provavelmente erraria:

- **A primeira mensagem.** A mensagem que começa a luta nomeia os inimigos. Marinara associa cada um a uma criatura do bestiário do conjunto de regras. Um inimigo para o qual o conjunto de regras não tem uma criatura luta com números adequados ao nível da sua equipe.
- **Cada rodada.** A partir da segunda mensagem, Marinara escolhe o que cada inimigo faz e rola cada ataque, magia e teste de resistência antes de o GM escrever. O GM então narra a história com esses resultados.
- **Ataques.** A mensagem mostra um cartão de dados para cada ataque ou magia da sua equipe, com a rolagem, o número a superar e o dano. Quando um inimigo fere um personagem, a mensagem informa o que o inimigo rolou.
- **Saúde, recursos e condições.** Marinara registra ferimentos, recursos gastos, munição usada e condições nas fichas dos personagens. Também acompanha a saúde de cada inimigo.
- **Morte.** Se o conjunto de regras tem testes de resistência contra a morte, Marinara os rola para um personagem sem pontos de vida, um em cada resposta.

O GM decide quais ações dos seus personagens a história usa, então um personagem pode fazer algo que você não esperava. Se um número em uma ficha parecer errado, corrija-o na ficha. Se quiser escolher cada ação por conta própria, jogue com o sistema **Por turnos** ou **Tático**.

<a id="battles-in-an-mrpg-game"></a>

## Batalhas numa partida MRPG

Numa partida com classes MRPG, cada integrante da equipe luta com a classe ativa: os status e as habilidades dela e o equipamento na ficha do personagem (veja [Classes MRPG](mrpg-classes.md)). Cada oponente tem uma categoria: capanga, padrão, elite ou chefe. Um painel ao lado da luta mostra quem age em seguida, a classe, o nível, a fileira e os recursos de cada combatente e, no fim, o que a equipe ganhou.

### Turnos, habilidades e recursos

- **Ordem dos turnos.** Não há rolagens de iniciativa. Os combatentes agem numa linha do tempo, e cada ação atrasa o próximo turno de um combatente. Quanto maior a Velocidade do combatente, menor o atraso, então combatentes rápidos agem com mais frequência.
- **Habilidades.** **Skills** lista as habilidades da classe ativa e quaisquer habilidades levadas de outras classes, cada uma com o custo e uma estimativa do que faria. Habilidades mágicas custam **MP**, que não se regenera durante a luta. As outras habilidades custam **Stamina**, que se regenera um pouco a cada turno.
- **Defender.** Aumenta a Defesa pela metade até o próximo turno do combatente e restaura mais Stamina.
- **Munição e elementos.** Um Marksman carrega um tipo de munição, e um Channeler canaliza um elemento, pelo painel ao lado da luta. Trocar a munição ou o elemento é grátis. Se você não escolher, a IA escolhe a melhor opção para o alvo.

<a id="hitting-and-damage"></a>

### Acertos e dano

- **Chance de acertar** aumenta com a Habilidade e a Sorte do atacante e diminui com a Velocidade e a Sorte do alvo. Nunca cai abaixo de 25%.
- **Acertos críticos** vêm da Habilidade do atacante contra a Sorte do alvo e causam o dobro do dano.
- **Dano.** Um ataque com arma causa dano igual à Força mais o poder do ataque, menos a Defesa do alvo. Uma magia ou um golpe com cajado, varinha ou foco usa Magia contra Resistência em vez de Força contra Defesa. O poder aumenta um pouco com o nível, como aconteceria com equipamento melhor.
- **Tipos de dano.** Todo acerto tem um tipo: corte, perfuração ou impacto para armas; um elemento (fogo, gelo, raio, vento, madeira, terra, água ou metal); luz, escuridão, veneno ou magia pura (o dano que um Channeler causa depois de parar de canalizar). Um inimigo pode ser fraco contra um tipo (50% a mais de dano), resistente a ele (metade do dano), imune a ele ou capaz de absorvê-lo. Depois que um acerto revela uma fraqueza ou resistência, o jogo a mostra no inimigo, e a equipe se lembra dela para todos os inimigos daquele tipo. As fraquezas elementais dos inimigos seguem o ciclo das cinco fases, no qual cada elemento supera o seguinte: madeira fende terra, terra represa água, água apaga fogo, fogo derrete metal e metal corta madeira.

<a id="rows"></a>

### Fileiras

Uma batalha Turn-based tem uma fileira da frente e uma de trás em cada lado. Um golpe corpo a corpo causa metade do dano quando o atacante ou o alvo está na fileira de trás, enquanto ataques à distância e magias causam dano integral em qualquer fileira. Quando não resta ninguém na fileira da frente de um lado, a fileira de trás desse lado passa a ser a fileira da frente dele. Cada classe tem uma fileira padrão, e você pode mudar a de um personagem na aba **Status** da ficha dele. As batalhas Tactical não têm fileiras: as posições no tabuleiro decidem quem alcança quem.

### Provocações, rendição e doma

- **Provoke.** A habilidade Provoke de um Sentinel faz todos os inimigos atacarem o Sentinel por 2 turnos. Num tabuleiro, um inimigo que não consegue alcançá-lo se aproxima o máximo possível e se prepara.
- **Rendição.** Um inimigo inteligente que está perdendo pode se render ou fugir. Quando restam apenas inimigos que se renderam, a luta oferece **Spare them** (poupá-los) ou **Finish them** (dar cabo deles). Com qualquer uma das escolhas, a equipe recebe o loot e a experiência dos inimigos. Um inimigo carregando um tesouro que foge leva o tesouro consigo.
- **Doma.** Um Tracker pode domar uma fera selvagem com menos de 30% de HP. A fera domada sai da luta e se torna uma companheira. Você fica com a companheira mesmo que depois perca a luta.

### Depois da luta

Quando você vence uma luta, todos que lutaram ganham experiência (veja [Níveis e experiência](mrpg-classes.md#levels-and-experience)). A tela de vitória lista o loot e a experiência que você obteve na luta, e o painel final mostra cada nível ganho em uma linha própria, indicando quanto o HP e o MP máximos aumentaram, quais outros status aumentaram e quais promoções estão disponíveis agora. Se você perder ou fugir, não ganha experiência. Com **Permadeath** (morte permanente) ativada, um integrante da equipe que estiver caído quando a luta terminar morre permanentemente.

Numa partida MRPG, **Difficulty** (dificuldade) determina quantos inimigos há e quão fortes eles são, em vez de multiplicar o dano deles. Em **Brutal**, os inimigos podem estar vários níveis acima da equipe.

## Mecânicas de chefe e loot

Inimigos fortes podem ter mecânicas de chefe, regras especiais que o GM escreve para aquela luta. Uma mecânica é acionada em um intervalo definido, como a cada tantas rodadas, ou quando a vida do chefe cai abaixo de um valor definido. Uma mecânica pode atingir a equipe inteira, fortalecer o chefe ou aplicar um efeito de status. Quando uma é acionada, **Combat log** mostra isso para você poder reagir.

Numa partida MRPG, todo chefe também muda uma única vez durante a luta. Quando seu HP cai abaixo da metade, ele remove os próprios efeitos de status negativos e muda a forma de lutar. Um chefe rápido fica mais rápido, mas tem menos defesa, e um chefe de armadura larga a armadura para ganhar velocidade. Um chefe que usa ataques à distância ou magias gasta um turno preparando um ataque contra a equipe inteira, para que você possa se defender ou derrotar o chefe antes. Um curandeiro ergue um escudo.

Quando você vence, os inimigos deixam loot (itens caídos), e o loot vai direto para as bolsas da equipe. Os itens têm uma raridade, de common a uncommon, rare, epic e legendary. A dificuldade mais alta puxa os itens para as raridades maiores e entrega um pouco mais deles. Uma notificação diz o que caiu, e o GM fica sabendo que os itens já estão nas suas bolsas.

Os itens que caem dependem da sua partida. Em uma partida cujo conjunto de regras tem tabelas de loot próprias, os inimigos deixam os itens do conjunto de regras, e um conjunto de regras que desativa os itens próprios do Game mode deixa só os dele.

## Quick-time events

O GM pode acionar um Quick-time event (QTE) em momentos rápidos, como desviar de um golpe ou perseguir alguém. Um painel aparece sobre a tela com uma barra de contagem regressiva que encolhe, o aviso **React quickly!** (reaja rápido!) e um botão numerado para cada opção. Clique na ação que você quer antes de o tempo acabar para ganhar um bônus. Quanto mais rápida a reação, maior o bônus. Se o tempo acabar, você leva uma penalidade. Um QTE não usa dados.

Para jogar com leitor de tela ou sem limite de tempo, desligue os QTEs: desative **Quick time events** na etapa **Features** (recursos) do assistente.

## Combate no celular

No celular, os botões de ação ficam fixos na parte de baixo da tela. Os painéis que não cabem vão para uma gaveta que sobe de baixo, com até quatro abas: **Party** (os integrantes e a vida deles), **Mech** (as regras especiais da luta, quando há alguma), **Cues** (as falas de batalha dos combatentes, quando há alguma) e **Log** (o registro rodada a rodada). Toque em uma aba para abrir a gaveta dela. Toque fora da gaveta ou no botão de fechar dela para fechá-la.

<a id="reference-legacy-games"></a>

## Referência: partidas Legacy

As regras desta seção valem para partidas **Legacy** e para partidas cujo conjunto de regras usa a própria ficha nas batalhas do Marinara. Uma partida com classes **MRPG**, o que inclui toda partida nova, usa as regras de [Batalhas numa partida MRPG](#battles-in-an-mrpg-game).

<a id="how-combat-math-works"></a>

### Como funciona a matemática do combate

Cada rodada é decidida por uma matemática de dados fixa, e não pela IA. Assim o combate fica justo e consistente. Um d20 é um dado de vinte lados (de 1 a 20). Para as batalhas Tactical, veja também [Ordem dos turnos](#turn-order) e [Visão, cobertura e altura](#sight-cover-and-height).

**Iniciativa.** No início de cada rodada, todo combatente rola um d20 e soma um bônus vindo da Velocidade (a Velocidade dividida por 5, arredondada para baixo). Os totais mais altos agem primeiro. Um combatente pula a rodada se estiver congelado, atordoado ou aprisionado, ou se a Velocidade dele tiver caído para 0.

**Ataque e defesa.** Quando um combatente ataca outro:

1. O atacante rola um d20 e soma um bônus vindo do atributo de Ataque.
2. O defensor rola um d20 e soma um bônus vindo do atributo de Defesa.
3. Se o total do atacante for menor, o ataque erra.
4. Um acerto crítico acontece com um 20 natural, ou quando o atacante supera o defensor por 10 ou mais.

**Dano.** No acerto, o dano-base vem do atributo de Ataque do atacante e cresce com o nível. Somam-se dados d6 extras, e combatentes de nível mais alto rolam mais deles. Um acerto crítico multiplica o total por 1,5. Em seguida, a Defesa do defensor bloqueia desse dano até 40 por cento do próprio valor.

<a id="difficulty-scaling"></a>

#### Ajuste pela dificuldade

Numa partida Legacy, o dano é então ajustado pela **Difficulty** que você definiu no assistente de configuração. Os modificadores de clima e de efeitos de status entram depois disso. O multiplicador vale só para os ataques dos inimigos, então uma partida mais difícil faz os inimigos baterem mais forte, enquanto o dano da sua equipe continua o mesmo.

| Dificuldade | Multiplicador do dano inimigo |
| --- | --- |
| Casual | 0,6 |
| Normal | 1,0 |
| Hard | 1,3 |
| Brutal | 1,6 |

Esses multiplicadores fazem parte das regras próprias do Marinara. Um conjunto de regras traz a própria política de dificuldade.

### Efeitos de status e reações elementais

Uma partida MRPG tem tipos próprios de dano (veja [Acertos e dano](#hitting-and-damage)), e os efeitos das habilidades, como Poisoned, Asleep ou Slowed, são descritos em cada habilidade.

Um efeito de status é uma mudança temporária no Ataque, na Defesa, na Velocidade ou no HP de um combatente. Os efeitos positivos ajudam e os negativos atrapalham. Um status dura um número definido de rodadas e depois passa. Efeitos do tipo veneno drenam HP a cada rodada, e efeitos do tipo regeneração devolvem HP. Congelado, atordoado e aprisionado fazem o combatente perder o turno.

Alguns ataques e habilidades carregam um elemento. O primeiro elemento a atingir um alvo deixa uma aura, um rastro que continua ali. Quando um elemento diferente atinge o mesmo alvo, ele aciona uma reação elemental, que acrescenta dano bônus e, muitas vezes, um efeito de status. Entre as reações estão Melt, Shatter, Overload, Superconduct, Toxic Blaze, Purification, Eclipse e Electrotoxin. Elas acontecem automaticamente, e você não precisa ativá-las.

#### Elementos

Uma partida Legacy usa os seis elementos clássicos: fogo, gelo, raio, veneno, sagrado e sombra.

Chuva e tempestades em terreno aberto enfraquecem fogo e fortalecem raio. Em uma luta tática, um elemento bate mais forte contra um que ele vence e mais fraco contra um que o vence.

## Referência: batalhas táticas

<a id="tactical-battles-and-terrain"></a>

### Batalhas táticas e terreno

<a id="battlefield-scenes"></a>

Não há configurações de campo de batalha para preencher ao criar uma partida. Cada luta recebe um tabuleiro próprio, gerado a partir de uma nova semente e da descrição breve do GM para a cena. O GM fornece o ambiente, a formação e uma descrição breve do terreno, que pode pedir áreas de terreno e barreiras perto do centro ou de uma borda. Marinara cria as casas exatas e as posições iniciais, organizadas como o tipo de lugar onde a luta acontece: uma floresta tem árvores entre as quais se esconder, uma masmorra tem paredes e corredores, uma cidade tem ruas. O campo de batalha aceito fica salvo, então recarregar a página restaura esse tabuleiro.

Marinara verifica a descrição e a disposição. O terreno pedido é preservado, e o encontro continua alcançável.

Se as restrições não couberem juntas, a batalha informa o problema. **Use generated terrain** (usar terreno gerado) então começa sem os elementos de terreno rejeitados. Marinara nunca remove elementos de terreno solicitados sem avisar você.

| Terreno | Caminhada | Defesa e esquiva |
| --- | --- | --- |
| Planície | Custa 1 ponto de movimento | Sem bônus |
| Floresta | Custa 2 pontos de movimento | +1 de defesa, +15 pontos percentuais de esquiva |
| Ruínas | Custa 1 ponto de movimento | +1 de defesa, +10 pontos percentuais de esquiva |
| Montanha, água, parede | Bloqueia a caminhada | Sem bônus |

Unidades com uma capacidade estabelecida de voo ou teletransporte se movem de outra forma:

- **Caminhada** segue casas de chão alcançáveis. Unidades inimigas bloqueiam o caminho, e as unidades não podem terminar em uma casa ocupada.
- **Voo** atravessa terreno e unidades a um ponto de movimento por casa, inclusive florestas. Uma unidade voadora pode pairar sobre uma casa que de outra forma estaria bloqueada, mas não pode terminar sobre outra unidade.
- **Teletransporte** ignora o terreno e as unidades no caminho. O destino precisa estar dentro do alcance de movimento, desocupado e ser transitável a pé. Não pode terminar dentro de uma parede, sobre uma montanha nem sobre água sem apoio.

Os dois modos especiais usam a capacidade de movimento atual e a distância em linha reta (não diagonal) entre casas. Eles mantêm os bônus de defesa e esquiva do terreno de destino e ignoram a altura. A altitude de uma unidade voadora, tetos, custos específicos de magias e exigências de visão específicas de magias não são representados. A invocação ainda não faz parte do combate próprio do Marinara.

<a id="turn-order"></a>

### Ordem dos turnos

Uma batalha Tactical organiza os turnos de uma de duas formas:

- **One at a time, by initiative** (um por vez, por iniciativa): cada unidade recebe um lugar em uma ordem rolada, e só a unidade da vez pode agir. O tabuleiro mostra a ordem.
- **Your whole party, then the enemies** (toda a sua equipe, depois os inimigos): cada unidade da equipe pode agir, e depois acontece a fase inimiga. As partidas VN usam esta forma.

Para mudar, abra **Chat settings**, expanda **Combat style** e escolha uma **Turn order**. A opção aparece enquanto o **Battle system** é Tactical, a menos que o conjunto de regras da partida conduza as próprias lutas. A mudança vale a partir da próxima batalha. Uma batalha em andamento mantém a ordem dela.

<a id="sight-cover-and-height"></a>

### Visão, cobertura e altura

- **Visão.** Paredes e montanhas bloqueiam a visão. Uma unidade só pode atacar, usar uma habilidade ou usar um item em um alvo que consegue ver.
- **Cobertura.** Algo entre o atacante e o alvo protege o alvo. Uma casa de floresta ou de ruínas no caminho, ou uma parede ou montanha que bloqueia parte da visão, dá meia cobertura. Uma parede ou montanha que bloqueia a maior parte da visão dá cobertura de três quartos. A meia cobertura tira 15 pontos percentuais da chance de acerto, e a cobertura de três quartos tira 30. O bônus da própria casa do alvo e a cobertura dele não se somam. Só o maior dos dois se aplica.
- **Altura.** Em um tabuleiro com montanhas, uma montanha tem dois níveis de altura, e o chão em volta dela tem um nível. Subir um nível custa um ponto de movimento a mais, e descer não custa nada. Um degrau de dois níveis ou mais é um penhasco, que ninguém consegue subir nem descer a pé. Um terreno mais alto também bloqueia a visão entre duas casas mais baixas. Atacar de cima para baixo a partir de um terreno mais alto soma 10 à chance de acerto, um ataque à distância a partir de um terreno mais alto alcança uma casa a mais, e uma cobertura baixa, como uma floresta, não esconde um alvo visto de cima.

## Guias relacionados

- [Game mode: lutas com um conjunto de regras](fighting-on-a-ruleset.md)
- [Game mode: dados e testes de perícia](dice-and-skill-checks.md)
- [Game mode: equipe e NPCs](party-and-npcs.md)
- [Game mode: primeiros passos](getting-started.md)
- [Encontros de combate (Roleplay)](../roleplay/combat-encounters.md)
