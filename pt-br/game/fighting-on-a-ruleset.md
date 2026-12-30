# Game mode: lutas com um conjunto de regras

Alguns conjuntos de regras, como 5e (SRD 5.1), resolvem uma batalha inteira segundo as próprias regras em vez de apenas fornecer números ao combate do Marinara. Este guia mostra como é uma luta assim e como jogar o seu turno. Para partidas com as regras do próprio Marinara, veja [Game mode: combate](combat.md). Para escolher um conjunto de regras, veja [Jogar com um conjunto de regras](rulesets.md).

Você não inicia essas lutas. O Game Master (GM) inicia uma quando a história pede, como em qualquer partida. Marinara a monta a partir das fichas da equipe e das criaturas do conjunto de regras, ou de oponentes que o GM descreve nos termos do conjunto.

> **Observação:** Com **Combat preference** (preferência de combate) em **Narrated** (narrado), nenhuma luta do conjunto de regras começa. Em vez disso, o GM narra a luta na história, e Marinara rola os ataques a partir das fichas dos personagens. Veja [Batalhas Narrated](combat.md#narrated-battles).

## A tela de batalha

A tela é a do próprio conjunto de regras:

- **O menu** lista os ataques e as habilidades do seu personagem. Cada entrada mostra o que gasta da economia de ações do conjunto (o que você pode fazer a cada turno) e das reservas (estoques como os espaços de magia).
- **O painel abaixo** (ao lado do tabuleiro em um campo de batalha, ou nas abas **Ações** e **Ordem dos turnos** nesse caso no celular) mostra a ordem dos turnos, a rodada, as condições de todos com os nomes do conjunto e o que resta de cada orçamento.
- **O registro** mostra a aritmética real, por exemplo "Juno attacks Rust jackal with Road axe: 8 (5 + 3) + 3 = 11 against Guard 6, a hit."

Marinara salva cada ação na ficha de personagem assim que ela acontece. Você não perde nada se fechar a aba no meio da luta, e depois da luta o GM é avisado de que os números são definitivos.

Para consultar uma ação sem executá-la, passe o ponteiro do mouse sobre ela ou use a tecla <kbd>Tab</kbd> para colocar o foco nela. No celular, toque em **Inspect action** (ver detalhes da ação) ao lado dela. Você verá a descrição e os possíveis efeitos previstos no conjunto de regras. Pressione <kbd>Esc</kbd> ou toque fora do quadro para fechar os detalhes.

## Jogar o seu turno

1. Leia o registro e o painel para ver a rodada, a ordem e os seus orçamentos.
2. Escolha um ataque ou uma habilidade no menu.
3. Se precisar de um alvo, escolha um na lista. Em um campo de batalha, você também pode clicar em um no tabuleiro.
4. Leia a linha do registro para ver o que aconteceu.
5. Quando não houver mais nada a fazer, ou se quiser pular o turno, escolha **Encerrar o turno**.

Se você não consegue agir, uma ação pode estar faltando no menu de propósito. Confira estes pontos:

- A ação custa mais do que você ainda tem. Veja os orçamentos (o que resta de cada reserva e de cada ação) no painel.
- A ação ultrapassa um limite por turno de um recurso. O menu volta a oferecer a ação no seu próximo turno.
- A ação é uma forma de se soltar, que o menu só mostra enquanto algo prende você.
- A ação precisa de um alvo e não há ninguém ao alcance. O menu diz **Nobody is in reach. Move closer.** Veja [Em um campo de batalha](#on-a-battlefield).

O menu agrupa as escolhas sob estes títulos, quando o conjunto de regras os tem:

| Grupo | O que contém |
| --- | --- |
| **Attacks**, **Abilities**, **Items** | Os seus ataques, habilidades e itens. |
| **Standard actions** | As ações comuns do conjunto de regras. |
| **Stat block actions** | Ações que o bloco de estatísticas de uma criatura lista. |
| **Contests** | Agarrar, empurrar e se soltar (veja [Disputas](#contests)). |
| **Movement** | Andar em um campo de batalha (veja [Em um campo de batalha](#on-a-battlefield)). |
| **Spend symbols** | O que os símbolos restantes compram, em um conjunto de regras de dados de símbolos. |
| **Reload**, **Switches** | Recarregar, e as opções de alternar que o conjunto de regras define. |
| **End of turn** | Encerrar o seu turno. |

## O que cabe em um turno

O conjunto de regras decide o que você pode fazer em um turno.

- Um ataque pode causar mais de um tipo de dano. Cada tipo é rolado, resistido e submetido a salvaguarda separadamente, mas ainda conta como um único ataque.
- Gastar uma ação pode dar direito a vários ataques. Enquanto restarem ataques, o menu os oferece sem custo e mostra quantos restam. Entre os ataques, você pode usar outra coisa ou andar.
- Uma habilidade pode não custar nada, dar uma segunda ação só neste turno ou permitir correr, desengajar ou se esconder com uma parte menor do turno.
- Algo que o seu personagem sempre faz, como dano extra no primeiro golpe certeiro de um turno, é aplicado automaticamente, e o registro informa isso.

## Condições

Uma condição é um efeito duradouro sobre um combatente. Dependendo do conjunto de regras, ela pode dificultar ou facilitar as suas salvaguardas (rolagens para resistir a um efeito), reduzir pela metade todo tipo de dano, impedir você de atacar quem aplicou a condição ou de se aproximar dessa pessoa. Algumas condições terminam quando esse combatente cai. Uma condição também pode mudar um número: somar à sua defesa, acrescentar ou tirar dados dos seus ataques, salvaguardas e disputas, ou deixar você mais lento. O registro mostra cada condição ao lado da rolagem que ela mudou, e as chances de sucesso no menu a levam em conta. Algumas duram até o início do seu próximo turno, ou só até o próximo ataque ou salvaguarda a que se aplicam. Um conjunto de regras também pode contar algo como exaustão em uma trilha da sua ficha. Cada nível acrescenta uma penalidade enquanto durar.

## Quando um personagem cai

Alguns conjuntos de regras contam o morrer como um único número que sobe e desce, em vez de contar sucessos e falhas separados. O card de status mostra o contador como um rótulo e uma fileira de pontos, um para cada passo até a morte, preenchidos até o valor atual do personagem. Na ordem dos turnos, a linha do personagem também mostra o valor, e os pontos aparecem quando você abre a linha. Um leitor de tela diz "Dying 2 of 4", e o registro usa a mesma redação. Os nomes são os do próprio conjunto de regras, assim como os rótulos de um personagem que já foi ferido antes (ferido) e de um personagem condenado. Cada um desses valores só aparece quando está acima de 0.

- **Cair.** Com 0 pontos de vida, o personagem começa a morrer no número que o conjunto de regras define, por exemplo 1, ou em um mais alto, como 2 depois de um acerto crítico. O valor de ferido é somado a esse número, então um personagem que já estava morrendo antes começa mais perto da morte na próxima vez. A maioria dos conjuntos também deixa o personagem inconsciente e move o turno dele para logo antes do turno em que caiu. Sob esta regra, a força de um golpe nunca mata por si só: um personagem morre quando o contador chega ao limite.
- **O teste de recuperação.** No início do turno do personagem que está morrendo, o Marinara rola um teste simples contra um número que sobe com o contador. Você não o rola e não pode pulá-lo. O sucesso diminui o contador, e um sucesso crítico o diminui em 2. A falha o aumenta, e uma falha crítica o aumenta em 2. Um resultado é crítico quando fica 10 ou mais acima ou abaixo do número. Além disso, rolar a maior face do dado melhora o resultado em um grau, e rolar a menor piora o resultado em um grau. O registro mostra a rolagem, o número que ela precisava alcançar e a mudança: "Mira's recovery check: 15 against 12, success. Dying 2 to 1."
- **Ser atingido enquanto caído.** Cada golpe aumenta o contador no que o conjunto de regras diz, e um acerto crítico pode aumentá-lo mais.
- **Chegar a 0.** Se o contador cair a 0, o personagem para de morrer e ferido sobe 1, mas ele continua caído com 0 pontos de vida e não faz mais testes. Um aliado ainda pode curá-lo, e outro golpe faz o personagem começar a morrer de novo.
- **Ser curado.** Curar acima de 0 pontos de vida acorda o personagem, que age no próximo turno. Se ele ainda estava morrendo, ele para de morrer e ferido sobe 1, a menos que o conjunto de regras diga que esse tipo de cura não o aumenta. Um personagem que já estava estável mantém o valor de ferido que recebeu quando o contador chegou a 0.
- **Morrer.** Quando o contador chega ao limite do conjunto de regras, o personagem está morto. Condenado reduz esse limite.
- **Enganar a morte.** Um conjunto de regras pode deixar que pontos, como pontos de herói, salvem um personagem. Marinara então gasta todos os pontos automaticamente no momento em que o personagem morreria, sem perguntar antes. O personagem para de morrer e fica estável com 0 pontos de vida, e ferido não sobe. O registro diz o que foi gasto. Sem pontos sobrando, o personagem morre. Os pontos não ajudam quando condenado reduz o limite ao valor atual do personagem, nem contra um efeito que mata instantaneamente.
- **Primeiros socorros.** Um conjunto de regras pode oferecer uma ação de primeiros socorros a alguém ao lado de um personagem que está morrendo. Quanto mais perto da morte o personagem está, maior é o número a alcançar. O sucesso o deixa estável, e uma falha crítica pode aproximá-lo um passo da morte.
- **Ninguém em pé.** O combate está perdido quando ninguém da sua equipe está em pé, mesmo que alguém ainda esteja morrendo. Ele continua só se um personagem que está morrendo regenera vida e isso pode levantá-lo de volta.

Como no resto da luta, Marinara salva vida, dano e os contadores na ficha à medida que mudam. O Game Master continua cuidando do que o conjunto de regras deixa a cargo dele, como remover ferido depois de tratamento ou descanso.

## Conjuntos que rolam uma parada de dados

Alguns conjuntos de regras resolvem testes rolando uma parada de dados e contando os que alcançam um número-alvo. As lutas deles usam paradas de dados da mesma forma.

- **Ataques.** Um ataque rola a sua parada e precisa de uma quantidade de sucessos para acertar, nunca menos de um. Cada sucesso além desses acrescenta um dado ao dano. O dano também é rolado em dados.
- **Absorção.** O alvo pode absorver parte do dano conforme o tipo de dano. A absorção é uma defesa que funciona de duas formas: rola dados que removem um ponto de dano cada, ou remove dados de dano antes de rolar o dano. O dano restante é marcado como ferimentos.
- **Penalidades e condições.** A sua penalidade de ferimentos tira dados das suas paradas como tira dos seus testes, e uma condição acrescenta ou tira dados. Salvaguardas e disputas também são paradas.
- **O registro** diz quantos dados foram rolados, qual número precisavam alcançar, quantos sucessos conseguiram e quanto a absorção removeu.
- **Iniciativa e limites.** Um conjunto assim pode rolar a iniciativa de novo a cada rodada e pode limitar quanto de um recurso você gasta em um turno.

Alguns conjuntos de paradas mantêm a iniciativa como um único número para a luta inteira, que os ataques alteram. Você escolhe como fazer cada ataque: tomar parte do número do alvo para você em vez de feri-lo, ou gastar o seu próprio número como dados de dano. Um ataque de gasto que acerta redefine o seu número. Um que erra custa a você o tanto que o conjunto disser. Um combatente cujo número cai até a linha de colapso do conjunto de regras (um limite baixo definido pelo conjunto) entra em colapso e não pode gastar até se recuperar. A ordem segue os números a cada rodada, e o número de cada um aparece ao lado da vida dele.

Um conjunto de regras que rola dados de símbolos narrativos, como um sistema no estilo Genesys, também luta com eles. Um ataque rola os seus dados contra os dados de dificuldade do alvo, os símbolos se anulam como em um teste e o que sobra decide se o ataque acerta. O conjunto de regras diz o que os símbolos restantes compram, então o GM nunca é consultado.

<a id="contests"></a>

## Disputas

Um conjunto de regras pode permitir que qualquer um na luta inicie uma disputa: uma rolagem contra um oponente. Você pode agarrar alguém, derrubá-lo ou empurrá-lo para trás, ou se soltar de uma imobilização. Na maioria das disputas, os dois lados rolam e somam o próprio número, e o total mais alto vence. Em outras, só você rola, contra um número fixo ou um tirado da própria salvaguarda ou perícia do oponente. O menu mostra a sua chance de vencer antes de você escolher.

- Vencer uma agarrada prende o oponente no lugar até ele se soltar ou você cair. Perder geralmente não faz nada.
- Num conjunto de regras com sucessos e falhas críticas, uma disputa pode fazer mais num sucesso crítico. Uma falha crítica também pode custar caro a você, por exemplo derrubando você.
- Soltar-se só aparece no menu enquanto algo prende você, e só contra quem prende você.
- Um empurrão só move o alvo em um campo de batalha, e o alvo para em paredes e em quem estiver no caminho.

## Responder à jogada de outra pessoa

Algumas habilidades são reações: você as usa em resposta à jogada de outro combatente, em vez de no seu próprio turno. A luta pausa e o menu oferece a sua reação ao lado de **Não reagir** quando:

- um oponente está prestes a usar algo,
- algo é mirado em você,
- um ataque acabou de acertar você, ou
- algo acabou de ferir você,

e você tem uma reação para esse momento. Depois de um acerto, o registro mostra a rolagem de ataque e a defesa contra a qual ela foi feita, para que você veja se uma reação como Shield transformaria o acerto em erro. Se você usar a reação, Marinara verifica a mesma rolagem de novo e o registro diz se o ataque ainda acerta.

Os oponentes também podem reagir, por exemplo com um aparo. Uma anulação pode impedir a habilidade de um oponente antes de ela acontecer, seja quem for o alvo, enquanto o oponente estiver dentro do alcance da anulação. Um conjunto de regras pode dizer que uma anulação funciona só contra alguns tipos de habilidade, como magias. O que a habilidade impedida custou continua gasto, e ninguém pode reagir a uma anulação.

<a id="on-a-battlefield"></a>

## Em um campo de batalha

Um conjunto de regras pode definir a distância que uma casa do campo de batalha representa, em pés, passos ou na própria unidade. Quando ele faz isso, e a **Combat preference** (preferência de combate) do seu jogo é **Tactical** (tático), a luta acontece em um campo de batalha. Ele usa os mesmos tabuleiros gerados, o mesmo terreno e o mesmo posicionamento inicial das [batalhas Tactical](combat.md#tactical-battles-and-terrain) próprias do Marinara. Um conjunto de regras sem distância, ou um jogo definido como **Turn-based** (por turnos), luta sem posições, e qualquer um pode mirar em qualquer um.

No campo de batalha, os números do próprio conjunto de regras decidem tudo:

- A distância que você pode andar em um turno vem da regra de movimento do conjunto ou da velocidade da criatura.
- O alcance corpo a corpo e a distância de ataque à distância de uma arma vem das próprias linhas dela.
- A área de uma habilidade vira uma explosão, um cone ou uma linha de verdade, e uma parede bloqueia um disparo.
- Ficar atrás de algo acrescenta o que o conjunto de regras diz que a cobertura acrescenta.
- Sair do alcance de alguém permite que essa pessoa ataque você quando o conjunto de regras diz que esse ataque custa algo.
- O movimento usa oito direções, uma casa de cada vez, como nas grades de RPG de mesa. Não é o modelo de quatro direções das batalhas Tactical próprias do Marinara.

Como usar o tabuleiro:

1. Cada casa é um botão próprio. Use o ponteiro ou as setas do teclado. Cada casa diz o que é, quem está nela e quanto custa andar até ela.
2. Escolha **Move** (mover). As casas que você alcança se iluminam com o custo na unidade do conjunto de regras. O caminho é desenhado quando você passa o ponteiro sobre uma casa ou dá foco a ela. Uma casa âmbar indica que alguém atacaria você no caminho até ela, e os nomes dessas pessoas aparecem abaixo do tabuleiro.
3. Escolha algo que precisa de um alvo. Os alvos válidos se iluminam, e você pode clicar neles no tabuleiro ou na lista.
4. Para uma habilidade de área, mire em uma casa. As casas em que você pode mirar ficam iluminadas, e a casa sob o ponteiro mostra quem a habilidade atingiria, inclusive aliados.
5. Pressione <kbd>Esc</kbd> para cancelar uma escolha incompleta e devolver o foco do teclado ao menu.

Você pode gastar movimento antes e depois de uma ação. O menu volta com o que resta, e o painel mostra isso como **Movement** (movimento), na unidade do conjunto de regras.

Alguns conjuntos de regras cobram uma ação por caminhar. Seu turno então começa sem movimento, e cada casa diz o que custa, como "1 action". Um **Move** pode comprar a sua velocidade inteira várias vezes, e o registro diz quantas ações gastou. A distância que você comprou e não usou se perde quando você faz outra coisa que custa uma dessas ações, então use a distância comprada antes de golpear, ou caminhe por último.

Um conjunto de regras pode usar mais do campo de batalha: cobertura em graus até cobertura de três quartos, terreno mais alto que muda ataques e quedas, criaturas que voam, nadam, escalam ou escavam, **Hide** (esconder-se) e **Search** (procurar) no menu, e uma pausa que pergunta a um oponente se quer atacar quando alguém se afasta dele. Quais desses recursos uma luta usa depende do conjunto de regras. Um conjunto de regras também pode permitir que uma criatura se esprema por um espaço menor, cavalgue uma montaria ou arraste alguém que segura. Uma criatura voadora atravessa água e desníveis de qualquer altura, mas não uma parede.

## Guias relacionados

- [Game mode: jogar com um conjunto de regras](rulesets.md)
- [Game mode: combate](combat.md)
- [Game mode: dados e testes de perícia](dice-and-skill-checks.md)
- [Escrever conjuntos de regras de Game mode](../extending/writing-rulesets.md)
