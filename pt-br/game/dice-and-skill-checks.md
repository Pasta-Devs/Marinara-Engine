# Game mode: dados e testes de perícia

Use o botão de dados para rolar dados para o Game Master (GM, o mestre do jogo) no Game mode. Este guia também mostra como o GM conduz um teste de perícia contra uma Difficulty Class (DC, classe de dificuldade), o número que uma rolagem precisa alcançar ou superar.

## Rolar os dados

A barra de digitação de mensagens tem um botão de dados. A dica dele é **Roll dice** (rolar os dados).

1. Clique no botão de dados para abrir o menu rápido de dados.
2. Clique em uma opção pronta: d20, d6, 2d6, d10, d100, d4, d8 ou d12.
3. Um chip aparece na barra de digitação, assim: `🎲 d20`. A rolagem fica na fila e ainda não é enviada.
4. Envie a sua mensagem. Marinara rola e acrescenta o resultado ao final da mensagem como uma marcação, que o GM lê para narrar a cena em torno dela.

Para tirar uma rolagem da fila antes de enviar, clique em **Clear queued roll** (limpar a rolagem em espera) no chip.

Um único dado, sem bônus, fica assim:

```text
[dice: d20 = 14]
```

Com mais de um dado, ou com bônus, as parcelas também aparecem:

```text
[dice: 3d8+2 = 18 (4, 6, 6 +2)]
```

O GM também pode pedir uma rolagem na narração com `[dice: 3d8+2]`. Marinara fornece os números reais e mostra o mesmo cartão animado. Isso funciona em conexões só de texto, incluindo as assinaturas Claude e Grok. Quando o GM rola várias vezes em um turno, os cartões de dados aparecem um de cada vez. Feche um cartão para ver o próximo. Todas as rolagens ficam salvas no swipe ativo daquele turno e continuam em **Logs** (registros) depois de recarregar. Continuar um turno mantém as rolagens anteriores dele. Gerar novamente cria um conjunto novo para o novo swipe.

## Rolar dados personalizados

O menu de dados tem um campo de texto para uma rolagem personalizada na notação `NdM`: `N` dados com `M` lados cada, com um bônus ou uma penalidade opcional no final. O campo mostra o exemplo `3d8+2` (três dados de 8 lados, some 2).

1. Abra o menu de dados.
2. Digite a sua notação, por exemplo `2d6+1`.
3. Pressione <kbd>Enter</kbd> ou clique no botão de avião de papel. A rolagem entra na fila como um chip.

| Notação | Significado |
| --- | --- |
| `d20` | Um dado de 20 lados |
| `4d8-1` | Quatro dados de 8 lados, subtraia 1 |
| `4d6kh3` | Role quatro dados de 6 lados e mantenha os três maiores |
| `2d20kl1` | Mantenha o menor: uma rolagem com desvantagem |
| `4d6dl1+2` | Descarte o menor dado e some 2 |

`kh` e `kl` mantêm os dados maiores ou menores. `dh` e `dl` descartam esses dados. Todo dado rolado é registrado, e só os mantidos são somados.

Se não funcionou: um texto que não seja `NdM` ou um simples `dM`, opcionalmente seguido de `kh`, `kl`, `dh` ou `dl` e um número, falha com um erro que informa o formato esperado.

Você pode rolar no máximo 100 dados de uma vez, e cada dado pode ter no máximo 1000 lados. Uma rolagem simples acima disso é reduzida aos limites, e o cartão mostra a notação reduzida, então `500d6` aparece como `100d6` no cartão. Uma rolagem que mantém ou descarta dados acima dos limites, como `101d6kh3`, é recusada com um erro de valor fora da faixa, porque a redução mudaria quais dados são mantidos.

<a id="skill-checks"></a>

## Testes de perícia

Um teste de perícia põe à prova algo arriscado, como se esgueirar, notar uma pista ou convencer um NPC (personagem não jogável). Você não começa um teste. O GM pede o teste na narração, e Marinara o transforma em uma rolagem animada de d20 com uma faixa de resultado. A faixa mostra a perícia e o alvo, por exemplo **Stealth Check** com **DC 15**. Cada teste resolvido ganha a própria faixa, depois dos cartões de dados que estiverem na fila.

<a id="how-the-result-is-decided"></a>

### Como o resultado é decidido

O teste rola um d20 e soma dois modificadores:

- Um modificador de perícia, tirado do nível de perícia que o jogo acompanha para o seu personagem. Ele é 0 se o jogo ainda não tem um nível para aquela perícia.
- Um modificador de status, tirado do status no qual a perícia se baseia. Os status usados dependem do tipo de partida, como explicado abaixo.

Em uma partida compartilhada, cada teste lê os status do personagem que ele menciona.

<a id="mrpg-games"></a>

#### Partidas MRPG

Numa partida com classes **MRPG**, o que inclui toda partida nova, o modificador de status vem dos status MRPG do personagem, aqueles concedidos pela classe ativa dele (veja [Classes MRPG](mrpg-classes.md#what-the-stats-mean)). Os atributos Legacy que ainda estiverem num card atualizado não são usados. Cada perícia se baseia num status:

| Status | Perícias |
| --- | --- |
| Força | Athletics, Intimidation |
| Velocidade | Acrobatics, Stealth |
| Habilidade | Sleight of Hand, Investigation, Perception, Medicine, Survival, Animal Handling e qualquer perícia que não esteja listada aqui |
| Defesa | Endurance, Constitution |
| Magia | Arcana, History, Nature, Intelligence |
| Resistência | Insight, Religion, Wisdom |
| Sorte | Persuasion, Deception, Performance, Charisma |

O teste soma um quinto da parte desse status acima de 3, arredondado para baixo, de -1 a +5. Um status baixo (2 ou menos) tira 1 do resultado, e um status mediano não soma nada. O melhor status de um personagem novo soma cerca de +1, o melhor status no nível 10 soma +2, e os melhores status nos níveis mais altos somam +5. Como os status seguem a classe ativa, trocar de classe também muda esses bônus.

<a id="legacy-games"></a>

#### Partidas Legacy

Numa partida **Legacy**, o modificador vem do atributo que rege a perícia na ficha do personagem. Cada perícia é ligada a um atributo automaticamente: Stealth usa Dexterity, Perception usa Wisdom, Persuasion usa Charisma. Uma perícia que Marinara não reconhece usa Intelligence.

<a id="the-result"></a>

#### O resultado

Se o total alcançar ou superar a DC, o teste tem sucesso. Duas rolagens passam por cima da conta:

- Um 20 natural é um **CRITICAL SUCCESS** (sucesso crítico) e sempre passa.
- Um 1 natural é um **CRITICAL FAILURE** (falha crítica) e sempre falha.

A faixa mostra **CRITICAL SUCCESS**, **SUCCESS**, **FAILURE** ou **CRITICAL FAILURE**.

<a id="skill-checks-in-a-gentle-game"></a>

### Testes de perícia em um jogo Suave

Em um jogo com o estilo de história **Gentle** (Suave), o GM pede menos testes, e a rolagem em si funciona do mesmo jeito. Veja [O estilo de história Suave](story-settings.md#the-gentle-story-style).

- O GM só pede um teste quando a perícia ou a escolha do seu próprio personagem pode mudar o resultado.
- Ele nunca rola dados contra algo que o personagem não pode controlar ou que faz parte de quem ele é, como uma deficiência, uma condição crônica, o corpo ou a origem dele. A história mostra isso como parte do personagem, com as formas de adaptação que ele já usa.
- A gentileza, a confiança e o crescimento entre os personagens vêm do que eles fazem juntos, não de uma rolagem.
- Um teste que falha atrapalha a tentativa, não o personagem. A tentativa falha, demora mais, custa algo ou chama atenção. Uma **CRITICAL FAILURE** é uma complicação maior, não uma catástrofe.

### Vantagem e desvantagem

O GM pode pedir um teste com vantagem (rolar dois d20 e ficar com o maior) ou com desvantagem (ficar com o menor). A faixa mostra o modo ao lado da DC e marca o dado usado. Se o GM pedir as duas coisas ao mesmo tempo, Marinara não rola esse teste, porque não vai adivinhar qual modo usar, então nenhuma faixa aparece para ele.

### Rolar o seu próprio d20 antes

Coloque um `d20` na fila pelo menu de dados antes de o teste acontecer. O teste então usa o seu número em vez de rolar um dado novo. Os seus modificadores de perícia e de status continuam valendo.

Para saber como o GM termina um turno depois de uma rolagem, e quanto isso custa, veja [Como um turno com dados é narrado](#how-a-rolled-turn-is-narrated).

<a id="games-that-use-a-ruleset"></a>

### Partidas com um conjunto de regras

Em uma partida com um conjunto de regras, como 5e (SRD 5.1), os testes usam os dados, a escala de dificuldade e os modificadores da ficha do próprio conjunto e, em alguns conjuntos de regras, uma reserva de dados ou dados de símbolos. Veja [Testes com um conjunto de regras](rulesets.md#checks-on-a-ruleset).

## Referência

<a id="how-a-rolled-turn-is-narrated"></a>

### Como um turno com dados é narrado

Quando o GM pede um teste no texto, Marinara resolve os dados e tem três formas de concluir o desfecho. As três ficam em **Chat settings → Function calling** (configurações do chat → chamada de funções).

| Configuração | Padrão | O que acontece |
| --- | --- | --- |
| **Finish rolled turns in one request** (terminar turnos com dados em uma solicitação) | Ativada | Uma solicitação. O GM escreve o desfecho sem números e Marinara os preenche. Veja abaixo. |
| **Narrate dice outcomes immediately** (narrar os resultados dos dados imediatamente) | Ativada | Duas solicitações. O GM faz um rascunho, Marinara rola e depois mais uma solicitação reenvia o prompt com os resultados reais para que o GM conclua o desfecho no mesmo turno. Isso custa mais tokens de entrada e de saída. |
| As duas desativadas | | Os resultados reais ficam guardados para o próximo turno, sem solicitação extra. |

Com **Narrate dice outcomes immediately**, se a solicitação extra falhar, o turno mantém os resultados resolvidos no registro dele sem salvar um desfecho adivinhado ou parcial. Um aviso com o botão **Regenerate turn** (regenerar turno) continua no turno, mesmo depois de recarregar. Uma solicitação sem rolagens reais nunca aciona a solicitação extra.

Em uma conexão que tem suporte à ferramenta de dados, o GM pode, em vez disso, obter uma rolagem real durante a geração. O cartão de dados aparece assim que a ferramenta responde, e o teste concluído registra esse resultado sem rolar de novo.

<a id="finishing-a-rolled-turn-in-one-request"></a>

#### Terminar um turno com dados em uma só solicitação

Sem isso, um turno que rola dados custa duas solicitações. **Finish rolled turns in one request** elimina a segunda solicitação. A opção vem ativada por padrão. Desative-a em um chat para que esse chat reescreva cada turno com dados usando os números reais.

Isso funciona porque o GM termina de escrever antes de qualquer número ser rolado. Ele nunca vê uma rolagem antes de decidir o que acontece, então não pode direcionar o desfecho. Marinara rola depois e salva o próprio registro. Enquanto a opção está ativada, o GM escreve um teste de uma de três formas:

- **Dois desfechos.** O GM escreve o teste sem números e depois uma linha de sucesso e uma linha de falha. Marinara rola, mantém a linha que corresponde ao resultado e exclui a outra linha antes de você ler o turno.
- **Só um número.** Para dano, cura, ouro, duração, quantidade ou distância, o GM escreve um marcador como `[[roll: 2d6+3]]` no meio da frase, e Marinara coloca o número no lugar dele. Um marcador pode nomear um modificador da ficha, como em `[[roll: 1d8+STR]]`. Essa forma só é oferecida quando a sua partida tem uma ficha para consultar, e um nome que Marinara não consegue resolver é recusado, e não tratado como zero. Passe o ponteiro sobre um número vindo de um marcador para ver os dados dele. Cada um também aparece em **Logs** como uma linha de rolagem própria.
- **Três ou mais finais.** O GM pede o valor e para. Marinara rola e registra o valor, o turno termina sem o desfecho, e o GM narra o que o número significa no começo do próximo turno.

Se o GM não escrever o teste em nenhuma dessas formas, Marinara o trata como a terceira, para que nenhum teste fique sem resolução e nenhum resultado seja inventado.

- **Narrate dice outcomes immediately** não é usado enquanto esta opção está ativada. Continua visível, mas desativado, e o valor salvo dele é mantido para quando você desativar esta opção.
- Os turnos existentes não mudam. A opção só afeta os turnos gerados depois que você a ativar.
- Um turno ainda pode custar mais de uma solicitação em dois casos: **Enable tool use** está ativado e a ferramenta de dados está na sua lista de ferramentas (uma chamada de ferramenta custa uma rodada extra completa), ou um **Game tool provider** diferente de **Same as narrator** está definido (ele sempre faz uma solicitação de planejamento).
- Quando algo não pode ser rolado, um aviso curto substitui o número, nunca um valor inventado. **Logs** diz o que ficou de fora.
- Enquanto o turno é escrito, os marcadores e os blocos de ramificação ficam fora do texto em streaming, então você nunca vê um número mudar.

<a id="symbol-dice-by-name"></a>

### Dados de símbolos por nome

Em uma partida cujo conjunto de regras rola dados de símbolos (um conjunto de regras `symbol-pool`, como um sistema no estilo de Genesys), o campo personalizado também aceita esses dados por nome. Informe uma quantidade e o nome de um dado para cada tipo, por exemplo `2 ability 1 proficiency vs 2 difficulty`. Os nomes podem ser o ID ou o rótulo de um dado, sem diferenciar maiúsculas de minúsculas, separados por espaços, vírgulas, `+` ou `vs`. Uma rolagem pode indicar até 40 dados.

O cartão mostra cada dado com os símbolos da face, depois os símbolos que sobram após a anulação e se isso é um sucesso. A marcação da mensagem traz o mesmo, por exemplo `[dice: 2 ability vs 1 difficulty = 1 Success, 1 Advantage; success]`. A ferramenta de dados do GM também aceita esses nomes. A notação simples `NdM` continua funcionando em qualquer partida.

### Outros dados em um teste de perícia

O GM pode indicar outra notação, como `[skill_check: skill="Endurance" dc="12" dice="3d6+2"]`. Esses testes usam o modificador fixo da notação em vez dos modificadores de d20 da ficha e têm sucesso quando o total alcança a DC. As regras do 1 natural e do 20 natural só valem para o teste padrão de d20.

Uma reserva de sucessos precisa informar tanto o limiar por dado quanto o número de sucessos necessários: `[skill_check: skill="Intimidation" dc="4" dice="6d10" resolution="successes" threshold="6"]` rola seis d10, conta cada dado que mostra pelo menos 6 e tem sucesso com pelo menos quatro. Marinara não adivinha um limiar ausente nem implementa dados explosivos, botches ou outras regras especiais de reserva. Uma reserva sem um limiar válido fica sem resolução, e os números inventados são removidos.

Essa é a reserva que uma partida sem conjunto de regras recebe. Uma partida com um conjunto de regras baseado em reservas de dados é diferente: veja [Testes com um conjunto de regras](rulesets.md#checks-on-a-ruleset).

O atributo `dice=` de um teste só aceita a notação simples `NdM`. Pedidos como `4d6kh3`, `3d6!` ou `4dF` não são rolados: Marinara registra a notação sem suporte e remove os números inventados, e o teste fica sem resolução.

### Deixar o Game Master ver um dado de cada tamanho

**Let the Game Master see one die of each size** (deixar o Game Master ver um dado de cada tamanho) fica abaixo de **Finish rolled turns in one request**. Ela vem desativada por padrão. Ela ajuda em um caso que os testes às cegas não conseguem resolver: um número que precisa escolher entre três ou mais finais, como uma margem de sucesso ou uma tabela de localização de acerto. Sem essa configuração, esse teste encerra o turno e é narrado no turno seguinte.

Quando ativada, Marinara rola um dado de cada tamanho padrão antes do turno e mostra ao GM o próximo valor de cada um, para que ele possa escrever o que o número significa na mesma resposta.

> **Aviso:** O GM passa a ver o número antes de decidir o que testar e qual dificuldade dar ao teste. Ele pode escolher uma dificuldade que a próxima rolagem vai superar, ou evitar pedir um teste quando a próxima rolagem for baixa. Marinara não consegue dizer se uma dificuldade combina com a ficção, então não consegue detectar isso. Se uma sessão vai bem de forma suspeita, o GM pode estar escolhendo testes de acordo com as rolagens.

O que Marinara impõe sem depender da cooperação do GM:

- Marinara usa os valores em ordem e nunca usa o mesmo valor duas vezes.
- Todo número do registro é do Marinara. A rolagem, o modificador, o total e o resultado são recalculados a partir da fila e da sua ficha. Um número que não corresponde é substituído, e **Logs** avisa.
- A dificuldade fica entre 1 e 40. Uma partida com conjunto de regras pode ir até onde vai a escala de dificuldade do conjunto.
- Um swipe, uma regeneração ou uma continuação do mesmo turno usa os mesmos valores, então você não pode rolar de novo para conseguir um número melhor.
- **Values shown per size** (valores mostrados por tamanho) define quantos valores o GM vê por tamanho. O padrão é 1. As rolagens posteriores desse tamanho no mesmo turno não são vistas e são narradas no turno seguinte.
- **Rethrow after idle turns** (rolar novamente após turnos sem uso), com padrão 3, rola de novo um valor não usado depois desse número de turnos. Sem isso, um valor baixo poderia ficar na frente da fila pelo resto do chat. Defina 0 para desativar a nova rolagem.
- Se o GM pedir mais rolagens do que a fila contém, Marinara remove todos os números do teste, mantém a pergunta e faz o GM narrá-lo no turno seguinte. **Logs** diz em qual turno.

## Guias relacionados

- [Game mode: jogar com um conjunto de regras](rulesets.md)
- [Game mode: combate](combat.md)
- [Game mode: primeiros passos](getting-started.md)
- [Game mode: equipe e NPCs](party-and-npcs.md)
