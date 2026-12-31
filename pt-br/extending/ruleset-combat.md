# Combate de conjuntos de regras

Use esta página para decidir como seu conjunto de regras participa de uma luta: o bloco `battle` permite que o combate do Marinara use valores da ficha de personagem, e o bloco `combat` resolve a luta inteira pelas próprias regras do conjunto, com seu bestiário, tabuleiro, reações e disputas. Ela é para autores de conjuntos de regras. Antes de começar, leia [Escrever conjuntos de regras de Game mode](writing-rulesets.md).

Se seu conjunto de regras precisar de algo que o Engine ainda não faz, [abra uma issue](https://github.com/Pasta-Devs/Marinara-Engine/issues/new/choose) no repositório do Marinara Engine e diga do que suas regras precisam.

Seções desta página:

- [Batalhas: emprestar a ficha ao combate do Marinara](#battles-lending-the-sheet-to-marinaras-combat)
  - [O que uma batalha lê da ficha e grava de volta](#what-a-battle-reads-from-the-sheet-and-writes-back)
  - [Como uma entrada vira habilidade](#how-an-entry-becomes-a-skill)
- [Combate: uma luta resolvida pelas suas próprias regras](#combat-a-fight-your-own-rules-resolve)
  - [O que o combate faz com seu bloco no servidor](#what-a-fight-does-with-your-block-on-the-server)
  - [Na tela](#on-screen)
- [Todas as chaves](#every-key)
  - [Ações e condições](#actions-and-conditions)
  - [Dano e números que uma condição altera](#damage-and-numbers-a-condition-changes)
  - [Níveis que contam como condições](#levels-that-count-as-conditions)
  - [Disputas, morte, dano e ameaça](#contests-dying-damage-and-threat)
  - [Chaves explicadas em outras seções](#keys-explained-elsewhere)
- [Ataques e dano](#attacks-and-damage)
  - [O que um combate lê de `mechanics`](#what-a-fight-reads-from-mechanics)
- [Como as rolagens são resolvidas](#how-rolls-are-resolved)
  - [Quatro graus de sucesso](#four-degrees-of-success)
  - [Uma luta em reservas de dados: `dice-pool`](#a-fight-thrown-in-pools-dice-pool)
  - [Uma luta com dados de símbolos: `symbol-pool`](#a-fight-thrown-in-symbol-dice-symbol-pool)
- [Salvaguardas, condições e morte](#saves-conditions-and-dying)
  - [Salvaguardas contra condições, dano ou magia](#saves-against-conditions-damage-or-magic)
  - [Condições com valor](#conditions-with-a-value)
  - [Morrer com um só contador](#dying-as-one-counter)
- [Turnos, ações e disputas](#turns-actions-and-contests)
  - [Ataques posteriores e ações que custam mais](#later-attacks-and-actions-that-cost-more)
  - [Disputas: agarrar, empurrar, se soltar](#contests-grabbing-shoving-breaking-free)
- [Criaturas e oponentes](#creatures-and-opponents)
  - [Criaturas: um bestiário que o combate lê](#creatures-a-bestiary-a-fight-reads)
- [Posições: um combate no tabuleiro](#positions-a-fight-on-a-board)
  - [Movimento e caminhadas que custam uma ação](#movement-and-walking-that-costs-an-action)
  - [Outras formas de se mover e voar](#other-ways-of-moving-and-flying)
  - [Alcance corpo a corpo, alcance à distância e áreas](#reach-range-and-areas)
  - [Linha de visão, cobertura e altura](#line-of-sight-cover-and-height)
  - [Golpes contra quem se afasta](#strikes-at-somebody-walking-away)
  - [O que um oponente faz com um tabuleiro](#what-an-opponent-does-with-a-board)
- [Janelas: manter o combate aberto](#windows-holding-the-fight-open)
  - [Dizer por qual momento uma entrada espera](#saying-which-moment-an-entry-waits-for)
  - [Responder a uma magia ou só a alguns golpes](#answering-one-spell-or-only-some-blows)
  - [Quedas, aliados, alvos e inícios de turno](#falls-allies-targets-and-turn-starts)
- [Ainda não](#not-yet)

<a id="battles-lending-the-sheet-to-marinaras-combat"></a>
## Batalhas: emprestar a ficha ao combate do Marinara

Por padrão, uma batalha não lê a ficha de personagem. Cria os combatentes como sempre, e a luta não altera os pontos de vida na ficha de um personagem.

O bloco opcional `battle` muda isso. A luta lê números da ficha e grava o resultado de volta nela. **Ele não faz o combate seguir suas regras.** Marinara continua fazendo os cálculos dos dados e decidindo quem acerta quem e quanto dano causa. Por isso, a luta copia a saúde como proporção do máximo, não como o número da sua ficha: um personagem com metade da saúde na ficha começa a luta com metade da barra de saúde que Marinara criou para ele. Uma reserva de 9 pontos de saúde da ficha nunca é usada diretamente numa luta em que um golpe causa 12 de dano.

```json
"battle": {
  "health": { "pool": "grit" },
  "energy": { "pool": "luck" },
  "skills": [{ "list": "knacks" }]
}
```

- `health`: obrigatório. Reserva viva que representa pontos de vida na luta. Precisa pertencer a `sheet.live.pools`, não ser uma lista cujas linhas são reservas. Uma trilha de saúde se escreve `{ "track": "harm" }`, como no bloco `combat`.
- `energy`: opcional. Reserva que a luta pode gastar e que vira a barra MP. Precisa ser diferente de `health`, pois a luta não pode gastar pontos de vida para pagar por habilidades.
- `slots`: opcional. Reservas gastas uma unidade por vez, cada uma com `level` de 1 a 9: `[{ "pool": "slots_1", "level": 1 }]`. Cada nível e reserva são usados uma única vez.
- `skills`: opcional, até oito. Listas da ficha cujas linhas viram habilidades de combate do personagem. Só contam linhas dos seus catálogos cuja entrada tenha um bloco `mechanics`, porque uma linha digitada à mão não tem números que a luta possa usar. `onlyWhen` nomeia uma coluna booleana que deve estar ativa na linha, como uma magia preparada. `alwaysWhen` nomeia uma coluna e um valor que incluem a linha mesmo assim, como magias lançadas sem preparação. `alwaysWhen` é uma exceção a `onlyWhen`, então é recusado se `onlyWhen` estiver ausente.

<a id="what-is-carried-in-and-what-is-carried-out"></a>
<a id="what-a-battle-reads-from-the-sheet-and-writes-back"></a>
### O que uma batalha lê da ficha e grava de volta

**Na entrada**, para cada membro do grupo cuja ficha a partida possui: a proporção da reserva de saúde em relação ao máximo define quanto da barra de saúde do combatente está preenchido no início; energia vira MP; cada reserva de espaços vira espaços daquele nível; linhas marcadas viram habilidades. Pontos de vida máximos, ataque, defesa, velocidade e nível continuam sendo números do Marinara. Um personagem com 0 na reserva de saúde começa a luta caído; acima de 0, sempre começa com pelo menos 1 ponto de vida, para que o arredondamento de uma proporção pequena não derrube ninguém.

**Na saída**, depois de terminar a luta: o Engine converte a proporção restante da barra de saúde do combatente em pontos da reserva de saúde e aplica a diferença desde o início da luta como dano ou cura. Energia e espaços são quantidades, não proporções, e são gravados de volta sem conversão. Cada mudança segue as mesmas regras dos botões da ficha; uma mudança que a ficha recusa é ignorada e informada, não forçada. Se os pontos de vida de um combatente não mudaram durante a luta, o Engine não grava mudança de saúde, para que a conversão entre as duas escalas nunca altere a ficha por conta própria.

**Em nenhuma direção**: rolagens de ataque, salvaguardas, concentração e o efeito extra de pagar um custo maior. O bloco `mechanics` pode declarar esses elementos para um sistema de combate que os leia. Um bloco `battle` não os aplica, e seu conjunto de regras não deve afirmar que aplica.

Uma batalha abandonada não grava nada de volta. Se você excluir a mensagem que a iniciou ou ela nunca terminar, a ficha não muda.

<a id="how-an-entry-becomes-a-skill"></a>
### Como uma entrada vira habilidade

O bloco `mechanics` é lido assim:

- `kind` vira o tipo da habilidade. Entradas `utility` e `rider` e as marcadas `reaction` são omitidas, pois o combate do Marinara não tem suporte a elas.
- `amount` define a força como multiplicador do ataque do combatente, não como número de dano. Dados maiores nunca produzem uma habilidade mais fraca; o multiplicador fica na faixa das habilidades geradas.
- `range` e `area.size` são divididos por `units.distance.perCell` do catálogo para obter células da grade, nunca arredondando para zero. Uma explosão usa o raio, um cone ou uma `box` a metade do tamanho, e uma linha ou uma `wall` uma célula. Um `attack` ou um `debuff` com área atinge todos os inimigos cobertos, um `heal` ou um `buff` com área continua com um único alvo, e `friendlyFire` é respeitado.
- `damageType` vira o elemento. `targets` não é transferido: Marinara decide os alvos de curas, melhorias e ataques pelo tipo da habilidade.
- Um `cost` de energia vira custo MP; vários são somados. Um `cost` de exatamente um espaço gasta um daquele nível. Marinara cobra uma quantidade de energia ou um espaço, nunca ambos: omite entradas com dois espaços, espaços de dois níveis ou espaço mais energia. Também omite custos em outras reservas, como saúde ou recurso de classe, para não concedê-los de graça.
- `buff` e `debuff` viram os efeitos próprios do Marinara. A luta não aplica outros efeitos descritos no texto da entrada, como remover uma condição da ficha. Omita `mechanics` se o efeito só fizer sentido fora da batalha.

`coverage.combat` continua separado e mantém seu significado: ative apenas quando as batalhas seguem as regras do seu sistema.

<a id="combat-a-fight-your-own-rules-resolve"></a>
## Combate: uma luta resolvida pelas suas próprias regras

Com o bloco `battle` acima, a luta usa números da ficha, mas Marinara continua fazendo os cálculos. O bloco opcional `combat` funciona de outra forma: define como suas regras RESOLVEM a luta. Ele define os parâmetros de um tipo de combate fornecido pelo Engine, assim como `resolution` define os parâmetros de um tipo de teste, e você escolhe todos os nomes nele. Há três tipos: `attack-vs-defense`, em que os dados são somados e comparados com um número, `dice-pool`, em que a luta rola as próprias reservas do seu conjunto `dice-pool` e conta sucessos (veja Uma luta em reservas de dados, abaixo), e `symbol-pool`, em que a luta rola os dados narrativos do seu conjunto `symbol-pool` e gasta o que sobra (veja Uma luta com dados de símbolos, abaixo).

**Uma partida cujo conjunto declara `combat` resolve as lutas conforme esse bloco.** Os números do grupo vêm das fichas, os oponentes do bestiário ou da escala de ameaça, e cada turno é resolvido pelos seus dados. Tudo que um personagem gasta ou perde é gravado na ficha imediatamente: fechar a aba no meio não perde nada. A tela usa seus termos: ataques e habilidades no menu, orçamentos, condições e registro com os cálculos reais. Os recursos que ainda não têm suporte estão listados em Ainda não.

```json
"combat": {
  "kind": "attack-vs-defense",
  "health": { "pool": "grit" },
  "defense": { "derived": "guard" },
  "initiative": { "dice": { "count": 2, "sides": 6 }, "modifier": { "abilityMod": "wits" } },
  "attackRoll": { "dice": { "count": 2, "sides": 6 } },
  "economy": { "budgets": [{ "id": "act", "label": "Action", "per": "turn", "count": 1 }] },
  "attacks": [
    {
      "list": "gear",
      "budget": "act",
      "name": "name",
      "toHit": { "ability": { "column": "swing" } },
      "damage": { "dice": { "column": "damage" }, "ability": { "column": "swing" }, "type": { "column": "harm" } }
    }
  ],
  "abilities": [{ "list": "knacks", "budget": "act" }],
  "standard": ["dodge", "help"],
  "conditions": [
    { "condition": "shaken", "effects": ["own-attacks-disadvantage", "ends-on-damage"] },
    { "condition": "pinned", "effects": ["cannot-act", "speed-zero"] }
  ]
}
```

Essa é uma cópia reduzida do bloco de Ember Roads: o bloco completo em [`ember-roads.json`](https://github.com/Pasta-Devs/Marinara-Engine/blob/staging/docs/examples/rulesets/ember-roads.json) também tem `distance`, movimento, alcance, uma condição `wounded`, níveis, testes, disputas e uma escala de ameaça. A cópia de 5e usada pelo Engine para testes usa as mesmas chaves para d20:

```json
"combat": {
  "kind": "attack-vs-defense",
  "health": { "pool": "hp" },
  "defense": { "field": "ac" },
  "initiative": { "dice": { "count": 1, "sides": 20 }, "modifier": { "derived": "initiative" } },
  "attackRoll": {
    "dice": { "count": 1, "sides": 20 },
    "advantage": true,
    "naturals": { "max": "critical", "min": "miss" },
    "critical": "double-dice"
  },
  "economy": {
    "budgets": [
      { "id": "action", "label": "Action", "per": "turn", "count": 1 },
      { "id": "bonus", "label": "Bonus action", "per": "turn", "count": 1 },
      { "id": "reaction", "label": "Reaction", "per": "turn", "count": 1 }
    ],
    "movement": { "field": "speed" }
  },
  "abilities": [
    {
      "list": "spells",
      "onlyWhen": "prepared",
      "alwaysWhen": { "column": "level", "equals": 0 },
      "budget": "action",
      "toHit": { "derived": "spell_attack" },
      "saveDifficulty": { "derived": "spell_save_dc" }
    }
  ],
  "concentration": { "text": "concentration", "save": "con_save", "floor": 10, "fromDamage": 0.5 }
}
```

<a id="what-a-fight-does-with-your-block-on-the-server"></a>
### O que o combate faz com seu bloco no servidor

Uma partida cujo conjunto de regras declara `combat` recebe um combate resolvido por ele, na mesma batalha salva que o Engine sempre usou:

- **Quem participa.** O Game Master diz quem está lutando; o Engine lê os números de cada membro do grupo em sua própria ficha. Um membro sem ficha para seu conjunto de regras é recusado pelo nome, em vez de receber números que você não escreveu.
- **De onde vêm os números de um oponente**, nesta ordem: a criatura nomeada pelo Game Master no bestiário; depois uma cujo rótulo corresponda ao nome do oponente; depois um bloco de estatísticas proposto pelo Game Master para esse combate, ajustado à sua escala de ameaça; por último, uma criatura simples construída com os números do patamar de ameaça. Cada alternativa e cada ajuste são registrados em palavras simples para que o combate possa explicar o que fez. Se não houver entrada de bestiário, proposta nem escala de ameaça, o Engine recusa o combate em vez de inventar um oponente.
- **Suas fichas são o registro.** Após cada ação aceita, o Engine grava na ficha a saúde, as reservas, as condições, a concentração e os contadores da sua regra de morte, seguindo as regras da própria ficha. Assim, recarregar no meio do combate mostra exatamente o estado atual, e não há um total separado ao final da batalha que possa discordar da ficha.
- **O menu define o que é permitido.** Todo combatente, seja jogador ou oponente, escolhe um identificador no mesmo menu produzido pelo seu bloco. Um oponente controlado pelo Engine escolhe nele com as táticas do próprio Engine; um controlado pelo Game Master é instruído a escolher um identificador desse mesmo menu, vendo seus números sem jamais saber o que os dados vão rolar.
- **Seus dados.** Cada combate armazena sua própria semente aleatória e posição; portanto, um combate carregado do disco continua com as mesmas rolagens de dados que teria.

<a id="on-screen"></a>
### Na tela

O combate aparece na tela de batalha com seus nomes. O menu contém seus ataques, suas habilidades, suas disputas e as ações padrão que você listou, cada uma informando o que gasta dos seus orçamentos e reservas. São mostrados a ordem dos turnos, a rodada, cada condição nomeada com suas rodadas restantes, os pontos temporários, a concentração e os dois contadores da sua regra de morte. Uma regra de morte com `kind: "value"` aparece como um único contador desenhado em pontos, com ferido e condenado ao lado quando passam de 0. O registro diz cada teste: "Mira's recovery check: 15 against 12, success. Dying 2 to 1." O resumo do combate para o Game Master traz morrendo, ferido e condenado em números. O registro mostra os cálculos reais com seus nomes: "Juno attacks Rust jackal with Road axe: 8 (5 + 3) + 3 = 11 against Guard 6, a hit." Cada ação aceita é gravada na ficha imediatamente; assim, recarregar no meio do combate mostra os números corretos. Depois do combate, o Game Master é instruído a não alterar esses números novamente.

Um combate com posições aparece num tabuleiro em vez da visualização de retratos. Veja Posições para saber como o jogador usa o tabuleiro. Toda distância nele, no menu e no registro, é expressa na SUA unidade: "Juno moves to 4, 6 for 6 paces and has 2 paces left."

<a id="every-key"></a>
## Todas as chaves

Estas são todas as chaves do bloco `combat`, com o que cada uma aceita e faz.

- `kind`: `"attack-vs-defense"` (um lado rola dados contra a defesa do outro; acertar causa dano), `"dice-pool"` (veja Uma luta em reservas de dados) ou `"symbol-pool"` (veja Uma luta com dados de símbolos). Cada chave abaixo significa o mesmo nos três tipos, e cada tipo lê os números do seu próprio jeito.
- `health`: obrigatório. O que o dano numa luta reduz: `{ "pool": "grit" }`, uma reserva que o dano reduz (o dano consome primeiro os pontos temporários da reserva, se houver); ou `{ "track": "harm" }`, uma trilha de ferimentos que recebe MARCAS. Uma trilha de ferimentos exige `damageKinds` ao lado. Ou `{ "track": "wounds" }`, que nomeia uma trilha simples (sem `levels` nem `boxes`) que se PREENCHE de `min` até `max` (Capability API 1.383): o dano soma os pontos, uma cura os retira, e um personagem cuja trilha está em `max` fica fora da luta, como um personagem cuja reserva está em 0. Wounds de Genesys é uma delas, com Wound Threshold como `max`; um sistema em que você só cai DEPOIS do limiar define `max` como um a mais que ele. Uma trilha de saúde simples começa em `default` (não em `startFrom`), não pode começar em `max` e não aceita `damageKinds`. Um `max` calculado pela ficha é próprio de cada personagem, como o máximo de uma reserva. Nenhuma trilha concede pontos temporários.
- `defense`: obrigatório, referência de valor. Um campo digitado pelo jogador ou um valor derivado calculado.
- `initiative`: obrigatório. Dados rolados uma vez no início e referência opcional de modificador. Empates favorecem o maior modificador e depois a ordem de preparação da luta. `"each": "round"` rola de novo a iniciativa de todos no início de cada nova rodada, com o modificador como estiver naquele momento (então um modificador que lê uma trilha de ferimentos fica menor depois que o personagem se fere), e a rodada começa por quem estiver primeiro na nova ordem. Capability API 1.47. Uma luta `dice-pool` pode rolá-la como reserva: `pool` (uma referência de valor) é quantos dados, e os sucessos deles mais `plus` são o número, sem `dice` nem `modifier` ao lado. `resource`, que exige `pool`, mantém esse número e deixa os ataques movê-lo (veja "Iniciativa que os ataques movem", abaixo). Capability API 1.48.
- `attackRoll`: obrigatório em `attack-vs-defense` e recusado em `dice-pool` e `symbol-pool`, que rolam as reservas do seu `resolution`. Define dados, se rola duas vezes e mantém uma (`advantage`), efeitos das faces extremas de um dado (`naturals.max`: `critical`, `hit` ou `none`; `naturals.min`: `miss` ou `none`) e efeito do crítico (`critical`: `double-dice` rola novamente os dados de dano; `max-dice` adiciona uma vez suas faces máximas; `double-total` causa o dobro do total rolado; `none` é um acerto comum; veja [Quatro graus de sucesso](#four-degrees-of-success)). Faces especiais exigem um único dado, como nos testes. Salvaguardas durante a luta usam esses mesmos dados. `criticalFrom` amplia a face crítica: um valor lido da ficha do atacante que é a menor face natural que conta como crítico, como `{ "field": "critical_from" }` para um Champion de 5e cuja ficha diz 19. Ele não pode ultrapassar a face máxima do dado, um valor abaixo de 2 significa nenhuma faixa (só a face máxima é um crítico, como para um personagem cujo campo ficou em 0), e exige um único dado com `naturals.max` definido como `critical`. Capability API 1.81. `outcomes: "resolution"` faz ataques e salvaguardas lerem as suas faixas de resultado (veja [Quatro graus de sucesso](#four-degrees-of-success)). `multipleAttack` (Capability API 1.856) aplica uma penalidade a cada ataque depois do primeiro de um turno: `steps` lista as penalidades, de -100 a 0, até seis delas, e a última se repete. `[-5, -10]` é nenhuma penalidade no primeiro ataque, -5 no segundo e -10 no terceiro e em todos os seguintes. `lighter` traz os passos para os ataques marcados como `lighter`, e seu `column` opcional nomeia uma coluna de sim ou não que marca as linhas das suas listas `attacks`. Uma luta dice-pool ou symbol-pool recusa `multipleAttack`, porque a penalidade só funciona numa rolagem somada. Veja [Ataques posteriores e ações que custam mais](#later-attacks-and-actions-that-cost-more).
- `economy`: obrigatório. `budgets` lista o que está disponível para gastar num turno. Cada orçamento tem ID, rótulo, `per` (`turn` recarrega no início do turno do portador; `round`, no início da rodada) e `count`. O PRIMEIRO orçamento é o principal, gasto por ações padrão. `movement` é uma referência de valor opcional: a distância que um combatente pode andar num turno, na sua unidade. Só lutas em tabuleiro a usam (veja Posições). `movementCosts` (Capability API 1.864) faz a caminhada custar um orçamento, veja **Caminhada que custa uma ação** em [Posições](#positions-a-fight-on-a-board).
- `attacks`: opcional. Listas da ficha cujas linhas são armas. `name` é a coluna de nome; `damage.dice`, a de dados; `toHit.ability`, `toHit.proficiency`, `toHit.bonus`, `damage.ability`, `damage.bonus` e `damage.type` nomeiam colunas da mesma lista. Uma coluna `ability` é um `enum` com um ID de atributo; outros valores não acrescentam nada. `proficiency` é `boolean`: ativar adiciona o bônus de proficiência. Uma linha sem dados legíveis não é um ataque, então uma corda na mesma lista é só corda. `toHit.skill` nomeia uma coluna `enum` com um dos seus IDs de perícia: a linha soma o mesmo bônus de um teste daquela perícia. Se a linha nomeia seu próprio `ability`, esse atributo substitui o da perícia, como `with=` faz num teste (Capability API 1.47). `abilityChoices` mapeia um valor da coluna de atributo da linha para dois ou mais dos seus IDs de atributo (Capability API 1.793): uma linha com esse valor ataca com o atributo que mais soma para acertar e usa o mesmo atributo para o dano. Ele existe para representar a propriedade Finesse do SRD 5.1, escrita como `{ "finesse": ["str", "dex"] }`, com `finesse` entre os valores da coluna. O valor é recusado quando ele próprio é um atributo, nomeia um atributo que a ficha não tem ou não é oferecido por uma coluna de atributo. `toHit.sheetBonus` (Capability API 1.800) soma um número lido da ficha para acertar: `value` é qualquer referência de valor, e `when: { "column": ..., "equals": ... }` o restringe às linhas cuja coluna contém esse valor. Archery do SRD 5.1, "+2 de bônus nas rolagens de ataque que você faz com armas à distância", lê o `listSum` de uma coluna de habilidades nas linhas cujo `reach` é 0, então uma adaga arremessada não recebe esse bônus. `strikes` é uma referência de valor opcional que define quantos ataques você recebe cada vez que gasta o orçamento dessa lista. Escolher uma linha sem ataques disponíveis gasta o orçamento e deixa os restantes disponíveis. Enquanto houver ataques disponíveis, todas as linhas que declaram `strikes` não custam orçamento, então você pode usar outra arma, escolher outro alvo e andar entre os ataques. `strikesCappedBy` nomeia uma coluna booleana que limita a própria linha a um único ataque, independentemente de quantos a lista concede: serve para armas que disparam uma vez por turno, como a propriedade Loading do SRD 5.1. Não faz sentido, e é recusado, numa lista que já compra um ataque por gasto. Os ataques disponíveis pertencem ao COMBATENTE, não a uma lista: duas listas com `strikes` compartilham a mesma quantidade, qualquer que seja a linha usada. Os ataques não usados são removidos ao terminar o turno. Uma lista sem `strikes` concede um ataque por gasto, como todo combate fazia antes dessa chave existir.

  ```json
  {
    "list": "attacks",
    "budget": "action",
    "name": "name",
    "strikes": { "field": "attacks_per_action" },
    "damage": { "dice": { "column": "damage" } }
  }
  ```

<a id="actions-and-conditions"></a>
### Ações e condições

- `abilities`: opcional. Listas cujas linhas marcadas por catálogo são habilidades, filtradas como `battle.skills` com `onlyWhen` e `alwaysWhen`. Cada habilidade faz o que o `mechanics` da própria entrada diz. O bloco define o `budget` padrão, o `toHit` adicionado quando rola para acertar e a `saveDifficulty` das salvaguardas. Uma entrada que pede salvaguarda, própria ou para terminar uma condição aplicada, é recusada se a lista não tiver `saveDifficulty`: uma salvaguarda sem dificuldade sempre passaria. Com a Capability API 1.108, `byColumn: { "column": "class", "values": { "cleric": { "toHit": { "derived": "spell_attack_cleric" }, "saveDifficulty": { "derived": "spell_dc_cleric" } }, "wizard": { "toHit": { "derived": "spell_attack_wizard" }, "saveDifficulty": { "derived": "spell_dc_wizard" } } }` escolhe as referências pela classe de uma linha. Um clérigo 3 / mago 2 pode derivar o ataque do clérigo da proficiência mais Wisdom, e a CD de 8 mais esse ataque, e os do mago a partir de Intelligence. A coluna precisa existir na lista da fonte, e `values` comporta de 1 a 20 entradas. Cada entrada pode substituir qualquer uma das referências; uma referência omitida, um valor de coluna ausente ou um valor não listado mantém a referência própria da fonte. O combate, o resumo de linhas da ficha e o resumo do Game Master leem os mesmos números por linha. Tanto `stamp` quanto `byColumn` exigem schemaVersion 2 e capabilityApi 1.108 ou mais recente. `actions` (Capability API 1.856) é `{ "column": "beats" }`: quanto do seu orçamento gasta um uso de uma linha, lido de uma coluna numérica da mesma lista. Conta um número inteiro de 1 a 10. Um campo em branco, um 0 ou qualquer outra coisa é lido como 1. O `mechanics.actions` da própria entrada vem primeiro. Veja [Ataques posteriores e ações que custam mais](#later-attacks-and-actions-that-cost-more). `invented: false` (Capability API 1.874): um oponente que o Game Master inventa não recebe nada desta lista, seja chefe ou não; por exemplo, as magias de um pacote 2e. A ficha de uma criatura de bestiário ainda recebe a lista, assim como a do grupo. Só `false` é aceito; omita a chave para que oponentes inventados possam ter a lista.
- `standard`: opcional, lista fechada `dash`, `disengage`, `disarm`, `dodge`, `help`, `hide`, `ready`, `search`. `dodge` (ataques recebidos rolam duas vezes e mantêm o pior) e `help` (próximo ataque do aliado rola duas vezes e mantém o melhor) sempre são resolvidos. `dash` (outra cota completa de movimento) e `disengage` (ninguém ataca por você se afastar neste turno) são resolvidos no tabuleiro e apenas registrados fora dele. `hide` só marca quem a usa como escondido, a menos que `combat.hiding` faça dela uma rolagem de verdade (Capability API 1.287). `ready` só marca quem a usa como preparado e não guarda nenhuma ação, a menos que `combat.readying` esteja definido (Capability API 1.288); [Ready](ruleset-mechanics.md) descreve as duas. `search` procura quem estiver escondido e precisa de `combat.hiding`, e `disarm` desarma uma armadilha cuja zona permita isso (veja [Zonas em etapas, glifos e armadilhas](ruleset-mechanics.md#zones-in-stages-glyphs-and-traps)).
- `standardCosts`: opcional (Capability API 1.856). Quanto uma ação padrão gasta do primeiro orçamento quando é mais de um: `{ "ready": 2 }` faz Ready custar dois. Cada preço é um número inteiro de 1 a 10, e cada ação nomeada precisa estar na sua lista `standard`. Uma ação padrão que uma entrada concede em outro orçamento ainda custa um desse orçamento.
- `standardEffects`: opcional. Adiciona efeitos extras a uma ação padrão. Hoje só `dodge` e `help` têm suporte a isso. `{ "dodge": { "saves": ["dex_save"] } }` informa quais salvaguardas rolam duas vezes e mantêm a melhor enquanto durar. Nomeie só salvaguardas declaradas e apenas se `standard` incluir `dodge`. Sem isso, esquivar continua dificultando acertos e nada mais. `{ "help": { "beside": true } }` (Capability API 1.771) oferece Help (ajudar) só ao lado de um oponente, e a ajuda só vale contra um oponente que estava ao lado de quem ajudou; exige `help` na lista `standard`.
- `conditions`: opcional. Define o que cada um dos SEUS IDs de condições faz na luta. A luta usa as condições da ficha, então um personagem envenenado continua assim depois da luta. Lista fechada: `own-attacks-advantage`, `own-attacks-disadvantage`, `attacks-against-advantage`, `attacks-against-disadvantage`, `attacks-against-adjacent-advantage`, `attacks-against-far-disadvantage`, `attacks-from-adjacent-critical`, `cannot-act`, `cannot-react`, `speed-zero`, `half-move-to-stand`, `ends-on-damage`, `own-saves-advantage`, `own-saves-disadvantage`, `own-checks-advantage`, `own-checks-disadvantage`, `resist-all`, `cannot-target-source`, `cannot-target-source-side` (1.278), `cannot-approach-source`, `cannot-heal` (1.191), `cannot-heal-nonmagical` (1.261), `attacks-against-no-advantage` (1.417), `cannot-harm` (1.457) e `criticals-against-normal` (1.510). [Mecânicas de entradas de conjuntos de regras](ruleset-mechanics.md) explica as cinco últimas. `failsSaves` nomeia salvaguardas que falham sem rolar. Os seis efeitos que precisam de distância ou movimento (`attacks-against-adjacent-advantage`, `attacks-against-far-disadvantage`, `attacks-from-adjacent-critical`, `speed-zero`, `half-move-to-stand`, `cannot-approach-source`) só atuam no tabuleiro; veja Posições. Um combatente com `cannot-react` nunca é consultado sobre atacar alguém que se afasta. Uma condição também pode ter as seguintes chaves:
  - `modifiers`: os números que a condição altera enquanto vale. Veja Números que uma condição altera, abaixo.
  - `saves`: salvaguardas a que se referem os dois efeitos de salvaguarda e qualquer modificador de salvaguardas. Se você a omitir, eles se aplicam a todas as salvaguardas. `saves` é recusado se a condição não tiver um efeito nem um modificador de salvaguarda.
  - `skills`: perícias a que se referem os dois efeitos de teste e qualquer modificador de testes sem suas próprias `skills`. Se você a omitir, eles se aplicam a todas as perícias. `skills` é recusado se a condição não tiver um efeito nem um modificador de teste. As disputas de uma luta rolam os próprios testes da luta, não perícias, então um efeito restrito a perícias nunca se aplica a uma disputa; um teste fora de uma luta com uma dessas perícias o lê (veja [Testes fora de uma luta](ruleset-items.md#checks-outside-a-fight)). Capability API 1.53.
  - `whileSourceInSight`: o que só vale enquanto quem aplicou a condição estiver visível para o portador. `true` se aplica à condição inteira; uma lista dos efeitos da condição se aplica só a eles, e os demais continuam valendo, como medo que impede aproximação mesmo sem ver a origem. Efeitos ausentes da condição são recusados. Sem tabuleiro, não há linha de visão para bloquear, então tudo vale igualmente.
  - `endsWhenSourceDown`: a condição termina quando quem a aplicou cai.
  - Sentidos (Capability API 1.127): o `lacks` de uma condição nomeia sentidos que quem a porta não tem, e o `mechanics.needs` de uma entrada de catálogo ou o `needs` de uma ação de criatura nomeia sentidos que um alvo precisa ter para que ela funcione nele. Para o Deafened de 5e, escreva `"lacks": ["hearing"]`; para Command, escreva `"needs": ["hearing"]` nas mecânicas dela. Um alvo surdo fica fora do menu de alvos de Command. Um efeito de área ou de vários alvos que precisa de audição pula esse alvo por completo: sem salvaguarda, dano nem condições. Quando Deafened termina, o alvo volta a ser válido. Cada lista tem de um a quatro IDs de sentido únicos, nas palavras do próprio conjunto; o Engine não conhece nenhum nome de sentido.
  - Utilizável só enquanto a ficha permitir (Capability API 1.166): o `mechanics.usableWhen` de uma entrada de catálogo é `{ "value": <value reference>, "atLeast": n, "atMost": n }` (um limite ou os dois). Numa luta, a entrada só é oferecida, no turno de quem a tem ou numa janela de reação, enquanto o valor lido da ficha, do estado vivo e dos itens de quem a tem estiver dentro dos limites; ele é lido toda vez que o menu é montado. A Protection de 5e exige um escudo na mão: `"usableWhen": { "value": { "itemStat": { "from": "worn", "pick": "count", "category": "shield" } }, "atLeast": 1 }`. O "no heavy armor" de Rage é o mesmo com `"atMost": 0` na contagem de armaduras pesadas. Uma criatura escrita como bloco de estatísticas não tem ficha, então esse limite não se aplica a ela.
  - Condições aplicadas só enquanto a ficha de quem as aplica permitir (Capability API 1.167): uma entrada de `applies` nas mecânicas de uma entrada de catálogo ou no uso de um item pode ter `"when"`, no mesmo formato de `usableWhen`. O valor é lido da ficha, do estado vivo e dos itens de quem a aplica, no momento em que ela seria imposta, e uma entrada fora dos limites é pulada; as outras ainda se aplicam. O Rage de 5e aplica `raging` e uma de três condições de dano dentro do limite de quatro entradas: `{ "condition": "raging_damage_2", "duration": { "rounds": 10 }, "when": { "value": { "derived": "barbarian_level" }, "atMost": 8 } }`, depois `raging_damage_3` com `"atLeast": 9, "atMost": 15` e `raging_damage_4` com `"atLeast": 16`. Quem aplica sem ter ficha aplica todas as entradas. O bloco de estatísticas de uma criatura e o `onEnd` de uma condição não têm ficha de quem aplica para ler, então `when` é recusado ali. Exige schemaVersion 2 e capabilityApi 1.167 ou mais recente.
  - Tipos de criatura e testes de alvo (Capability API 1.168): `combat.creatureTypes` lista o que um combatente pode ser, `{ "types": [{ "id": "dragon", "label": "Dragon" }, ...], "tags": [{ "id": "devil", "label": "devil" }], "field": "race", "default": "humanoid" }`. Uma criatura nomeia o próprio `type` e as próprias `tags`; o tipo de um personagem é o valor do campo de texto ou de escolha `field` quando ele é um dos tipos, senão `default` (personagens de 5e são humanoides). Um teste de alvo é `{ "types": [...], "tags": [...] }` e passa com qualquer correspondência; um combatente sem tipo e sem tags nunca corresponde. Você pode usar um teste de alvo em três lugares: o `targetIs` de uma cláusula de dano causa essa cláusula só a um alvo que corresponde (uma dragon slayer: `"plus": [{ "dice": "3d6", "type": "slashing", "targetIs": { "types": ["dragon"] } }]`, água benta: `{ "dice": "2d6", "type": "radiant", "targetIs": { "types": ["fiend", "undead"] } }`); o `targetIs` de uma entrada de `applies` só impõe essa condição a um alvo que corresponde; e `mechanics.targetTypes: { "is": test, "not": test }` diz quem pode ser escolhido ou pego (Animal Friendship: `{ "is": { "types": ["beast"] } }`; Sleep: `{ "not": { "types": ["undead"] } }`). Uma área não afeta quem `targetTypes` exclui. Uma previsão só conta uma cláusula `targetIs` contra um alvo ao qual ela se aplica; a média de dano mostrada na ficha a deixa de fora. O painel de batalha e o Game Master veem o tipo e as tags de cada combatente. Exige schemaVersion 2 e capabilityApi 1.168 ou mais recente.
  - Fins de condição (Capability API 1.125): Charm Person usa `"endsWhen": ["harmed-by-source-side"]`. Dano acima de zero vindo de quem a aplicou ou de alguém do lado dessa pessoa, ou o fato de mirarem quem a porta com um ataque, uma salvaguarda ou uma condição nociva, a encerra depois que a ação nociva se resolve por completo, mesmo que o ataque erre ou a salvaguarda tenha sucesso. `"saveWhenDamaged": true` repete uma salvaguarda de turno ao receber dano: cada dano acima de zero repete o `saveEnds` da ação que a aplicou, na CD guardada; um sucesso a encerra. Sem uma salvaguarda ou CD guardada, nada é rolado. Hypnotic Pattern usa `"endsWhen": ["damaged"]` e `"shakeOff": { "budget": "action" }`: qualquer dano acima de zero a encerra na hora, ou outro combatente do lado de quem a porta pode gastar esse orçamento no próprio turno para encerrá-la. `shakeOff.reach` fica na unidade de distância do conjunto e tem padrão de uma célula; sem tabuleiro, nenhuma distância é medida. A economia precisa declarar o orçamento dele. `endsWhen` tem de uma a seis entradas únicas; as outras são `attacked` e `ally-harmed-in-sight` (Capability API 1.278), e `healed` e `healed-by-magic` (Capability API 1.684). Essas chaves não mudam os fins por queda da origem e por concentração. Para uma salvaguarda só com dano acima de zero, nunca no início ou no fim do turno, use `saveEnds.at: "damaged"` (Capability API 1.129): o applies de Dominate Person é `{"condition":"dominated","duration":"until-save","saveEnds":{"save":"wis_save","at":"damaged"}}`, que rola uma vez por golpe na CD guardada da ação que a aplicou, sem precisar de `saveWhenDamaged`.
  - `value` (Capability API 1.860): o número que uma condição guarda, como frightened 2. É `{ "max": 4, "decreases": { "at": "turn-end", "by": 1 } }`, e `decreases` é opcional. Veja [Condições com valor](#conditions-with-a-value).
  - Mudanças na economia de ações (Capability API 1.76) para efeitos como Haste e Slow:
    - `budgets`: `[{ "budget": "haste", "flat": 1 }]` dá a quem a porta essa quantidade a mais (ou a menos) de um orçamento de turno a cada turno, nunca abaixo de zero. Só um orçamento que recarrega `per` turno pode ser mudado dessa forma. Um orçamento pode ser declarado com `"count": 0` para um orçamento que só uma condição aumenta, e a tela só o mostra enquanto alguém tiver alguma quantidade dele. Um oponente inventado nunca gasta um.
    - `grants`: `{ "budget": "haste", "standard": ["dash", "disengage", "hide"], "attacks": true, "items": true }` diz em que esse orçamento pode ser gasto: as ações padrão nomeadas (da lista `standard` do próprio conjunto, nunca no primeiro orçamento, onde todas as ações padrão já estão), um ataque com arma de um único golpe (mesmo que uma ação normalmente conceda mais ataques; para uma criatura, um ataque do seu bloco de estatísticas contra um alvo, nunca um ataque múltiplo) e o uso de um item: `true` para qualquer item, ou `{ "tags": ["mundane"] }` só para um item com uma dessas tags de item (o Use an Object de 5e é o de um item comum, nunca a ativação de um item mágico). Essas opções são oferecidas depois que o orçamento que normalmente gastam acabou, e só no próprio turno de quem a porta: uma concessão nunca paga uma reação.
    - `exclusive`: `["action", "bonus"]`, dois orçamentos dos quais um turno só gasta um: gastar qualquer um esvazia o outro.
    - `attacksPerTurn`: o limite de ataques (ações que rolam para acertar, cada parte de uma sequência que ataca e uma disputa que ocupa o lugar de um golpe, como um agarrão) que quem a porta pode fazer no próprio turno, independentemente de quantos ataques uma ação concederia. Uma reação no turno de outra pessoa não é limitada nem contada.
    - `onEnd`: `{ "applies": [{ "condition": "lethargic", "duration": { "rounds": 1 } }] }`, as condições que ela aplica quando termina de vez (se esgota, uma salvaguarda ou um dano a encerra, a concentração se rompe), nunca quando a condição é aplicada de novo. Cada condição aplicada dura um número de `rounds` (nunca `"until-save"` ou `"instant"`). Se for aplicada no meio do próprio turno de quem a porta, as rodadas dela começam no turno seguinte, então uma rodada é o turno seguinte inteiro.
  - Quando uma luta termina, seja como for, toda condição que ela impôs com duração em rodadas, com `endsAfter` ou com concentração sai da ficha sem acionar `onEnd`, e a concentração termina. Uma condição sem duração (como caído por causa de uma queda) permanece.

<a id="damage-and-numbers-a-condition-changes"></a>
### Dano e números que uma condição altera

`own-saves-advantage` e seu oposto rolam duas vezes e mantêm uma, como ataques; eles se anulam. `own-checks-advantage` e seu oposto fazem o mesmo com o lado de quem a porta numa disputa, que é onde uma luta faz seus testes de atributo, e com os testes dessa pessoa fora de uma luta. `resist-all` reduz todo dano pela metade além das resistências próprias do alvo e se anula com uma vulnerabilidade da mesma forma. `cannot-target-source` impede mirar qualquer coisa em quem aplicou a condição (`cannot-target-source-side`, 1.278: nem em ninguém do lado dessa pessoa, a menos que seja o do próprio portador). `cannot-approach-source` impede o portador de chegar mais perto dessa pessoa do que a célula em que está, incluindo o caminho: contornar até uma célula igualmente distante é permitido, mas passar por ela e sair do outro lado não.

```json
{ "condition": "restrained", "effects": ["own-saves-disadvantage"], "saves": ["dex_save"] }
```

**Dano que uma condição altera (Capability API 1.133).** `damage` muda o que quem a porta causa; `damage-taken` muda o que quem a porta recebe. Os dois aceitam `flat`, `dice` (e `minus`) ou `times: 0.5 | 2`. Os acréscimos acontecem uma vez por acerto de ataque, mesmo quando o acerto tem várias cláusulas de dano; os críticos dobram os dados acrescentados como o conjunto dobra os outros dados. Salvaguardas e acertos automáticos não recebem nada, a menos que a mudança defina `alsoUnrolled` (Capability API 1.471 ou mais recente). `times` multiplica o acerto inteiro depois dos acréscimos e antes da resistência, arredondando o total para baixo uma única vez considerando todas as cláusulas. As quantidades acrescentadas enfrentam a resistência pelo próprio `damageType`, ou pelo tipo do acerto quando `damageType` é omitido. Acréscimos do mesmo tipo se juntam a essa quantidade antes da resistência.

`attacks` é `weapon`, `spell` ou `any` (o padrão). As linhas de lista de ataques e os ataques de itens equipados são armas, assim como as rolagens de ataque de alvo único de blocos de estatísticas; as habilidades de catálogo (inclusive a conjuração de criaturas) e os usos de itens são ataques de magia ou de outro tipo. `blow: "melee" | "ranged"` segue a 1.118, então uma arma de arremesso ao alcance é corpo a corpo. `ability` nomeia o atributo escolhido para a rolagem de ataque: o atributo de uma linha, ou o primeiro melhor atributo oferecido por um item (inclusive acuidade). Uma ação de bloco de estatísticas não tem atributo, a menos que nomeie seu próprio `ability`, então uma ação de bloco de estatísticas sem atributo nunca corresponde a uma restrição de atributo. `attacks`, `blow` e `ability` também restringem uma mudança em `attacks`, e `blow` uma em `defense` (veja [Mudanças nas rolagens de ataque](ruleset-mechanics.md#changes-to-attack-rolls)). Os outros alvos de modificador as recusam, e só os dois alvos de dano aceitam `damageType`. `fromSource: true` é para `damage-taken`: o acerto precisa vir de quem aplicou a condição acompanhada. Também vale numa mudança em `attacks-taken` com um `mode` (Capability API 1.502). Uma condição não acompanhada, um nível ou um item não tem origem que a aplicou e não pode coincidir com ele.

Em 5e, declare estes IDs de condição na ficha e coloque estas entradas em `combat.conditions`:

```json
[
  {
    "condition": "divine_favor",
    "modifiers": [{ "to": "damage", "attacks": "weapon", "dice": "1d4", "damageType": "radiant" }]
  },
  {
    "condition": "rage",
    "modifiers": [{ "to": "damage", "attacks": "weapon", "blow": "melee", "ability": "str", "flat": 2 }]
  },
  {
    "condition": "enfeebled",
    "modifiers": [{ "to": "damage", "attacks": "weapon", "ability": "str", "times": 0.5 }]
  },
  {
    "condition": "hunters_mark",
    "modifiers": [{ "to": "damage-taken", "attacks": "weapon", "fromSource": true, "dice": "1d6" }]
  }
]
```

Divine Favor e Rage são impostos em quem os conjura; Ray of Enfeeblement e Hunter's Mark, no alvo. Hex usa a entrada `damage-taken` da marca com `attacks: "any"` e `damageType: "necrotic"`. Os níveis e os efeitos `worn`, `carried` e `otherwise` de exigência dos itens compartilham esses modificadores. O menu de ataque só conta os próprios acréscimos e multiplicadores de quem a porta. Ele nunca inclui dano que dependa de uma marca no alvo. Os resumos da ficha e do prompt descrevem os modificadores de dano próprios de quem a porta, e a visão da batalha também descreve os recebidos. Pacotes que usam qualquer um dos dois alvos exigem schemaVersion 2 e capabilityApi 1.133 ou mais recente, inclusive quando o item fica num arquivo de catálogo separado.

**Números que uma condição altera.** Cada entrada em `modifiers` nomeia o que altera, `to`, e em quanto:
- `defense`: o número que um ataque contra quem a porta precisa alcançar. Um número fixo, ou `atLeast` para um mínimo (veja [Mudanças nos testes, na defesa e na cobertura](ruleset-mechanics.md#changes-to-checks-defense-and-cover)).
- `attacks`, `saves`, `checks`: as próprias rolagens de ataque, salvaguardas e testes de disputa de quem a porta. Um número fixo, ou `dice` rolados toda vez que a rolagem é feita (`"1d4"`); `minus: true` subtrai os dados em vez de somá-los.
- `speed`: quanto quem a porta anda, na sua própria unidade de distância (`flat`), ou `times` 0.5 ou 2 para metade ou o dobro, aplicado depois de toda mudança fixa. Lido só num tabuleiro, como `speed-zero`.
- `health-max`: `times` 0.5 e nada mais reduz à metade o máximo de saúde de quem a porta, arredondado para baixo e nunca abaixo de 1 (Capability API 1.115). Uma trilha de saúde em casas não tem máximo para reduzir à metade. A saúde acima do máximo reduzido se perde quando a luta começa, e a cura nunca passa dele.
- `damage`, `damage-taken`: descritos acima.
- `attacks-taken`, `checks-taken`, `save-difficulty`: os ataques contra quem porta a condição e os testes para encontrar essa pessoa, ambos só com um `mode`, e a dificuldade das salvaguardas que ela exige, por um número fixo. Veja [Mecânicas de entradas de conjuntos de regras](ruleset-mechanics.md).

Um modificador fixo também pode ter `kind`, e uma condição que guarda um `value` pode escrever `perValue` no lugar de `flat` (e numa entrada de `budgets`). Ambos são Capability API 1.860: veja [Condições com valor](#conditions-with-a-value).

Um modificador de `checks` pode nomear as próprias `skills`, e um de `saves` as próprias `saves`, que o restringem no lugar das da condição. Qualquer um deles pode rolar duas vezes com `mode: "advantage"` ou `"disadvantage"`, contado junto com os efeitos de mesmo nome e se anulando como eles, com ou sem um número ao lado; assim, uma condição pode tornar Sneak mais difícil e Climb mais fácil ao mesmo tempo. Essas três chaves exigem Capability API 1.53. Uma mudança em `attacks` também aceita `mode` (Capability API 1.247).

```json
{ "condition": "muddy", "modifiers": [{ "to": "checks", "skills": ["sneak"], "mode": "disadvantage" }] }
```

Um número fixo inclui o próprio sinal (positivo ou negativo), e 0 é recusado. Todo modificador aparece no registro ao lado da rolagem que alterou, com o nome da condição ("12 + 5 + 3 (Blessed) = 20"), e a chance de acertar e a chance de vencer do menu o levam em conta. Condições se acumulam umas com as outras; a mesma condição duas vezes continua sendo uma condição.

```json
"conditions": [
  { "condition": "blessed", "modifiers": [{ "to": "attacks", "dice": "1d4" }, { "to": "saves", "dice": "1d4" }] },
  { "condition": "shielded", "modifiers": [{ "to": "defense", "flat": 5 }] },
  { "condition": "slowed", "modifiers": [{ "to": "speed", "times": 0.5 }, { "to": "defense", "flat": -2 }] }
]
```

<a id="levels-that-count-as-conditions"></a>
### Níveis que contam como condições

- `levels`: opcional. Níveis de uma trilha viva que contam como condições enquanto a trilha estiver alta o bastante, que é como se expressa uma condição que piora em etapas, como a exaustão. Cada entrada nomeia uma `track` comum (não uma trilha de ferimentos), o nível `at` em que começa e o que faz, com os mesmos `effects`, `modifiers`, `failsSaves`, `saves` e `skills` de uma condição. Todo nível que a trilha atingiu conta, então eles se somam conforme ela sobe. Um nível não tem origem e só termina quando o valor da trilha que ele lê diminui, então `half-move-to-stand`, `ends-on-damage`, `cannot-target-source`, `cannot-target-source-side` e `cannot-approach-source` são recusados num nível. Só um combatente com ficha tem trilhas. O registro nomeia um nível pela trilha e pelo número ("- 1 (Heat 3)").

  No lugar de `track`, um nível pode ler um valor `derived` (Capability API 1.54), calculado com o estado vivo e os itens do personagem, para que ninguém precise marcar nada: Ember Roads deixa mais lento qualquer um que carregue 10 de volume ou mais.

  ```json
  {
    "derived": "bulk_carried",
    "at": 10,
    "modifiers": [
      { "to": "speed", "flat": -2 },
      { "to": "checks", "skills": ["sneak"], "flat": -1 }
    ]
  }
  ```

  Um limiar que muda de um personagem para outro (mais de cinco vezes a Força, por exemplo) é um valor derivado que o subtrai: `scale` por -1 dá a parte a tirar, e uma `sum` das duas é o que o nível lê.

  ```json
  "levels": [
    { "track": "exhaustion", "at": 1, "effects": ["own-checks-disadvantage"] },
    { "track": "exhaustion", "at": 2, "modifiers": [{ "to": "speed", "times": 0.5 }] },
    { "track": "exhaustion", "at": 3, "effects": ["own-attacks-disadvantage", "own-saves-disadvantage"] },
    { "track": "exhaustion", "at": 4, "modifiers": [{ "to": "health-max", "times": 0.5 }] },
    { "track": "exhaustion", "at": 5, "effects": ["speed-zero"] },
    { "track": "exhaustion", "at": 6, "defeats": true }
  ]
  ```

  `"defeats": true` tira quem o tem da luta de vez quando ela começa, antes de qualquer um se mover (Capability API 1.115). O Engine aplica `defeats` e a saúde perdida por um máximo reduzido à metade uma única vez, quando a luta começa. Todos os outros níveis são verificados sempre que o número que mudam é lido.

  Os oponentes também têm trilhas (Capability API 1.115). Um sem ficha começa nas `tracks` que lhe são dadas, pelos IDs das suas trilhas: uma criatura que o Game Master propõe pode nomeá-las (`"tracks": { "exhaustion": 2 }`), e um oponente do bestiário colocado numa luta também. Os `conditionImmunities` de uma criatura podem nomear uma trilha que um nível lê, e então nenhum dos níveis dessa trilha a afeta, com ficha ou não: os mortos-vivos e os constructos de 5e, imunes à exaustão.

  Modificadores, níveis e os efeitos de teste exigem Capability API 1.45.

<a id="contests-dying-damage-and-threat"></a>
### Disputas, morte, dano e ameaça

- `checks` e `contests`: opcionais. O que uma disputa lê e as disputas que qualquer um numa luta pode iniciar: agarrar, empurrar, se soltar. Veja Disputas, abaixo. Capability API 1.43.
- `concentration`: opcional. Campo vivo `text` que registra o efeito mantido, `save` exigida pelo dano, dificuldade mínima (`floor`) e `fromDamage`, proporção do dano recebido que define a dificuldade quando é maior que `floor`. Iniciar outra habilidade de concentração termina a primeira; falhar a salvaguarda a encerra e remove as condições mantidas por ela.
- `dying`: opcional, com `kind: "saves"` ou `kind: "value"`. Com `"saves"`, são duas trilhas que contam as rolagens (a quantidade necessária é o máximo de cada uma), `dice`, `succeedAt`, efeitos das faces extremas (`naturals.max`: `revive-1` ou `success`; `naturals.min`: `one-failure` ou `two-failures`), custo de dano enquanto caído (`damageWhileDown`, `criticalWhileDown`) e `condition` do personagem caído. Sem esse bloco, um personagem em zero fica caído, e a cura o traz de volta.
  Com `kind: "value"`, a regra é, em vez disso, um único contador que sobe e desce; veja abaixo Morrer com um só contador. Capability API 1.875.
- `damageTypes`: opcional. Tipos do sistema, comparados sem distinguir maiúsculas.
- `damageKinds`: obrigatório se `health` nomeia uma trilha de ferimentos e recusado para uma reserva ou uma trilha simples, pois só as marcas de uma trilha de ferimentos registram um tipo de dano (veja [Trilhas de ferimentos](ruleset-sheets.md#wound-tracks-health-that-is-a-track-not-a-number)). Define quais `kinds` o golpe marca e quantas casas. `default` é o tipo usado para qualquer tipo de dano não mapeado, inclusive dano sem tipo; `byType` mapeia `damageTypes` para tipos de marca, ignorando maiúsculas: `"Fire"` e `"fire"` são uma chave e declarar ambas é recusado. `marks` não tem padrão porque as duas opções funcionam de formas opostas. Use `"per-point"` se a rolagem de dano conta níveis de saúde, então um golpe de 3 marca três casas e reduzir o dano ajuda. Use `"per-blow"` se um golpe só acerta ou erra, então um acerto marca uma casa, independentemente do dano causado. Nesse modo, um golpe com várias cláusulas de dano ainda marca uma casa, usando o tipo mais grave que acertou. Sempre declare qual opção seu sistema usa. `{ "default": "bashing", "byType": { "fire": "aggravated" }, "marks": "per-point" }`.
- `pool`: obrigatório em `dice-pool` e recusado nos outros dois tipos. Veja Uma luta em reservas de dados.
- `spendLimits`: opcional. Quanto de uma reserva viva um combatente pode gastar por `turn` ou por `round` numa luta, seja qual for o tipo: `[{ "pool": "blood", "max": { "derived": "blood_per_turn" }, "per": "turn" }]`. `max` é lido uma vez quando a luta começa. Um custo além do que resta do limite não pode ser pago, então fica fora do menu, por mais que haja na reserva. Um limite por turno recomeça no início do próprio turno de quem o tem, e um por rodada quando a rodada começa. Um oponente escrito com números simples não paga nada de uma ficha, então um limite nunca o restringe; um oponente escrito como ficha paga das próprias reservas e fica sujeito ao limite como qualquer outro. Capability API 1.47.
- `threat`: opcional e necessário para bestiários. `tiers` é a escala de oponentes: ID, rótulo, faixa `health`, `defense`, `toHit`, faixa `damagePerRound` e `saveDifficulty`. Toda criatura nomeia um patamar; um oponente inventado é ajustado ao patamar que o Game Master pediu, para que todos os oponentes se encaixem na sua escala. `damagePerRound` expressa o que causa a UM alvo por rodada, incluindo toda a sequência. Um patamar pode ter `worth`, o valor que uma criatura dele representa no orçamento de um encontro (os pontos de experiência por nível de desafio de 5e), e `threat` pode ter `budget`, o que uma luta pode conter para a equipe que a enfrenta (Capability API 1.803):
  - `level`: os campos numéricos cuja soma é o nível de um membro (5e: um por classe).
  - `steps`: as etapas de dificuldade, da menor para a maior, cada uma `{ "id", "label" }`.
  - `byLevel`: `[{ "level": 5, "worth": [500, 750, 1100] }]`, um valor por etapa para um membro nesse nível ou acima, com os níveis em ordem crescente.
  - `crowd`: opcional, `[{ "from": 2, "times": 1.5 }]`, o fator pelo qual o valor dos oponentes é multiplicado quando eles chegam a essa quantidade; `smallParty` e `largeParty` leem uma linha acima para uma equipe menor que o primeiro limite e uma linha abaixo para uma maior que o segundo (os multiplicadores de 5e 2014). Omita para usar o orçamento do SRD 5.2, que soma os valores como estão.
  - `forGame`: opcional, a etapa em que cada dificuldade de jogo (`casual`, `normal`, `hard`, `brutal`) é jogada. Se não for declarado, elas usam as etapas em ordem, e qualquer uma além da última usa a última.
  - `floor`: opcional, de 0,1 a 1 (Capability API 1.879), a proporção do orçamento que uma luta deve valer no mínimo. Se uma luta inventada vale menos, o Engine eleva os oponentes inventados um patamar de cada vez, começando pelo mais baixo, até a luta atingir essa proporção ou nenhum aumento caber no orçamento. Criaturas do bestiário nunca são elevadas.

  O Game Master recebe o valor de cada patamar e o orçamento da equipe antes de escrever uma luta. Se uma luta que o Game Master inventa vale mais que o orçamento, o Engine reduz o oponente inventado de maior valor em um patamar e repete isso até a luta caber; uma luta com um chefe pode chegar à etapa seguinte. Uma criatura de bestiário e uma que volta de uma luta anterior são contadas como estão, e o Engine não altera uma luta de história escrita por seu autor. As reduções são informadas nos ajustes da luta.

<a id="keys-explained-elsewhere"></a>
### Chaves explicadas em outras seções

Chaves explicadas mais adiante nesta página: `symbols` (Uma luta com dados de símbolos), `damage` (Dados mínimos de dano), `daze` (Um acerto que atordoa), `creatureTypes` e `sizes` (Criaturas), `styles`, `distance`, `ranged`, `cover`, `elevation` e `opportunity` (Posições), e `signatureAtTurnStart` (Janelas). `hiding` e `readying` são descritas em `standard` acima.

Chaves explicadas em outras páginas:

- `roundSeconds`: quantos segundos de tempo de jogo dura uma rodada, de 1 a 3.600 (5e: 6). Veja [Mecânicas de entradas de conjuntos de regras](ruleset-mechanics.md).
- `display`: como a tela de combate mostra seu sistema: um nome curto para a coluna de defesa, a ocultação dessa coluna e quais reservas da ficha aparecem abaixo de um turno. Veja [Mecânicas de entradas de conjuntos de regras](ruleset-mechanics.md).
- `offHand`: de qual orçamento sai o custo de um segundo ataque com uma arma na outra mão, e se seu dano mantém um atributo positivo. Sem ela, não há ataques com a outra mão. Veja [Itens de conjuntos de regras](ruleset-items.md).
- `sheetHides`: colunas de listas da ficha cujas palavras acrescentam resistências, vulnerabilidades, imunidades ou imunidades a condições. Veja [Itens de conjuntos de regras](ruleset-items.md).
- `poses`: quais condições vivas fazem seu portador aparecer furtivo na ilustração, e quais habilidades são conjuradas por meio de orações. Lida apenas pela arte e pelas marcações da luta. Veja [Mecânicas de entradas de conjuntos de regras](ruleset-mechanics.md).
- `mounts`: montar uma criatura disposta do mesmo lado. Veja [Mecânicas de entradas de conjuntos de regras](ruleset-mechanics.md).
- `underwater`: lutar debaixo d'água e prender a respiração. Veja [Mecânicas de entradas de conjuntos de regras](ruleset-mechanics.md).
- `jumping`: saltos em distância e em altura. Veja [Mecânicas de entradas de conjuntos de regras](ruleset-mechanics.md).
- `languages`: quais linhas de listas da ficha nomeiam os idiomas de um personagem. Veja [Mecânicas de entradas de conjuntos de regras](ruleset-mechanics.md).
- `senses`: sentidos que funcionam onde os olhos não conseguem, como visão no escuro, percepção às cegas e visão verdadeira, até 12. Veja [Mecânicas de entradas de conjuntos de regras](ruleset-mechanics.md).
- `sight`: o efeito de não ser visto sobre os ataques, qual sentido é a visão e como a escuridão e a luz funcionam numa luta. Veja [Mecânicas de entradas de conjuntos de regras](ruleset-mechanics.md).
- `components`: o que o uso de algo pode exigir, como os componentes verbal, somático e material de 5e, até 8. Veja [Mecânicas de entradas de conjuntos de regras](ruleset-mechanics.md).
- `casting`: quantas magias cabem num turno, como na regra de magia com ação bônus de 5e. Veja [Mecânicas de entradas de conjuntos de regras](ruleset-mechanics.md).
- `behavior`: como cada combatente controlado pelo Engine age numa luta (temperamento, papel, alvos e mais), a menos que seu tipo de criatura ou bloco de estatísticas diga outra coisa. Veja [Mecânicas de entradas de conjuntos de regras](ruleset-mechanics.md).
- `minds`: o quanto as táticas do Engine são inteligentes para um combatente que ele controla, lido de um de seus valores de atributo em até cinco patamares. Veja [Mecânicas de entradas de conjuntos de regras](ruleset-mechanics.md).
- `morale`: quando um combatente controlado pelo Engine perde a coragem, e se foge ou se rende. Veja [Mecânicas de entradas de conjuntos de regras](ruleset-mechanics.md).

<a id="attacks-and-damage"></a>
## Ataques e dano

É assim que um ataque, uma magia ou um uso escolhido no menu se torna uma rolagem e uma quantidade.

<a id="what-a-fight-reads-from-mechanics"></a>
### O que um combate lê de `mechanics`

`kind` determina se `amount` é dano ou cura; qualquer entrada marcada como `reaction` fica fora do menu, assim como uma entrada `utility`, a menos que ela mude o que o próprio turno pode conter (veja abaixo). `attackRoll` faz uma rolagem contra a defesa do alvo com o `toHit` da lista; `autoHit` pula isso inteiramente. `save` rola a salvaguarda do próprio alvo contra a `saveDifficulty` da lista, e `onSuccess` determina se um sucesso recebe metade ou nada. `targetCount` indica quantos alvos ela pode atingir. Uma habilidade que não rola ataque (uma área contra a qual todos fazem salvaguardas, algo que acerta automaticamente) rola seus dados UMA VEZ para todos eles; uma que rola para acertar cada alvo rola seus dados novamente a cada acerto. `applies` impõe condições ao que afeta, cada uma com uma `duration` de `instant` ou `until-dispelled` (sem duração própria: permanece até que algo a remova), `until-save` (que precisa de `saveEnds` ao lado), `this-action` (some assim que termina a ação a que responde) ou `{ "rounds": n }`, e um `saveEnds` opcional que nomeia a salvaguarda e indica se ela se repete em `turn-end` ou `turn-start` (ou em `damaged`, `action`, `source-turn-start` ou `days`; veja [O que as encerra](ruleset-mechanics.md#what-ends-them)). As rodadas contam os próprios turnos de quem a porta, diminuindo ao fim de cada um; `{ "rounds": 1, "at": "turn-start" }` as conta no início de cada um, que é como se diz até o início do seu próximo turno. `"of": "source"` (Capability API 1.119) conta os turnos de quem a impôs, a partir do próximo dessa pessoa, que é como se diz "até o fim do seu próximo turno" a respeito de outra pessoa. O `{ "duration": { "rounds": 1, "of": "source" }, "endsAfter": "attacked" }` de Guiding Bolt dá vantagem à próxima rolagem de ataque contra o alvo antes do fim do próximo turno do conjurador. Se a origem sair da luta, as rodadas passam a contar nos turnos do próprio portador. O `delays` de uma condição de combate (Capability API 1.120) pode adiar o que quem a porta usa. Quando essa pessoa usa uma ação de um dos seus `catalogs`, paga com o `budget` dela, o Engine rola um dado com `chance.sides` faces. Com `chance.atLeast` ou mais, a ação é adiada. No início do próximo turno de quem a porta, a ação é concluída usando o orçamento daquele turno e se resolve normalmente, incluindo reações a ela. Se a pessoa não puder agir ou não tiver nada desse orçamento, a ação se perde. O que ela custou continua gasto de qualquer forma. O Slow de 5e é `"delays": { "catalogs": ["spells"], "budget": "action", "chance": { "sides": 20, "atLeast": 11 } }`. `endsAfter` remove a condição depois do primeiro `own-attack` (a próxima rolagem de ataque de quem a porta), `own-hit` (o próximo ataque com arma dessa pessoa que acertar, Capability API 1.503), `attacked` (a próxima rolagem de ataque feita contra quem a porta), `attacked-by-source` (a próxima feita por quem aplicou a condição, Capability API 1.502) ou `own-save` (a próxima salvaguarda de quem a porta), mesmo que ainda restem rodadas; assim, `{ "duration": { "rounds": 1 }, "endsAfter": "own-attack" }` significa no próximo ataque, antes do fim do próximo turno. Uma condição que dura um ataque dura o ataque inteiro, inclusive o dano, e, se o mesmo golpe aplicar uma nova cópia da condição, a nova cópia permanece. Ambos exigem Capability API 1.45. `temporary` concede pontos temporários à reserva de saúde, e eles nunca se acumulam: permanece a maior quantidade. `scales` adiciona DADOS extras à quantidade, com base na tabela e no valor lido. `cost` é pago pelo comando `use` da própria ficha, e `budget` muda qual orçamento a entrada gasta.

`plus` contém até três quantidades A MAIS no mesmo golpe, além de `amount`, cada uma rolada separadamente e com seu próprio tipo de dano ("and 2d6 fire"). Uma cláusula é `{ "dice": "2d6", "flat": 1, "type": "fire" }` e pode carregar sua própria `save`, `{ "save": "con_save", "difficulty": 13, "onSuccess": "none" | "half" }`, que o ALVO rola mesmo que a ação já tenha pedido outra salvaguarda: `none` elimina toda essa cláusula em um sucesso e `half` deixa metade, enquanto o restante do golpe permanece intacto nos dois casos. Sem `difficulty`, ela recorre ao número usado pela salvaguarda da própria ação e, depois, à `saveDifficulty` da lista. Um crítico dobra os dados de cada cláusula pela mesma regra que dobra os da primeira quantidade. Uma cláusula sem `type` causa o mesmo tipo de dano do golpe. O golpe inteiro ainda causa apenas UM teste de concentração, com o dano total, e um teste para cair. Uma cláusula precisa de um `amount` para acompanhar, e um `heal` não carrega nenhuma.

```json
{
  "kind": "attack",
  "attackRoll": true,
  "amount": { "dice": "1d8" },
  "damageType": "piercing",
  "plus": [{ "dice": "2d6", "type": "fire" }]
}
```

Três chaves definem como uma entrada afeta a economia de ações do turno. Uma entrada `utility` que declara qualquer uma delas aparece no menu em vez de ser omitida:

- `free`: não custa orçamento algum. Ainda paga o `cost` que indicar e não pode também indicar um `budget`.
- `gives`: `[{ "budget": "action", "count": 1 }]`, até quatro. Usá-la adiciona a esses orçamentos imediatamente, com limite igual ao que um turno comporta mais a concessão, para que nada possa ser guardado para um turno posterior.
- `standard`: `{ "actions": ["dash", "disengage", "hide"], "budget": "bonus" }`. Seu portador pode executar essas ações padrão com ESSE orçamento. Elas são oferecidas ao lado das comuns como `standard:<id>@<budget>`, e se a entrada só concede essa permissão, ela não aparece no menu, porque não há nada para usar.

Mais duas chaves dizem quanto custa um ataque ou um uso (Capability API 1.856). Elas entram em qualquer entrada que se execute a partir do menu e no `use` de um item:

- `actions`: um número inteiro de 1 a 10, quanto do seu orçamento gasta um uso. Um quando omitido. O preço inteiro sai de um só orçamento: o da própria entrada (seu `budget`, ou o da lista dela), ou um orçamento que o `grants` de uma condição ofereça para ela. As ações extras que uma condição soma ao orçamento da própria entrada contam para o preço. Um orçamento concedido é separado e nunca é somado ao da própria entrada, então duas deixadas num e uma no outro não pagam um uso que custa três. Um uso só é oferecido enquanto um orçamento comportar o preço inteiro. Ele não pode ser escrito ao lado de `free`, numa entrada que só dá uma permissão `standard` ou `hiding`, porque ninguém usa uma entrada assim, nem ao lado de um `rescue` que não nomeia `budget`, porque nenhum orçamento pagaria por ela. O número da própria entrada vem antes da coluna `actions` da lista.
- `lighter: true`: um ataque feito com esta entrada recebe os passos `lighter` de `combat.attackRoll.multipleAttack` no lugar dos passos comuns. É recusado a menos que esses passos estejam escritos. O `attack` de um item aceita a mesma chave.

Veja [Ataques posteriores e ações que custam mais](#later-attacks-and-actions-that-cost-more).

Uma entrada de `kind: "rider"` é PASSIVA: ninguém a usa, ela nunca aparece no menu e adiciona automaticamente mais uma cláusula de dano ao primeiro acerto qualificado de um período. Ela tem a chave `rider` e nada mais que um jogador possa usar:

```json
{
  "kind": "rider",
  "rider": {
    "on": "hit",
    "sources": ["attacks"],
    "requires": { "column": "finesse" },
    "when": ["advantage", "ally-adjacent-no-disadvantage"],
    "oncePer": "turn",
    "amount": { "dice": "1d6" }
  },
  "scales": {
    "from": { "field": "level" },
    "table": [
      [1, 0],
      [3, 1]
    ]
  }
}
```

`sources` nomeia as listas de ataques às quais o efeito adicional se aplica e `requires` uma coluna dessas linhas que deve ter valor verdadeiro, de modo que um efeito adicional que só dispara com certas armas pode especificá-las sem que o Engine saiba o que é uma arma; não nomear nenhum significa qualquer acerto de seu portador. Uma arma empunhada tirada da bolsa não é uma linha, então `weapons` (Capability API 1.70) também nomeia as tags de item com que ele dispara: `"weapons": { "tags": ["finesse", "ranged"] }` dispara num acerto com uma arma empunhada que tenha qualquer uma das tags, inclusive o golpe com a mão inábil. Nomear só `weapons` não dispara com nenhuma linha, e nomear só linhas não dispara com nenhuma arma empunhada. `when` aceita QUALQUER das opções: `advantage` significa que a rolagem final de ataque teve vantagem, e `ally-adjacent` é um aliado do atacante que esteja de pé e possa agir, a uma célula do alvo em um tabuleiro ou em qualquer lugar sem tabuleiro. `ally-adjacent-no-disadvantage` (Capability API 1.126) também exige que a rolagem final não esteja com desvantagem depois que vantagem e desvantagem se anulam; o exemplo acima o usa para Sneak Attack. `target-hurt` (Capability API 1.393) é um alvo abaixo da saúde cheia, e `target-surprised` e `target-not-yet-acted` (Capability API 1.544) são um alvo surpreso e um que ainda não teve um turno. `oncePer` é `turn` (renovado no começo de todos os turnos, de modo que um golpe desferido enquanto outra pessoa age ainda pode carregar um), `round` ou `own-turn` (só no próprio turno de quem o porta, Capability API 1.393). `amount` cresce com o `scales` da própria entrada, e `type` é o tipo de dano, por padrão o do próprio golpe.

<a id="how-rolls-are-resolved"></a>
## Como as rolagens são resolvidas

Estas seções explicam como ler uma rolagem por graus de sucesso, por sucessos contados ou por símbolos.

<a id="four-degrees-of-success"></a>
### Quatro graus de sucesso

Alguns sistemas leem um ataque ou uma salvaguarda como um entre quatro resultados: um sucesso crítico, um sucesso, uma falha ou uma falha crítica. Defina `attackRoll.outcomes` como `"resolution"` e a luta lê as faixas que você declarou em `resolution.outcomes` em vez de um acerto ou erro simples. Declarar as faixas não basta sozinho: sem a chave, uma luta rola e compara como sempre fez. Isso exige Capability API 1.855.

A chave tem cinco requisitos, e o conjunto de regras é recusado sem eles:

- `resolution.kind` é `"dice-sum"`, porque só uma rolagem somada tem uma margem sobre uma defesa ou uma dificuldade.
- `resolution.outcomes` é declarado e lido com `by: "margin"`, que é o quanto a rolagem passou da defesa ou da dificuldade.
- `attackRoll.dice` é um único dado.
- `attackRoll.naturals` é `none` tanto para `max` quanto para `min`. Deixe as faixas se moverem num natural, em vez disso, com `resolution.outcomes.naturals: "shift"`.
- Não existe `criticalFrom`.

Cada faixa é lida pelas suas flags, não pelo seu nome:

| Faixa | Um ataque é | Uma salvaguarda básica recebe |
| --- | --- | --- |
| Crítico e sucesso | um acerto crítico | nenhum dano |
| Sucesso | um acerto | metade, arredondada para baixo |
| Falha | um erro | tudo |
| Crítico e falha | um erro | o dobro |

Uma luta com uma salvaguarda usa o mesmo dado do ataque (`attackRoll.dice`), então as mesmas faixas também leem as salvaguardas. O resultado de uma salvaguarda segue a faixa dela, então toda regra que pergunta se uma salvaguarda teve sucesso vê a resposta da faixa. Uma Legendary Resistance transforma uma falha em um sucesso simples, então uma salvaguarda básica recebe metade. Evasion não recebe nada em qualquer sucesso e metade em qualquer falha. O `failedBy` de uma salvaguarda continua lendo a margem numérica, não a faixa, então um 20 natural que sobe uma falha para uma faixa de sucesso não muda o quanto a rolagem ficou abaixo. Os modificadores de dano por condições entram depois da parte básica, como entram depois de `half`.

`onSuccess: "basic"` é mais um valor para uma salvaguarda. Ele fica ao lado de `none`, `half` e `negates` no `save` de uma ação ou de uma entrada, e ao lado de `none` e `half` na salvaguarda própria de uma cláusula `plus`. Ele é recusado a menos que `attackRoll.outcomes` seja `"resolution"`.

`critical: "double-total"` causa o dobro do total rolado, incluindo os dados e o dano fixo, para a quantidade inicial e para cada cláusula `plus`. Ele dobra o total escalado, enquanto `double-dice` só rola os dados de novo e deixa a parte fixa em paz. Os modificadores de dano do próprio atacante dobram junto, tanto os positivos quanto os negativos, mas as reduções de dano do alvo não dobram. Uma cláusula que só existe num crítico não dobra de novo. Funciona com ou sem a configuração `outcomes`.

Um evento de ataque nomeia a faixa do resultado final, e o registro de combate imprime essa faixa em vez de "hit", "miss" ou "critical". Quando um efeito muda o resultado depois da rolagem, como Adamantine transformando um acerto crítico num acerto, o evento nomeia a faixa do conjunto de regras para o novo resultado, ou nenhuma faixa se nenhuma corresponder. O `outcome` do evento continua sendo `hit`, `miss` ou `critical`.

Um evento de salvaguarda nomeia a faixa em que a rolagem caiu. Quando uma Legendary Resistance transforma uma salvaguarda falhada em sucesso, o evento da salvaguarda mantém a faixa rolada, e uma linha de Legendary Resistance vem logo depois dele no registro.

As disputas leem as mesmas faixas. Uma disputa com `defenderDc`, `onCriticalWin` ou `onCriticalLoss` lê a sua margem sobre esse número com estas faixas: um sucesso crítico pode fazer mais do que um sucesso, e uma falha crítica pode pôr uma condição em quem age. Veja [Rolada contra a dificuldade própria do alvo](#rolled-against-the-targets-own-dc).

Estes são os graus de sucesso das regras 2e Remaster, com um 20 natural ou um 1 natural movendo o resultado em uma faixa:

```json
"resolution": {
  "kind": "dice-sum",
  "dice": { "count": 1, "sides": 20 },
  "outcomes": {
    "by": "margin",
    "naturals": "shift",
    "tiers": [
      { "id": "critical_success", "label": "Critical success", "atLeast": 10, "success": true, "critical": true },
      { "id": "success", "label": "Success", "atLeast": 0, "success": true },
      { "id": "failure", "label": "Failure", "atLeast": -9 },
      { "id": "critical_failure", "label": "Critical failure", "critical": true }
    ]
  }
},
"combat": {
  "kind": "attack-vs-defense",
  "attackRoll": {
    "dice": { "count": 1, "sides": 20 },
    "naturals": { "max": "none", "min": "none" },
    "critical": "double-total",
    "outcomes": "resolution"
  }
}
```

Uma salvaguarda escrita `{ "save": "reflex", "difficulty": 20, "onSuccess": "basic" }` então não recebe nada num sucesso crítico, metade num sucesso, tudo numa falha e o dobro numa falha crítica. O que uma faixa aplica ao alvo, como uma condição com um valor numa falha e um valor maior numa falha crítica, é escrito com `on` (veja [Condições com valor](#conditions-with-a-value)).

<a id="a-fight-thrown-in-pools-dice-pool"></a>
### Uma luta em reservas de dados: `dice-pool`

Um conjunto `dice-pool` conta sucessos em vez de somar dados, e suas lutas também podem fazer isso. `"kind": "dice-pool"` exige que `resolution.kind` seja `"dice-pool"` e lê a ficha como seus testes de reserva já leem: **todo número que uma rolagem soma é uma quantidade de dados, e todo número que uma rolagem precisa alcançar é uma quantidade de sucessos.** Você usa as mesmas chaves dos outros combates:

- Um número para acertar (o de uma linha de ataque, o `toHit` de uma lista de habilidades, o de uma ação de criatura) é a reserva que um ataque rola. O dado, o alvo que um dado precisa atingir e as faces em que ele dobra, explode, anula e falha criticamente são os da sua `resolution`. A trilha de ferimentos que seu `resolution.penaltyFrom` nomeia tira sua penalidade da reserva, como faz num teste.
- `defense` é quantos sucessos um ataque precisa, e nunca menos de um. O modificador de `defense` de uma condição, e a cobertura (`cover.bonus` ou `cover.threeQuarters`), somam a ele.
- Cada sucesso além dos necessários adiciona um dado de dano. Uma falha crítica sempre erra. Não há acertos críticos: um acerto forte recebe dados extras de dano.
- O número de uma salvaguarda é sua reserva, e sua dificuldade, os sucessos de que precisa. Uma disputa rola o teste de cada lado como reserva, e o lado com mais sucessos vence.
- O modificador de uma condição para ataques, salvaguardas ou testes é uma quantidade de dados somada ou retirada, então é um número `flat`: um modificador rolado (`dice`) é recusado.
- O dano é rolado com o dado do seu conjunto de regras. O `dice` de uma quantidade (de uma criatura ou entrada) define quantos dados são rolados e precisa usar o seu dado. Sua parte `flat` conta como sucessos automáticos e não é rolada. A coluna de dados de dano de uma linha de ataque é lida pela contagem, `damage.ability` soma a pontuação daquele atributo em dados, e `damage.bonus` soma sucessos automáticos. `perCostStep` e `scales` somam dados, como sempre. Cura e pontos temporários são quantidades fixas e se somam como antes.
- A iniciativa é uma soma (`initiative.dice` e `modifier`) ou uma reserva, quando você pede uma (`initiative.pool`, abaixo), e uma regra de morte mantém os próprios dados.

O que uma luta de reserva rola além disso é definido pelo bloco `pool`:

```json
"pool": {
  "advantage": true,
  "damageTarget": 6,
  "soak": { "roll": true, "byKind": { "knock": { "abilityMod": "sinew" } } }
}
```

- `advantage`: se uma rolagem com vantagem ou desvantagem é rolada duas vezes. Com vantagem, é mantida a rolagem com mais sucessos (uma falha crítica conta como menos sucessos que qualquer rolagem sem falha crítica). Sem essa chave, a luta rola uma vez, mesmo que uma condição conceda vantagem.
- `damageTarget`: o alvo por dado contra o qual são rolados os dados de dano e de absorção. É o alvo padrão da sua resolução quando você o omite. Esses dados contam uma vez cada face igual ou superior a ele e nada mais: nada dobra, explode, anula ou falha criticamente neles.
- `soak`: o que um alvo tira do dano de um acerto, por tipo de dano. `all` é uma referência de valor para qualquer tipo, e `byKind`, uma por tipo da sua trilha de saúde, que prevalece sobre `all` para o seu tipo; um tipo que nenhum dos dois nomeia não é absorvido. Com `"roll": true`, o alvo rola essa quantidade de dados contra o alvo de dano, e cada sucesso tira um. Com `"roll": false`, o número sai dos dados de dano antes de serem rolados, então nunca afeta sucessos automáticos, que a absorção rolada tira como qualquer outro. Nada fica abaixo de zero, e o alvo não faz rolagem de absorção contra um golpe que não causou dano. Uma criatura define os próprios números como `soak: { "all": 1, "byKind": { "knock": 3 } }`, o que exige que o `soak` do bloco diga como a absorção é feita. Resistência, vulnerabilidade, imunidade e `resist-all` se aplicam depois da absorção, ao que restar.
- `hardness`: uma referência de valor para a dureza de um combatente, quando a iniciativa é um número que os ataques movem. Veja [Armaduras e efeitos de itens vestidos numa luta](ruleset-items.md#armor-and-worn-effects-in-a-fight).

O Engine rola o dano separadamente para cada alvo, porque cada alvo tem seus próprios sucessos extras e sua própria absorção. A segunda cláusula de um golpe, e um efeito adicional, são cada um uma reserva de dano própria, do seu tipo, sem dados extras do acerto. O menu prevê uma reserva com exatidão: a chance de alcançar os sucessos necessários e o dano esperado depois do que o primeiro alvo absorve.

Gravewatch é escrito assim: seus guardiões rolam uma pontuação e um ofício, absorvem pancadas com Sinew e não absorvem rasgos, podem gastar um ponto de Resolve por turno e rolam a iniciativa de novo a cada rodada.

**Declarar em ordem inversa não está implementado.** Alguns sistemas fazem todos declararem sua ação antes de qualquer um agir, do mais lento ao mais rápido. Numa luta em que cada combatente escolhe uma ação quando chega seu turno, declarar primeiro não muda nada que alguma regra leia, então não há chave para isso.

<a id="minimum-damage-dice"></a>
#### Dados mínimos de dano

Uma luta de reserva pode garantir um número mínimo de dados de dano mesmo contra uma absorção alta, como faz o **Overwhelming** de Exalted:

```json
"damage": { "minimum": { "derived": "overwhelming" } }
```

Isso é `combat.damage.minimum`, uma referência de valor lida da ficha atual do **atacante**. Depois que a absorção fixa tira dados da primeira reserva de dano de um acerto, a reserva é elevada a pelo menos esse número. São dados inteiros, arredondados para baixo e limitados entre zero e `resolution.pool.max`, não sucessos automáticos: todo dado que sobra pode falhar. A absorção rolada ainda tira sucessos depois da rolagem de dano; ela não reduz uma reserva de dados, então o mínimo não protege os sucessos dela. Resistência e imunidade continuam valendo. Golpes que gastam iniciativa ignoram o mínimo, assim como ignoram o dano da arma e a absorção; golpes que tomam iniciativa o usam.

Uma arma pode substituir o mínimo comum com `item.attack.damage.minimum`. Ele aceita as mesmas referências de valor de quem a empunha, ou `{ "stat": "overwhelming" }` para uma das estatísticas numéricas do próprio item. Um zero declarado também substitui o mínimo comum. Isso é diferente do `floor` de arma existente, que garante uma quantidade de dano depois da absorção. Cláusulas de dano extras e efeitos adicionais não recebem outro mínimo. Os dados salvos da luta e o registro mostram o mínimo resolvido ao lado dos dados. Tanto a chave de combate quanto a chave de arma exigem **Capability API 1.146** num pacote, inclusive para armas em arquivos de catálogo externos.

<a id="a-hit-that-dazes"></a>
#### Um acerto que atordoa

```json
"daze": {
  "over": { "abilityScore": "stamina" },
  "measure": "damage",
  "condition": "dazed",
  "text": "The blow leaves them reeling until their next turn passes."
}
```

`combat.daze` serve para lutas de reserva. `over` lê a ficha atual do **alvo**, imediatamente antes do acerto. Um único acerto precisa causar **estritamente mais** dano do que esse número, depois da absorção, das salvaguardas e da resistência. As cláusulas de dano dele contam juntas; acertos separados nunca se acumulam para atordoar. Numa trilha que marca por golpe, um acerto que causa dano conta como um nível. Um golpe que toma iniciativa em vez de saúde não pode atordoar. `measure` hoje só pode ser `"damage"`.

O alvo perde exatamente o próximo turno. Outros acertos que atordoam antes desse turno não acumulam turnos perdidos a mais. O turno perdido ainda reduz as durações das condições e faz as demais atualizações de fim de turno, inclusive as mudanças de rodada e a iniciativa rolada de novo. Salvar e recarregar a luta preserva o turno perdido pendente. `condition`, quando presente, nomeia uma condição declarada da ficha. A luta a marca até o turno perdido passar, ou até a luta terminar. Uma condição que já está presente fica onde está; a imunidade à condição impede a marca, mas não impede a perda do turno. `text` é uma narração opcional, não outro efeito. O registro e o contexto da luta do Game Master registram o acerto e o turno perdido. A chave exige **Capability API 1.147**.

<a id="the-target-chooses-the-wound-kind"></a>
#### O alvo escolhe o tipo de ferimento

Acrescente `remap` ao mapeamento `combat.damageKinds` existente; mantenha seus `default`, `byType` e `marks`:

```json
"damageKinds": {
  "default": "bashing",
  "byType": { "bullet": "lethal", "fire": "aggravated" },
  "marks": "per-point",
  "remap": [
    { "when": { "field": "vampire" }, "from": "lethal", "to": "bashing", "tags": ["firearm"] }
  ]
}
```

Uma luta de reserva primeiro escolhe o tipo do ataque pelo mapeamento comum e depois lê o `when` de cada remapeamento no **alvo**. Um número diferente de zero ativa a regra. `from` e `to` precisam ser os dois tipos da trilha de ferimentos de saúde. A primeira regra que corresponde vence; os remapeamentos não se encadeiam. Podem ser dados no máximo 12. Com `tags`, pelo menos uma precisa corresponder ao ataque: uma arma já leva `item.tags`, e as mecânicas de catálogo e o dano de criatura já levam `qualities`. Esses nomes vêm de `items.tags`. Sem `tags`, qualquer ataque desse tipo pode corresponder. Nenhum campo novo de tag de ataque é necessário.

O tipo resultante decide tanto a **absorção** quanto as marcas de ferimento. Assim, o acerto letal de uma arma de fogo pode virar contundente contra um vampiro e usar a absorção de contundente; a mesma arma de fogo contra outra pessoa, ou uma lâmina contra esse vampiro, mantém o tipo comum. O _tipo_ de dano original do ataque não muda para resistência e imunidade. Cada cláusula de dano usa o próprio tipo e as tags do ataque. Os dados salvos da luta e o registro mostram os tipos original e remapeado, e a previsão de dano lê a mesma regra. Uma criatura sem ficha pode corresponder a um valor constante, mas não tem valores de ficha que essas regras possam ler. Dê a ela uma ficha de criatura se um remapeamento precisar de valores da ficha. Só a nova chave `remap` exige **Capability API 1.148**; os mapeamentos de tipo de dano mais antigos mantêm a compatibilidade atual.

<a id="initiative-that-attacks-move"></a>
#### Iniciativa que os ataques movem

Alguns sistemas de reserva mantêm a iniciativa como um número durante a luta inteira e deixam os ataques mudá-lo. Um tipo de ataque tira iniciativa do alvo, outro gasta a iniciativa do próprio atacante como dano, e um combatente cuja iniciativa cai até um valor definido entra em colapso. Uma luta `dice-pool` pode declarar isso (Capability API 1.48):

```json
"initiative": {
  "pool": { "abilityMod": "nerve" },
  "plus": 3,
  "resource": {
    "base": 3,
    "styles": [
      { "id": "press", "label": "Press", "takes": { "gain": 1 } },
      { "id": "telling", "label": "Telling blow", "spends": { "onMiss": [[0, 1], [6, 2], [11, 3]] } }
    ],
    "crash": { "at": 0, "condition": "reeling", "bonus": 5, "recoverAfter": 3 }
  }
}
```

- **A abertura.** Todos rolam `pool` dados quando a luta começa, e os sucessos mais `plus` são o seu número de iniciativa. Por isso `resource` exige `pool`: uma rolagem de iniciativa com dados somados só define a ordem dos turnos. O `initiativeModifier` de uma criatura é sua reserva, já que todo número que uma luta de reserva soma é em dados. O número é mantido: nunca é rolado de novo (`each` é recusado ao lado de `resource`), e no início de cada rodada a ordem é organizada pelos números como estiverem.
- **Estilos.** Todo ataque (uma linha de ataque, uma habilidade ou entrada de catálogo que rola para acertar e causa dano, uma ação de criatura que faz isso e uma ação feita de outras ações) é oferecido uma vez por estilo, e o jogador escolhe o estilo antes do alvo. Até quatro, cada um toma ou gasta, e pelo menos um toma. Uma escolha que não nomeia estilo é feita no primeiro; uma num estilo em que o ataque não é oferecido é recusada. Um ataque mantém o estilo em que foi feito até terminar, mesmo quando uma reação muda o número do atacante antes que ele acerte.
- **Um estilo que toma.** Num acerto, o dano é rolado como de costume (os dados extras do acerto, os dados da arma, a absorção por tipo, os sucessos automáticos), e o dano é subtraído do número de iniciativa do alvo em vez da saúde dele. O atacante ganha tudo isso mais `gain`.
- **Um estilo que gasta.** Oferecido só enquanto o número do atacante está acima da linha de colapso (0 quando você não define `crash`), e nunca para uma ação feita de outras ações, já que um número é gasto num único golpe. Num acerto, o dano é o número do atacante no momento do ataque, em dados contra o alvo de dano, e nada mais: sem dados da arma, sem dados extras do acerto, sem sucessos automáticos, sem absorção. Ele marca a saúde pelo próprio tipo de dano do ataque. Quando o ataque termina, o número do atacante volta para `base` se acertou alguém. Se errou todos os alvos, o atacante perde a quantidade que `onMiss` indica para o número no momento do ataque. `onMiss` é uma tabela de patamares: pares `[at least, lose]` em ordem crescente; nada é perdido abaixo do primeiro patamar.
- **Colapso.** Um número que cai até `crash.at` ou abaixo entra em colapso: a `condition` (uma das suas, e opcional) é imposta a quem o tem, e quem o levou até ali ganha `bonus`. Um erro que leva o próprio autor ao colapso não dá bônus a ninguém. Um combatente em colapso não pode usar um estilo que gasta. O colapso termina, com condição e tudo, quando o número dele volta a ficar acima de `crash.at`, depois de `recoverAfter` dos próprios turnos (o número volta para `base` no início desse turno) ou quando a luta termina. Quem tem a rolagem de abertura em `crash.at` ou abaixo começa a luta em colapso. `base` precisa ficar acima de `crash.at`, ou voltar a `base` causaria um novo colapso.

O menu mostra a previsão de cada estilo: a chance de acertar e o que um estilo que toma tomaria ou o dano que um que gasta causaria. O painel de status mostra o número de todos, e o registro diz cada mudança e o motivo: "Ada gains 5 initiative for crashing Rats, now at 14." Quando o Engine escolhe, ele considera o próximo turno ao avaliar um golpe que toma: compara tomar agora e gastar depois com gastar agora e de novo a partir de `base`.

<a id="a-fight-thrown-in-symbol-dice-symbol-pool"></a>
### Uma luta com dados de símbolos: `symbol-pool`

Um conjunto `symbol-pool` lê símbolos em vez de números, e suas lutas também podem fazer isso, então o Engine conduz a luta inteira sem perguntar ao Game Master o que uma vantagem fez. `"kind": "symbol-pool"` exige que `resolution.kind` seja `"symbol-pool"` e lê a ficha como seus testes de símbolos já fazem:

- Um número para acertar representa os dados do atacante. A partir de uma ficha, o número de uma linha de ataque representa em conjunto seu atributo e as graduações de sua perícia: o maior é quantos dados são rolados e o menor é quantos deles são aprimorados, como `pool.build: "larger-upgraded"` monta um teste. Uma ação de criatura o diz como `toHit` (seus dados) e `upgrades` (quantos deles são aprimorados), o que exige uma reserva com um dado `upgrade` que não seja montada por `sum`.
- `defense` é quantos dados de dificuldade são rolados contra os do atacante. A `defense` de uma criatura é seu próprio número deles. A cobertura e o modificador de uma condição em `defense` acrescentam dados de dificuldade.
- O modificador de uma condição em ataques, salvaguardas ou testes, e a penalidade de ferimentos que seu `penaltyFrom` nomeia, são dados de impulso quando ajudam e de revés quando atrapalham, então são números `flat`: um modificador rolado (`dice`) é recusado. Uma rolagem com desvantagem (por longo alcance ou por uma condição) acrescenta um dado de revés, e uma rolagem com vantagem acrescenta um dado de impulso.
- Sucessos líquidos (a quantidade em `success.needed`) acertam um golpe. O número de uma salvaguarda representa seus dados, e sua dificuldade representa os dados contra eles; uma disputa rola os dados de cada lado, e vence quem tiver mais sucessos líquidos. A iniciativa pode ser rolada como reserva (`initiative.pool`): seus sucessos líquidos são o número.
- O dano é somado como numa luta `attack-vs-defense`. Cada sucesso líquido soma `damage.perSuccess` (um) a um acerto, todo sucesso (`"counts": "all"`) ou só aqueles além dos que um acerto exige (`"beyond"`), e a absorção do alvo é retirada do golpe inteiro, nunca abaixo de zero.
- Nada falha criticamente e nada dobra uma rolagem de dano. Um crítico só acontece quando um gasto compra um.

O que os símbolos fazem é definido pelo bloco `symbols`:

```json
"symbols": {
  "damage": { "perSuccess": 1, "counts": "all" },
  "soak": { "all": { "derived": "soak" } },
  "spends": [
    { "id": "boost", "label": "Boost an ally", "by": "attacker", "symbol": "a", "cost": 1, "boost": { "dice": 1, "on": "attacker-ally" } },
    { "id": "crit", "label": "Critical", "by": "attacker", "symbol": "a", "cost": 2, "when": "hit", "critical": true, "condition": { "id": "injured", "on": "target", "rounds": 3 } },
    { "id": "triumph", "label": "Triumphant blow", "by": "attacker", "symbol": "t", "cost": 1, "when": "hit", "critical": true, "damage": 2 },
    { "id": "strain", "label": "Overextend", "by": "target", "symbol": "h", "cost": 2, "track": { "id": "strain", "by": 1, "on": "attacker" } },
    { "id": "setback", "label": "Opening", "by": "target", "symbol": "h", "cost": 1, "setback": { "dice": 1, "on": "attacker" } },
    { "id": "despair", "label": "Weapon slips", "by": "target", "symbol": "d", "cost": 1, "condition": { "id": "disarmed", "on": "attacker" } }
  ]
}
```

- `soak`: o que um alvo retira de cada acerto, lido de sua ficha. `all` é uma referência de valor para qualquer tipo de dano, e `byKind`, uma por tipo da sua trilha de saúde, que prevalece sobre `all` para seu tipo. Uma criatura informa o próprio valor como `soak: { "all": 2 }`, o que exige que este `soak` seja declarado.
- `spends`: até 16 coisas que os símbolos restantes na rolagem de um ataque podem comprar. A quantidade `cost` de `symbol` a compra uma vez, e `max` (padrão 1) diz quantas vezes uma rolagem pode comprá-la; um gasto que dá uma `condition` ou um `critical` se aplica uma vez, então seu `max` continua sendo um, e dois gastos não impõem a mesma condição (nem duas de um tipo `oneAtATime`) na mesma pessoa na mesma rolagem. Um gasto não é comprado quando não faria nada: sua condição não pode ser aplicada (o alvo é imune ou já tem uma condição desse tipo), ou sua trilha não tem espaço para um passo inteiro naquela direção (espaço que um gasto anterior na mesma rolagem pode ter usado). `by` diz qual lado o escolhe: o atacante gasta os símbolos que o favorecem (vantagem, triunfo), e o alvo, os que favorecem o alvo (ameaça, desespero). Cada símbolo é gasto por um único lado, e um gasto nunca é pago com os sucessos, que já acertam o golpe e somam ao seu dano.
- `when`: comprado só num `hit`, só num `miss` ou em qualquer um (`any`, o padrão). `damage` (dano somado ao acerto, antes da absorção) e `critical` (o acerto é crítico, então uma cláusula que diz `onCritical` se aplica e o registro o diz) exigem `"when": "hit"` e `"by": "attacker"`.
- O que um gasto faz, qualquer combinação de: `condition` impõe uma das suas condições a alguém, pelo número de rodadas em `rounds` ou até que algo a encerre; `track` move uma trilha viva simples em `by` (tensão, estresse), nunca a trilha de saúde; `boost` e `setback` acrescentam essa quantidade de dados à próxima rolagem que quem os recebe faz nesta luta, consumidos por essa rolagem. `on` é `attacker`, `target`, `attacker-ally` ou `target-ally`; um aliado é o próximo daquele lado a ter um turno, e um gasto que precisaria de um aliado quando não há nenhum não é comprado.
- `worth`: opcional, em quantos pontos de dano a IA avalia o gasto. Sem isso, o Engine o calcula a partir dos efeitos: dano vale seus pontos, uma condição vale dois, um dado na próxima rolagem vale um pouco mais de meio, e um passo de uma trilha vale meio. Esses valores contam quando o efeito prejudica o outro lado ou, para o lado de quem escolhe, quando reduz uma trilha ou acrescenta um dado de impulso. Um gasto que não vale nada para quem o escolhe nunca é comprado.

O Engine compra, para cada lado, os gastos que mais valem com os símbolos que ele tem, tanto para jogadores quanto para oponentes, e diz cada um no registro. Um jogador pode escolher os próprios gastos no lugar: com "Choose my own symbol spends" marcado na tela de luta, uma rolagem que dá a um membro do grupo controlado pelo jogador algo para comprar pausa a luta. O jogador pode então escolher gastos um a um, deixar o Engine escolher o restante ou não gastar mais nada. A escolha segue as mesmas regras que a do Engine (custo, `max`, `when` e o que se aplicaria), e o Engine continua escolhendo para todos os outros. Um conjunto não precisa de nada para isso. Símbolos que ninguém gasta permanecem na rolagem para o Game Master narrar. A previsão do menu conta todas as formas como a rolagem pode sair: a chance de acertar e o dano que um acerto causa com seus sucessos e gastos, depois da absorção. A IA avalia cada ataque por isso, descontando o que os gastos do outro lado lhe custariam.

**O que fica com o Game Master.** O custo de um gasto é do conjunto, não de cada arma, então uma arma não pode ter sua própria pontuação de crítico: você escreve o crítico como um gasto compartilhado por todas as armas. O Game Master rola em qualquer tabela de acertos críticos. Vantagem numa salvaguarda, num teste ou numa disputa não compra nada: só a rolagem de um ataque é gasta. Aprimorar os dados de dificuldade numa luta não foi implementado.

<a id="saves-conditions-and-dying"></a>
## Salvaguardas, condições e morte

Estas seções explicam contra o que uma salvaguarda protege, as condições que têm um valor numérico e a morte.

<a id="saves-against-conditions-damage-or-magic"></a>
### Salvaguardas contra condições, dano ou magia

Um modificador com `to: "saves"` pode ter `against`. Ele precisa de pelo menos um entre `conditions` (IDs de condição da ficha), `damage` (tipos de dano) ou `magic: true`. Basta uma correspondência. Se você também definir `saves`, a salvaguarda também precisa corresponder a `saves`. Use o `mode: "advantage"` do modificador, não `effects`, para restringir a vantagem dessa forma. Esses modificadores funcionam em condições, em níveis de trilha atingidos ou derivados e em efeitos de itens. Para características de raça, derive um valor a partir da raça escolhida na ficha e associe o modificador a um nível atingido quando esse valor é 1. Exemplos de modificadores:

```json
[
  {
    "$comment": "Dwarven Resilience",
    "to": "saves",
    "mode": "advantage",
    "against": { "conditions": ["poisoned"], "damage": ["poison"] }
  },
  { "$comment": "Fey Ancestry", "to": "saves", "mode": "advantage", "against": { "conditions": ["charmed"] } },
  {
    "$comment": "Gnome Cunning",
    "to": "saves",
    "saves": ["int_save", "wis_save", "cha_save"],
    "mode": "advantage",
    "against": { "magic": true }
  }
]
```

Brave usa `conditions: ["frightened"]`. Magic Resistance usa `magic: true` sem `saves`, num nível derivado da ficha de uma criatura ou num nível de trilha. O `applies` de uma ação conta mesmo que a salvaguarda impeça a condição; o dano dela inclui todas as cláusulas `plus`. Os nomes de dano são comparados sem distinguir maiúsculas. Magia significa a qualidade `"magical"` da 1.101: o `mechanics.qualities` de um catálogo (mesmo sem dano), o `damage.qualities` de uma ação de criatura ou as tags de um item de arma. Uma magia precisa ter essa qualidade; o nome ou o catálogo dela, sozinhos, não a tornam mágica. Uma salvaguarda para encerrar uma condição, inclusive `saveWhenDamaged` e `saveEnds.at: "damaged"`, é só contra essa condição. As salvaguardas de concentração e contra a morte não são contra nada. Fora do combate, os pedidos de salvaguarda do Game Master não levam origem nem condição estruturadas; `against` nunca coincide com esses pedidos. A ficha, os detalhes do item, os detalhes da batalha e o resumo de ficha do Game Master mostram essas restrições. Exige schemaVersion 2 e capabilityApi 1.134 ou mais recente.

<a id="conditions-with-a-value"></a>
### Condições com valor

Algumas condições guardam um número: frightened 2 põe um -2 nas rolagens, e slowed 1 tira uma ação de um turno. Dê à condição um `value` e a luta guarda o número, faz a contagem regressiva dele e o mostra. As chaves abaixo são opcionais. Elas exigem Capability API 1.860, e um pacote que entrega qualquer uma delas a declara.

Este exemplo é para um sistema inventado. Dread guarda um número até 4 e cai 1 quando o turno do seu portador termina. Mire tira uma ação por ponto. Ambas são condições que a ficha lista, e `action` é o primeiro orçamento em `combat.economy`.

```json
{
  "conditions": [
    {
      "condition": "dread",
      "value": { "max": 4, "decreases": { "at": "turn-end", "by": 1 } },
      "modifiers": [
        { "to": "attacks", "perValue": -1, "kind": "status" },
        { "to": "saves", "perValue": -1, "kind": "status" },
        { "to": "checks", "perValue": -1, "kind": "status" },
        { "to": "defense", "perValue": -1, "kind": "status" }
      ]
    },
    {
      "condition": "mire",
      "value": { "max": 3 },
      "budgets": [{ "budget": "action", "perValue": -1 }]
    }
  ]
}
```

#### O número

- **`value`** guarda um número inteiro de 1 a `max`, e `max` vai de 1 a 100. `decreases` o reduz em `by` (de 1 a `max`) quando o turno do portador começa ou termina, e em 0 a condição acaba. Qualquer `rounds` ou salvaguarda com que a condição foi posta correm como sempre. Uma condição com `value` não aceita `stacks` nem `oneAtATime`, porque já é um único número.
- **`perValue`** é uma mudança fixa multiplicada pelo número, então `-1` sob dread 2 é -2. Vai num modificador no lugar de `flat`, de -100 a 100, e numa entrada de `budgets` no lugar de `flat`, de -10 a 10. É recusado num modificador que também tenha `flat`, `dice`, `times`, `mode` ou `atLeast`, e numa condição sem `value`. Um nível ou um item não tem número próprio, então escreve `flat`.
- **Um orçamento é reduzido no início de um turno.** Mire 1 tira a sua ação quando o próximo turno do portador começa, nunca no meio de um turno, então uma ação que uma condição ou um aliado entregou no meio do turno não é removida por ela.
- **Pondo a condição.** `applies` aceita `"value": 2`, um número inteiro simples de 1 a 100 que não passe do `max` da condição. A mesma chave já aceitava um número lido da ficha de quem lança, e as duas formas funcionam. Sem número dado, a condição entra em 1.
- **Pondo de novo.** O número mais alto conta, e os números nunca se somam. Dread 1 sobre dread 3 deixa dread 3. No mesmo número, fica a que dura mais. Dois números iguais que terminam de modos diferentes, como um por uma salvaguarda e outro pelas suas rodadas, ficam os dois até que ambos acabem.
- **Duas durações.** Um número menor que dura mais fica em segundo plano. Mire 2 por 1 rodada sobre mire 1 por 6 rodadas é mire 2, e quando a 1 rodada acaba é mire 1 pelas outras 5. As rodadas e a contagem regressiva do número em segundo plano correm ao mesmo tempo que as do número maior, e ele passa a valer assim que o maior termina.
- **O que termina.** Quando um efeito termina por uma regra própria (suas rodadas, sua salvaguarda, a queda de sua origem ou o fim da concentração), só o número dele é removido, e o número em segundo plano passa a valer. Uma cura remove a condição inteira, incluindo os números em segundo plano.

<a id="numbers-of-one-kind"></a>
#### Números do mesmo tipo

Em qualquer rolagem, duas penalidades do mesmo tipo não se somam. Dê a cada modificador um `kind`, um nome que o seu conjunto de regras escolhe, e cada tipo conta o seu melhor bônus e a sua pior penalidade. Um bônus e uma penalidade do mesmo tipo contam os dois. Os tipos se distinguem só pelo nome, então `"status"` e `"item"` se somam, e um modificador sem `kind` sempre se soma.

```json
{
  "conditions": [
    { "condition": "cowed", "modifiers": [{ "to": "attacks", "flat": -2, "kind": "status" }] },
    { "condition": "bolstered", "modifiers": [{ "to": "attacks", "flat": 1, "kind": "status" }] },
    { "condition": "cursed", "modifiers": [{ "to": "attacks", "flat": -1 }] }
  ]
}
```

Um combatente que está cowed, bolstered e cursed recebe -2 e +1 de status, que dá -1, e o -1 da maldição, que não tem tipo: -2 no total. Cowed e dread juntos recebem a pior das duas.

- A restrição vem primeiro. Uma penalidade que se aplica só a ataques à distância só é comparada com outras penalidades num ataque à distância.
- No dano, os modificadores de um mesmo tipo são comparados dentro de um tipo de dano. Um modificador que não nomeia nenhum `damageType` soma ao tipo do próprio golpe, então num golpe de fogo é comparado com um modificador que nomeia fogo.
- `kind` vai num modificador fixo ou `perValue` de uma condição, um nível ou um item, e nos modificadores do `contextual` de uma entrada. É recusado ao lado de `dice`, `times`, `diceTimes`, `criticalDice`, `mode`, `add`, `atLeast` e `rescue`, e precisa de um `flat` ou de um `perValue`.
- A penalidade de `multipleAttack` não tem tipo, então sempre se soma.
- Uma rolagem nomeia só a penalidade que contou: "14 + 9 - 2 (Dread 2) = 21".

#### Resultados que põem uma condição

Uma entrada `applies` pode ter `on`, uma lista de IDs das faixas de resultado (`resolution.outcomes.tiers`). A condição é aplicada quando a salvaguarda da ação termina em uma dessas faixas, o que pode incluir salvaguardas bem-sucedidas. Sem `on`, a condição é aplicada quando a salvaguarda falha. Ela exige `attackRoll.outcomes` definido como `"resolution"` (veja [Quatro graus de sucesso](#four-degrees-of-success)), e só entra numa ação que rola uma salvaguarda.

Uma ação de criatura inventada, Wail, que põe uma quantidade diferente de dread em cada resultado. Uma falha crítica também manda o alvo fugir por uma rodada:

```json
{
  "id": "wail",
  "name": "Wail",
  "budget": "action",
  "save": { "save": "wis_save", "difficulty": 14, "onSuccess": "none" },
  "applies": [
    { "condition": "dread", "value": 1, "on": ["success"], "duration": "instant" },
    { "condition": "dread", "value": 2, "on": ["failure"], "duration": "instant" },
    { "condition": "dread", "value": 3, "on": ["critical_failure"], "duration": "instant" },
    { "condition": "fleeing", "on": ["critical_failure"], "duration": { "rounds": 1 } }
  ]
}
```

Um sucesso crítico não põe nada. A mesma condição pode ser listada mais de uma vez quando toda entrada diz o seu `on`, e nenhuma faixa pode ser nomeada duas vezes para a mesma condição.

#### Fora de uma luta

- **Na ficha.** O número é salvo com a condição, e uma luta começa do número que a ficha guarda. Uma condição que faz contagem regressiva a cada turno, como dread, acaba com a luta, como tudo que tem uma duração em rodadas. Uma sem `decreases` e sem duração em rodadas mantém o número depois dela.
- **O Game Master** define o número com `[sheet: who="Name" op="condition" condition="Dread" state="on" value="2"]`. Ao contrário de uma magia, isso define o número exatamente, então também pode baixá-lo. Numa condição sem `value`, o `value` do comando é ignorado e ele funciona como antes.
- **A tela da ficha** dá a uma condição com valor um número para subir ou baixar.
- **Testes fora de uma luta** leem as mesmas penalidades e a mesma regra dos tipos.

#### Limites

- `kind` só se aplica a modificadores. Um bônus já contado dentro do número da própria ficha, como armadura dentro da defesa, não tem tipo.
- Durante a luta, um número em segundo plano não faz salvaguardas até passar a valer. Quando a luta termina, as salvaguardas que contam sucessos ou falhas também são roladas para os números em segundo plano.
- Uma dissipação tira todo número que as suas magias puseram, inclusive os números em segundo plano, e deixa os números que qualquer outra coisa pôs.
- Fora de uma luta, a ficha guarda um número e uma duração para cada condição. Um número mais alto posto por alguns dias substitui um menor, e a condição acaba quando esses dias passam, mesmo onde o menor não tinha duração. De duas durações no mesmo número, a ficha guarda o que dura mais dias inteiros quando todo dia é gasto descansando, e num empate o que dura mais quando nenhum dia o é.
- Uma dissipação não distingue duas magias que o mesmo conjurador lançou no mesmo nível, então dissipar uma delas pode remover os dois números.
- `raisesMax` é recusado numa condição com valor. Aumente o máximo de saúde com uma condição própria.
- Com `appliesOneOf`, uma condição é listada uma vez, com todo resultado no seu `on`. A mesma condição não pode nomear um resultado duas vezes, sejam quais forem os seus `paidSteps`. Com `sustains`, uma condição não pode durar de modo diferente em resultados diferentes.
- Durante uma luta, os valores da própria luta substituem um comando do Game Master no passo seguinte, como acontece com qualquer valor de ficha.

<a id="dying-as-one-counter"></a>
### Morrer com um só contador

Alguns sistemas guardam o morrer como um único número que sobe e desce, e não como duas contagens de rolagens. `combat.dying` com `kind: "value"` (Capability API 1.875) executa essa regra em um combate, e a ficha guarda o resultado. O bloco nomeia três trilhas ativas da sua ficha e os números que a regra usa:

```json
"dying": {
  "kind": "value",
  "track": "dying",
  "wounded": "wounded",
  "doomed": "doomed",
  "diesAt": { "derived": "dies_at" },
  "down": { "normal": 1, "critical": 2 },
  "recovery": { "dice": { "count": 1, "sides": 20 }, "dc": 10 },
  "damageWhileDown": { "normal": 1, "critical": 2 },
  "condition": "unconscious",
  "movesInitiative": true,
  "rescue": { "pool": "hero_points" }
}
```

| Chave | O que faz |
| --- | --- |
| `track` | O contador que um personagem caído carrega. Obrigatório. |
| `wounded` | Opcional. Um segundo contador: cada vez que o morrer termina, ele sobe 1, exceto quando termina por um `rescue` ou por uma cura que diga `sparesWounded`. Um personagem que cai de novo começa a morrer tanto mais alto. |
| `doomed` | Opcional. Um terceiro contador que reduz o número que mata. Ele é zerado quando o personagem morre. |
| `diesAt` | Onde o contador mata: um número inteiro de 1 a 20, ou um valor que a sua ficha calcula, para que um talento possa aumentá-lo. |
| `down` | O valor definido para o contador quando um golpe derruba o personagem, e o valor para um acerto crítico. De 1 a 10 cada um. |
| `recovery` | O teste simples feito quando cada turno do personagem começa: um dado (`count` é sempre 1) com `sides` de 2 a 1000, contra `dc` mais o contador atual. `dc` é um número inteiro de 1 a 100 ou, a partir da Capability API 1.876, um valor que a sua ficha calcula, para que um talento possa reduzi-lo. |
| `damageWhileDown` | Quanto um golpe aumenta o contador enquanto o personagem está caído, e quanto um acerto crítico o aumenta. |
| `condition` | Opcional. A condição em que o personagem caído fica. |
| `movesInitiative` | Opcional, só `true`. Um personagem que cai joga o turno dele logo antes do turno em que caiu. |
| `rescue` | Opcional (Capability API 1.876). `pool` nomeia uma reserva viva, como pontos de herói, que é gasta inteira para manter o personagem vivo quando o contador o mataria. Não pode ser a reserva em que a saúde é guardada. |

`track`, `wounded` e `doomed` precisam ser três trilhas ativas comuns e diferentes entre si. Uma trilha de ferimentos é recusada, e também uma trilha que pode ficar oculta ou a trilha em que a saúde é guardada. Cada uma conta a partir de 0, então um `min` ou `default` diferente de 0 é recusado, e um `startFrom` também. Um `diesAt` fixo, escrito como número ou como `const`, precisa ser um número inteiro de 1 a 20 e não pode passar do máximo de `track`. Um `diesAt` que a sua ficha calcula fica limitado a esse máximo; por isso, dê à trilha de morrer um máximo pelo menos igual ao maior limite que `diesAt` pode dar. Caso contrário, o contador não consegue ler o limite, e um personagem no limite pareceria igual a um que está logo abaixo dele.

Um `recovery.dc` que a sua ficha calcula é lido da ficha do próprio personagem que está morrendo, a cada teste. Uma fração é arredondada para baixo até um número inteiro, e o resultado fica entre 1 e 100. Se a ficha não der número nenhum, `dc` é 1.

#### O que acontece com quem está morrendo

Para um membro do grupo com ficha, o combate trata o morrer assim:

| Momento | Resultado |
| --- | --- |
| Cai a 0 | O contador vai para `down.normal`, ou `down.critical` depois de um acerto crítico ou de uma falha crítica do próprio personagem numa salvaguarda contra dano que passou, mais ferido. A `condition` é aplicada, a menos que a queda o mate. |
| Cai, com `movesInitiative` | O turno dele passa para logo antes do turno em que caiu, então o primeiro teste fica a uma rodada de distância. Ninguém perde nem repete um turno. Quando a iniciativa é um `resource` ou é rolada a cada rodada (`each`), a rodada seguinte segue esses números, então o teste pode chegar antes. |
| Início do turno dele | O teste de recuperação. Atingir a dificuldade é um sucesso, e ficar abaixo dela é uma falha. Dez ou mais além dela, para qualquer lado, é um resultado crítico. A maior face do dado sobe o resultado um grau, e a menor o desce um grau. O contador muda em -2, -1, +1 ou +2. |
| Atingido enquanto caído | O contador sobe `damageWhileDown.normal`, ou `.critical` depois de um acerto crítico ou de uma falha crítica dessas. Ferido não é somado de novo. |
| O contador chega a 0 por um teste, ou alguém o estabiliza | Ferido sobe 1. Ele continua com 0 de saúde e mantém a `condition`, e não faz mais testes. |
| Atingido enquanto estável em 0 | O morrer recomeça como se ele tivesse acabado de cair, ferido incluído. |
| Curado acima de 0 | A `condition` sai, e ele age no próximo turno. Quem ainda estava morrendo tem morrendo definido como 0 e ferido aumentado em 1, a menos que a cura diga `sparesWounded`. Quem já estava estável recebeu o ferido quando o contador chegou a 0, e a cura o deixa como está. |
| O contador chega a `diesAt` menos condenado | O personagem morre. Condenado é zerado primeiro, e depois morrendo é escrito como `diesAt`, para que a ficha ainda indique morto. |
| O contador chegaria a esse limite, com `rescue` | Se a reserva tiver pelo menos 1, ela é gasta inteira e o personagem vive: o contador vai a 0, ferido fica como está, e ele fica estável com 0 de saúde e com a `condition`. Com a reserva vazia, ele morre. |
| Condenado leva o limite a 0 | Morte imediata. |

Alguns detalhes:

- **A condição permanece.** Enquanto alguém está em 0 sob esta regra, nada tira a `condition` dele: nem dano, nem um relógio que acaba, nem o fim do combate. Ela sai quando ele é curado acima de 0. Outra condição que termina com dano continua terminando.
- **O morrer começa primeiro.** Qualquer dano causado depois pela queda conta como dano sofrido enquanto caído: a queda de um voador, ou o dano de um efeito que a concentração dele continha.
- **O que um resgate cobre.** Um resgate é acionado sempre que o contador chegaria ao limite: uma queda, um golpe enquanto caído, um teste de recuperação que falhou ou uma falha crítica nos primeiros socorros. Acontece por conta própria, e o registro diz o que foi gasto. Se condenado reduz o limite até a contagem atual do personagem, ele morre e nada é gasto. O mesmo vale para um efeito que mata de uma vez, e nada é gasto num golpe que com certeza mataria de qualquer jeito. Depois de um resgate, outro golpe recomeça o morrer, como para qualquer pessoa estável.
- **O teste é simples.** Efeitos que mudam salvaguardas não o afetam.
- **Começar uma luta em 0.** Um personagem que começa o combate com 0 de saúde é lido da ficha: um contador de morrendo acima de 0 é mantido, e um contador 0 é estável só onde a ficha traz a marca de estável. Caso contrário, ele começa a morrer em `down.normal` mais ferido, como se tivesse acabado de cair. Um contador de morrendo deixado em um personagem com saúde acima de 0 é zerado quando o combate começa, sem somar ferido. Um membro do grupo que é uma criatura do bestiário com ficha segue a mesma regra.
- **Oponentes e aliados sem ficha.** Um oponente em 0 está fora, como em qualquer combate, e o mesmo vale para um aliado que luta com um bloco de estatísticas sem ficha.
- **Ninguém em pé.** O combate está perdido assim que ninguém do grupo está em pé, mesmo com um membro ainda morrendo. Ele continua só enquanto um membro morrendo tiver um `regenerates` que funciona em 0, o que pode levantá-lo de volta quando o turno dele começa.
- **Morte instantânea.** Sob esta regra, a força de um golpe nunca mata por si só. Um golpe só mata se levar o contador ao limite. `instantDeath` pertence a `kind: "saves"` e não é lido aqui.
- **Held Ground.** Enquanto Held Ground está ativo, os personagens que ele derruba ficam estáveis. Quando ele termina durante um combate e sua liberação os derruba, eles começam a morrer na hora, e nada é rolado pelo que devem (uma liberação que não os derruba os mata). Fora de combate, uma dívida de Held Ground é paga com salvaguardas contra a morte, que esta regra não rola; por isso o Game Master é avisado e a resolve, como para um conjunto de regras sem regra de morte.

Fora de combate, a mesma regra vale para os comandos de ficha do Game Master, o **botão de descanso**, os itens usados e os itens que ferem ao toque. Ferir alguém em 0 aumenta o morrendo, e o mesmo faz cada dano que uma condição causa com o passar dos dias: três dias que o ferem cada um aumentam o contador três vezes, passem eles juntos ou um de cada vez, e o dano que o leva a 0 inicia o morrer. Curá-lo encerra o morrer e aumenta ferido se ele ainda estava morrendo, e um personagem morto não é curado nem recuperado por descanso com um comando comum. Dentro de uma resposta do Game Master, uma queda conta uma vez, não importa como seja escrita: morrendo sobe pelo maior entre o número que o Game Master escreveu à mão e o da própria regra, nunca pela soma. As edições do próprio jogador na ficha não ativam a regra, embora uma ficha no limite ainda indique morto. A saúde guardada em uma trilha, e não em uma reserva, não é resolvida fora de combate, como no tipo saves.

`rescue` e `sparesWounded` também valem ali. O dano é aplicado na ordem em que foi escrito, então, depois que um resgate gasta a reserva, o dano posterior a encontra vazia. Enquanto um personagem está morrendo, o resumo da ficha para o Game Master traz o contador com o limite e o número que o próximo teste de recuperação dele precisa alcançar: "Dying 2 of 4 (recovery DC 12)". Um personagem que não pode mais ser salvo por outro motivo, como um nível com `defeats`, não recebe esse número.

O que fica com o Game Master:

- Gastar uma reserva para sair do morrer antes que ele mate. `rescue` só age no limite.
- Morte instantânea por um único golpe enorme. A regra não lê `instantDeath`.
- Ferido terminando depois de um tratamento ou de um descanso. Isso acontece fora do combate.
- Ataques não letais e regeneração que mantém o morrendo abaixo da morte.
- Testes de recuperação dos oponentes.
- Testes de recuperação na história, que o Game Master pode conduzir escrevendo morrendo para cima ou para baixo à mão.

Um conjunto de regras que usa a chave declara Capability API 1.875, e um Engine mais antigo o recusa. Um `recovery.dc` lido da ficha, `rescue`, `sparesWounded`, e o `recoveryDc` e o `raisesDying` de uma disputa exigem a 1.876.

<a id="first-aid-and-healing-that-spares-wounded"></a>
#### Primeiros socorros e cura que não aumenta ferido

Primeiros socorros são uma disputa contra o número de recuperação do próprio personagem que está morrendo (Capability API 1.876). `recoveryDc` é somado ao que ele precisaria alcançar agora num teste de recuperação:

```json
{
  "id": "first_aid",
  "label": "Administer First Aid",
  "budget": "actions",
  "actions": 2,
  "attacker": { "checks": ["medicine"] },
  "targets": "ally",
  "targetDying": true,
  "recoveryDc": 5,
  "onWin": { "stabilizes": true },
  "onCriticalLoss": { "raisesDying": 1 }
}
```

Para alguém com morrendo 2 e `dc` 10, é um teste contra 17. Um sucesso o deixa estável, e ferido sobe 1 como de costume. Uma falha crítica sobe o morrendo dele em 1, o que pode matá-lo ou acionar um `rescue`.

- **`recoveryDc`** é um número de 0 a 100. Exige `"targetDying": true` e uma regra de morrer com `kind: "value"`, e toma o lugar de `defender`, `difficulty` e `defenderDc`. O combate só oferece a disputa contra alguém que está morrendo e ainda não está estável.
- **`onCriticalLoss.raisesDying`** é um número inteiro de 1 a 10. Exige as mesmas duas coisas e uma luta com quatro resultados (`attackRoll.outcomes` definido como `"resolution"`), como tudo em `onCriticalLoss`. Pode aparecer sozinho ou ao lado de `appliesToActor`.
- **Ferramentas necessárias.** Um item vestido pode manter uma condição em quem o veste (`worn.keepsOn`), e o `actorHolds` da disputa pode pedir essa condição, de modo que os primeiros socorros só são oferecidos a quem tem as ferramentas à mão.

Uma cura que encerra o morrer sem aumentar ferido diz `"sparesWounded": true`, numa entrada do catálogo ou no uso de um item. Essa chave é recusada em qualquer coisa que não seja um `heal` e num conjunto de regras cuja regra de morrer não tem `wounded`.

<a id="turns-actions-and-contests"></a>
## Turnos, ações e disputas

Estas seções explicam o que um turno pode gastar e as manobras que são disputas em vez de ataques.

<a id="later-attacks-and-actions-that-cost-more"></a>
### Ataques posteriores e ações que custam mais

Alguns sistemas dão três ações a um turno, fazem algumas ações custarem duas delas e aplicam uma penalidade a cada ataque depois do primeiro. Dois grupos de chaves definem essas regras, e os dois exigem Capability API 1.856. Estas regras de custos se aplicam a todo conjunto de regras, quer ele escreva alguma destas chaves ou não:

- Um teleporte junto de um golpe grátis custa o que custa o teleporte quando o golpe vem primeiro.
- Uma magia grátis lançada por meio de uma que duplica outras custa o que essa custa.
- Uma variante de uma magia sem linha própria numa lista, lançada por uma criatura, liberada por uma condição ou guardada num item ou numa criatura, gasta o orçamento da lista da sua magia.
- O dano esperado de uma `sequence` deixa de fora uma etapa seguinte cujo primeiro ataque não alcança esse alvo, e um ataque feito só no ar (`whileFlying`) por uma criatura no chão. Um oponente que escolhe uma ação lê esse número.
- Uma `sequence` feita só de ataques `whileFlying` não é oferecida a uma criatura no chão.

#### Uma penalidade nos ataques posteriores

Escreva `multipleAttack` dentro de `attackRoll`. O primeiro ataque de um turno não recebe penalidade, o segundo recebe o primeiro passo, o terceiro recebe o segundo passo, e o último passo se repete para todo ataque depois desse.

```json
"combat": {
  "attackRoll": {
    "dice": { "count": 1, "sides": 20 },
    "multipleAttack": {
      "steps": [-5, -10],
      "lighter": { "column": "nimble", "steps": [-4, -8] }
    }
  }
}
```

- **O que conta como ataque.** Qualquer coisa que role para acertar: uma arma, uma magia de ataque, a ação de uma criatura, cada ataque dentro de uma `sequence` e uma disputa marcada como `strike`. A penalidade de uma disputa recai só na rolagem de quem ataca, nunca na do defensor.
- **Um ataque, quantos alvos forem.** Um único uso que mira vários alvos, ou cobre uma área, é um ataque. Toda rolagem nele recebe a mesma penalidade.
- **Só no próprio turno de quem ataca.** Um ataque feito como reação durante o próprio turno conta como qualquer outro. Um ataque feito fora do próprio turno não recebe penalidade e não é contado, a menos que tenha sido preparado (veja o próximo ponto). Ações de covil e ações lendárias também não recebem penalidade nem são contadas.
- **Um ataque preparado** ocupa o lugar que tinha quando quem o usa o preparou, e recebe a penalidade desse lugar, mesmo quando dispara no turno de outra pessoa. Preparado depois de um ataque, ele é o segundo ataque. Um ataque feito depois de preparar não muda isso.
- **Um ataque guardado para um turno posterior** conta uma vez, quando acerta, e não no turno em que começou.
- **Ataques mais leves.** O ataque em curso decide quais passos ele recebe. Marque uma arma com uma coluna de sim ou não e nomeie essa coluna em `lighter.column`, ou escreva `lighter: true` no `mechanics` de uma entrada de catálogo, na ação de uma criatura ou no `attack` de um item. Escrever `lighter` em qualquer lugar sem `lighter.steps` é recusado.
- **Só com dados somados.** Uma luta `dice-pool` ou `symbol-pool` recusa `multipleAttack`.
- **O que um jogador vê.** As chances no menu, as chances numa janela e as chances que um oponente avalia incluem a penalidade. O registro a nomeia pelo lugar dela no turno: "12 + 9 - 5 (second attack) = 16", depois "third attack", depois "attack 4" e assim por diante.

#### Uma ação que custa mais de um

Dar um preço a uma ação com `actions`, um número inteiro de 1 a 10. De onde vem o preço, a primeira correspondência vence:

1. O `actions` da própria entrada: o `mechanics` de uma entrada de catálogo, o `use` de um item, a ação de uma criatura ou uma disputa.
2. A coluna `actions` da lista de habilidades: `{ "list": "knacks", "budget": "beats", "actions": { "column": "beats" } }` em `combat.abilities` lê o preço de cada linha da sua coluna `beats`. Uma coluna só conta como número inteiro de 1 a 10. Um campo em branco, um 0 ou qualquer outra coisa é lido como 1.
3. Um.

Como um preço é pago:

- **Tudo de um só orçamento.** Uma ação só é oferecida enquanto um orçamento comportar o preço inteiro. Ações extras que uma condição soma ao orçamento da própria ação contam, porque estão nesse orçamento. Um orçamento que uma condição concede é separado: ele nunca é somado ao da própria pessoa, então paga a ação só quando comporta o preço inteiro sozinho.
- **Vários ataques num só gasto.** Onde uma lista de ataques compra vários ataques com um gasto (`strikes`), o preço é do gasto, e os ataques restantes continuam grátis.
- **Ações padrão.** `standardCosts` dá preço a elas pelo nome: `"standardCosts": { "ready": 2 }`. Uma ação padrão que uma entrada concede em outro orçamento ainda custa um desse orçamento, diga o que disser a coluna `actions` da linha dessa entrada.
- **Ready.** Só uma ação que custa um pode ser preparada, e prepará-la custa `standardCosts.ready`. A reação que dispara a ação preparada custa um.
- **Conjurações mantidas e demoradas.** Uma conjuração mantida até o turno seguinte, ou que leva vários turnos, paga o próprio preço toda vez que paga.
- **Ações que sempre custam um.** Manutenção (`sustains`), mover uma zona, se livrar de algo e pegar algo custam um.
- **O que um jogador vê.** Uma opção que custa mais de um diz isso, "Spends 2 × Beat", e a marca de orçamento dela mostra o número. O menu do Game Master diz o mesmo. Um oponente compara o valor de uma opção de duas ações por ação, para não trocar dois bons ataques por uma magia que vale só um pouco mais que um ataque. Uma recusa diz que o orçamento ficou abaixo do preço, não só que estava vazio.

#### Um turno de três ações

Este exemplo transforma o orçamento `act` do Ember Roads em três beats por turno (o id continua `act`, porque as disputas e o Second Breath o gastam e o concedem por esse id). Ele tem uma magia que custa dois deles, uma faca leve e um Ready que custa dois. Ele mostra só as chaves que estas duas regras tocam; o restante do bloco é como no bloco do Ember Roads acima. Ele está escrito para uma ficha cuja lista `gear` tem as colunas nomeadas em `attacks` e uma coluna `nimble` de sim ou não, e cuja lista `knacks` tem uma coluna numérica `beats`.

```json
"combat": {
  "attackRoll": {
    "dice": { "count": 1, "sides": 20 },
    "multipleAttack": {
      "steps": [-5, -10],
      "lighter": { "column": "nimble", "steps": [-4, -8] }
    }
  },
  "economy": {
    "budgets": [
      { "id": "act", "label": "Beat", "per": "turn", "count": 3 },
      { "id": "answer", "label": "Answer", "per": "round", "count": 1 }
    ]
  },
  "standard": ["dodge", "ready"],
  "standardCosts": { "ready": 2 },
  "readying": { "budget": "answer" },
  "attacks": [
    {
      "list": "gear",
      "budget": "act",
      "name": "name",
      "toHit": { "ability": { "column": "swing" } },
      "damage": { "dice": { "column": "damage" }, "ability": { "column": "swing" }, "type": { "column": "harm" } }
    }
  ],
  "abilities": [{ "list": "knacks", "budget": "act", "actions": { "column": "beats" } }]
}
```

Uma entrada na lista `knacks` que rola para acertar e escreve o próprio preço, que vem antes da coluna `beats`:

```json
{
  "id": "ember-lance",
  "label": "Ember Lance",
  "rows": [{ "list": "knacks", "values": { "name": "Ember Lance" } }],
  "mechanics": {
    "kind": "attack",
    "attackRoll": true,
    "amount": { "dice": "3d6" },
    "damageType": "fire",
    "actions": 2
  }
}
```

Dois turnos com estas regras:

| Beats restantes | Ataque | Penalidade na rolagem |
| --- | --- | --- |
| 3 | Ember Lance, 2 beats, o primeiro ataque | nenhuma |
| 1 | Um golpe de espada, o segundo ataque | -5 |

| Beats restantes | Ataque | Penalidade na rolagem |
| --- | --- | --- |
| 3 | Um golpe de faca, o primeiro ataque | nenhuma |
| 2 | Um golpe de faca, o segundo ataque | -4 |
| 1 | Um golpe de espada, o terceiro ataque | -10 |

A espada não está marcada como `nimble`, então recebe o passo comum do terceiro ataque, seja qual for o passo que a faca recebeu antes. Com um beat a menos por causa de uma condição, o turno comporta dois: o Ember Lance ainda é oferecido, e nada depois dele. Ready custa dois beats, então é oferecido com dois ou três restantes, e pode guardar um ataque de um beat, mas não o Ember Lance. Um golpe de espada preparado depois de um ataque no turno do personagem dispara com -5, no turno de outra pessoa. Preparado primeiro, com o golpe feito depois, ele dispara sem penalidade. Uma ação de covil, ou uma conjuração lendária, é feita num turno emprestado: ela recebe beats suficientes para pagar o próprio preço, seja o que for que o turno da criatura deixou, e não recebe penalidade, mesmo depois de três ataques dela mesma.

<a id="contests-grabbing-shoving-breaking-free"></a>
### Disputas: agarrar, empurrar, se soltar

Alguns movimentos não são um ataque contra uma defesa, mas uma disputa: os dois lados rolam, e o maior resultado vence. Agarrar alguém, derrubá-lo ou empurrá-lo para longe e se soltar funcionam todos assim, então um conjunto de regras declara cada um deles como dados:

```json
"checks": [
  { "id": "brawn", "label": "Brawn", "value": { "abilityMod": "brawn" } },
  { "id": "wits", "label": "Wits", "value": { "abilityMod": "wits" } }
],
"contests": [
  {
    "id": "grab",
    "label": "Grab",
    "budget": "act",
    "attacker": { "checks": ["brawn"] },
    "defender": { "checks": ["brawn", "wits"] },
    "onWin": { "applies": [{ "condition": "held" }] }
  },
  {
    "id": "break_free",
    "label": "Break free",
    "budget": "act",
    "attacker": { "checks": ["brawn", "wits"] },
    "defender": { "checks": ["brawn"] },
    "from": { "holding": "held" },
    "onWin": { "ends": [{ "condition": "held", "on": "actor" }] }
  },
  {
    "id": "shove",
    "label": "Shove back",
    "budget": "act",
    "attacker": { "checks": ["brawn"] },
    "defender": { "checks": ["brawn"] },
    "ties": "attacker",
    "onWin": { "push": 4 }
  }
]
```

- **`checks`** são os números que uma disputa lê, cada um um valor da ficha, lido uma vez quando a luta começa, como uma defesa ou uma salvaguarda. Uma criatura escrita com números simples define os próprios (`"checks": { "brawn": 2 }`); uma com ficha os lê dela. Até 16 (mais de doze exige Capability API 1.686).
- **A rolagem.** Os dois lados rolam seus `attackRoll.dice` e somam o melhor dos testes que podem usar ali (`attacker.checks`, `defender.checks`). O maior total vence; um empate fica com o defensor, a menos que `ties` diga `"attacker"`. O registro mostra os dois lados: "Juno tries Grab on Ash-hound: 12 (6 + 6) + 3 = 15 with Brawn against 2 (1 + 1) + 2 = 4 with Brawn, and wins."
- **Vencer** faz o que `onWin` diz, pelo menos uma coisa:
  - `applies` impõe condições a quem perde, com o vencedor como origem, então uma condição que você marca com `endsWhenSourceDown` termina quando quem está segurando cai. `rounds` define quantas rodadas a condição dura; sem isso, ela dura até que algo a encerre. `endsAway: { "beyond": 5 }` (Capability API 1.879) a encerra quando a distância entre quem perdeu e o vencedor ultrapassa esse valor, na sua unidade de distância, como quando um empurrão tira uma criatura agarrada do alcance.
  - `ends` remove condições do ator ou do alvo.
  - `stabilizes`, `both` e `damage`: veja [Disputas](ruleset-mechanics.md#contests) e `damage` abaixo.
  - `push` move quem perde diretamente para longe do vencedor, essa distância na sua unidade, parando antes de qualquer coisa sólida, de alguém de pé, da borda do tabuleiro e de um canto apertado demais para passar. É movimento forçado: não gasta movimento de quem é empurrado, e ninguém o golpeia por isso. Uma luta sem tabuleiro não move ninguém. Perder uma disputa, como um agarrão falhado, não faz nada. Uma falha crítica pode fazer algo numa luta com quatro resultados: veja Rolada contra a dificuldade própria do alvo, abaixo.
- **`from: { "holding": "held" }`** faz uma disputa mirar só em quem impôs essa condição ao ator e a coloca no menu só enquanto o ator tem a condição: é assim que se expressa se soltar.
- **`freeSlot: { "slot": "hands" }`** (Capability API 1.879) oferece a disputa só enquanto o ator tem um espaço desse tipo de item livre, como agarrar em 5e exige uma mão livre. O espaço é um dos seus `items.slots`. Uma criatura sem ficha sempre conta como tendo um livre.
- **`reach`**, na sua unidade de distância, é até onde ela alcança; a célula vizinha, quando você o omite. `reach` e `push` exigem `combat.distance`.
- **`strike: true`** permite que ela ocupe o lugar de um ataque quando uma ação compra vários, como faz um ataque: escolhida primeiro, gasta o orçamento e deixa o restante dos ataques disponíveis; escolhida com ataques disponíveis, custa um deles. A referência 5e agarra e empurra assim. Uma disputa `strike` também conta como um ataque para `combat.attackRoll.multipleAttack`, e a rolagem de quem ataca recebe a penalidade. A rolagem do defensor nunca recebe.
- **`actions`** (Capability API 1.856) é quanto do seu orçamento gasta um uso da disputa: um número inteiro de 1 a 10, um quando omitido.
- **No menu**, uma disputa tem seu próprio grupo e informa sua chance de vencer. Um oponente jogado pelo Engine avalia as disputas como as outras opções, mas dá pouco valor a elas: um agarrão ou um empurrão prepara ações posteriores, e se soltar vale mais, mas só enquanto o oponente estiver agarrado. Um Game Master que interpreta um oponente escolhe uma no mesmo menu.
- Um oponente que um Game Master inventa tem seus testes limitados ao seu nível, como sua chance de acertar.

Disputas exigem Capability API 1.43 num conjunto empacotado.

<a id="rolled-against-the-targets-own-dc"></a>
#### Rolada contra a dificuldade própria do alvo

Em alguns sistemas, o alvo de uma rasteira ou de uma ameaça não rola nada. Quem age faz um teste contra um número montado a partir da salvaguarda ou do teste do próprio alvo, e o teste tem quatro resultados possíveis. Escreva `defenderDc` no lugar de `defender` ou `difficulty`. Numa luta que lê quatro resultados, diga o que um sucesso crítico faz com `onCriticalWin` e o que uma falha crítica faz com `onCriticalLoss`. Toda chave desta parte exige Capability API 1.862, `value` e `damage` inclusive.

Este exemplo é uma rasteira e uma ameaça no estilo 2e. A ficha tem as salvaguardas `reflex` e `will`, `combat.checks` tem `athletics` e `intimidation`, `frightened` é uma condição com `value`, a luta lê quatro resultados como em [Quatro graus de sucesso](#four-degrees-of-success), e `combat.distance` está definido, já que o `reach` de Demoralize precisa dele:

```json
"contests": [
  {
    "id": "trip",
    "label": "Trip",
    "budget": "action",
    "strike": true,
    "attacker": { "checks": ["athletics"] },
    "defenderDc": { "save": "reflex" },
    "onWin": { "applies": [{ "condition": "prone" }] },
    "onCriticalWin": {
      "applies": [{ "condition": "prone" }],
      "damage": { "dice": "1d6", "type": "bludgeoning" }
    },
    "onCriticalLoss": { "appliesToActor": [{ "condition": "prone" }] }
  },
  {
    "id": "demoralize",
    "label": "Demoralize",
    "budget": "action",
    "reach": 30,
    "attacker": { "checks": ["intimidation"] },
    "defenderDc": { "save": "will" },
    "onWin": { "applies": [{ "condition": "frightened", "value": 1 }] },
    "onCriticalWin": { "applies": [{ "condition": "frightened", "value": 2 }] }
  }
]
```

A dificuldade é 10 mais o bônus do alvo nessa salvaguarda. Um guerreiro com Athletics +7 passa uma rasteira num alvo com Reflex +5, então a dificuldade é 15:

| Dado | Total | Resultado | O que acontece |
| --- | --- | --- | --- |
| 18 | 25 | Sucesso crítico | O alvo cai no chão e sofre 1d6 bludgeoning |
| 8 | 15 | Sucesso | O alvo cai no chão |
| 7 | 14 | Falha | Nada |
| 1 | 8 | Falha crítica | O guerreiro cai no chão |

O total de 8 erra por 7, o que é uma falha, e o 1 natural o move uma faixa para baixo. Trip é uma disputa `strike`, então um segundo ataque no mesmo turno recebe o -5 de `multipleAttack`: um dado de 8 no segundo ataque dá um total de 10, uma falha. O registro imprime a rolagem e a faixa: "Juno tries Trip on Ash-hound: 18 + 7 = 25 with Athletics against Reflex DC 15, Critical success: succeeds."

- **`defenderDc`** é `{ "save": <save id> }` ou `{ "check": <id in combat.checks> }`, com um `base` opcional de 0 a 100 (10 quando omitido). A dificuldade é `base` mais o número do alvo nessa salvaguarda ou nesse teste no momento da disputa. Um alvo sem número para ela conta 0.
- **O que a dificuldade conta.** Contam os modificadores de condição do alvo nessa salvaguarda ou nesse teste, números fixos e valores lidos da ficha dele com `add`, e modificadores do mesmo tipo contam como em [Números do mesmo tipo](#numbers-of-one-kind). Nada que pertença a uma rolagem conta, porque o alvo não faz nenhuma: dados somados a uma rolagem, vantagem ou desvantagem, um bônus guardado para depois de uma rolagem, cobertura e falhar uma salvaguarda sem rolar.
- **Uma das quatro.** Uma disputa nomeia uma entre `defender`, `difficulty`, `defenderDc` e `recoveryDc` (veja [Primeiros socorros e cura que não aumenta ferido](#first-aid-and-healing-that-spares-wounded)). `defenderDc` e `recoveryDc` são recusados numa luta `dice-pool` ou `symbol-pool`, que não tem um total para alcançá-los, e numa disputa com `pulls` ou `from`, que é rolada contra a dificuldade de escapar da sua imobilização.
- **Numa luta com dois resultados**, quem age vence com um total que alcança a dificuldade, como com `difficulty`. `ties` não se aplica.
- **Numa luta com quatro resultados** (`attackRoll.outcomes` definido como `"resolution"`), uma disputa com `defenderDc`, `onCriticalWin` ou `onCriticalLoss` lê as faixas de `resolution.outcomes` pela sua margem sobre a dificuldade, um 20 ou 1 natural inclusive. As duas faixas de sucesso vencem, e as duas de falha perdem. Uma disputa `difficulty` sem nenhuma dessas chaves é vencida ou perdida como antes, sem faixa.
- **`onCriticalWin`** aceita as mesmas chaves de `onWin` e as executa no lugar de `onWin` num sucesso crítico. Sem ele, um sucesso crítico faz o que `onWin` diz.
- **`onCriticalLoss`** é `{ "appliesToActor": [...] }`: de uma a oito condições, cada uma `{ "condition", "rounds", "value" }`, com só `condition` obrigatório, postas em quem age numa falha crítica, com essa pessoa como origem. Uma falha comum não faz nada. Contra alguém que está morrendo, ela também pode dizer `raisesDying`.
- **Onde as chaves críticas funcionam.** `onCriticalWin` e `onCriticalLoss` exigem uma luta com quatro resultados e uma disputa rolada contra `defenderDc`, `difficulty` ou `recoveryDc`. São recusadas numa luta com dois resultados, numa disputa com `defender`, em que o alvo rola, e numa disputa com `pulls` ou `from`.
- **Depois da rolagem.** A faixa é lida depois que toda mudança posterior à rolagem foi feita, como um bônus guardado somado ou um dado retirado. Um resgate que define um resultado falho como sucesso dá um sucesso comum, nunca um crítico. Um bônus guardado e um dado contado como 20 movem o total como qualquer outra mudança, então qualquer um dos dois pode chegar a um sucesso crítico.
- **`value`** numa entrada `applies` de `onWin`, `onCriticalWin` ou `appliesToActor` põe a condição nesse número, como o `applies` de uma ação (veja [Condições com valor](#conditions-with-a-value)). A condição precisa declarar um `value`, e o número não pode passar do `max` dela. Uma entrada de `both.applies` também pode ser escrita `{ "condition": "frightened", "value": 2 }`, sem `rounds`. Um ID simples continua funcionando ali.
- **`damage`** em `onWin` ou `onCriticalWin` é `{ "dice", "flat", "type" }`, com dados, uma quantidade fixa ou ambos. Quando o bloco lista `combat.damageTypes`, `type` precisa ser um deles. O alvo o recebe como uma quantidade simples, depois das condições do resultado e do empurrão. O que o alvo resiste, ao que é vulnerável ou imune conta. Não é um acerto: não abre nenhum momento `hit`, não dispara nenhum adicional e nunca é dobrado num crítico.
- **No menu**, a disputa mostra uma chance de vencer: um sucesso e um sucesso crítico juntos. Um oponente que o Engine conduz pesa os quatro resultados: o dano, o que cada sucesso põe e o que uma falha crítica poria no próprio oponente.
- **O registro** nomeia a salvaguarda ou o teste contra o qual a disputa foi rolada e a sua dificuldade. Numa luta com quatro resultados, nomeia também a faixa, com o rótulo que o seu conjunto de regras dá a ela.

<a id="creatures-and-opponents"></a>
## Criaturas e oponentes

Estas seções explicam os oponentes enfrentados numa luta, escritos ou inventados.

<a id="creatures-a-bestiary-a-fight-reads"></a>
### Criaturas: um bestiário que o combate lê

Um catálogo que declara `"holds": "creatures"` contém oponentes em vez de linhas de ficha. Ele não alimenta nenhuma lista, o seletor do editor de fichas nunca o oferece e todos os seus números usam as chaves que seu bloco `combat` já declara. Ele precisa de um bloco `combat` e de uma escala `threat`, pois uma criatura é classificada em um dos seus próprios níveis.

```json
{
  "id": "road_trouble",
  "label": "Road trouble",
  "holds": "creatures",
  "filters": [{ "id": "tier", "label": "How bad", "type": "text" }],
  "entries": [
    {
      "id": "rust-jackal",
      "label": "Rust Jackal",
      "summary": "A lean thing that lives on the metal roads.",
      "filters": { "tier": "Pack trouble" },
      "creature": {
        "health": { "dice": "3d6" },
        "defense": 6,
        "initiativeModifier": 1,
        "speed": 16,
        "abilities": { "brawn": 1, "wits": 0, "heart": -1 },
        "tier": "pack",
        "actions": [
          {
            "id": "bite",
            "name": "Bite",
            "budget": "act",
            "toHit": 2,
            "damage": { "dice": "1d6", "flat": 1, "type": "cut" },
            "reach": 2
          },
          {
            "id": "worry",
            "name": "Worry",
            "budget": "act",
            "toHit": 2,
            "damage": { "dice": "1d4", "type": "cut" },
            "applies": [{ "condition": "shaken", "duration": { "rounds": 2 } }]
          },
          {
            "id": "snap_and_worry",
            "name": "Snap and worry",
            "budget": "act",
            "sequence": [
              { "action": "bite", "times": 1 },
              { "action": "worry", "times": 1 }
            ]
          }
        ]
      }
    }
  ]
}
```

As chaves abaixo servem para escrever uma criatura com números diretos. Uma escrita nos termos do seu próprio conjunto de regras, como `sheet`, obtém `health`, `defense`, `initiativeModifier`, `speed`, `abilities`, `saves`, `checks`, `soak` e `hardness` dessa ficha (veja "Uma criatura escrita nos termos do seu conjunto de regras", abaixo).

- `health`: um número, ou `{ "dice": "3d6", "flat": 2 }`, rolado uma vez quando o combate é criado. Uma previsão lê a média, para que um menu nunca prometa um dado que ninguém rolou.
- `defense`, `initiativeModifier`, `speed`: contra o que um ataque é rolado, o que é somado à iniciativa (ou, quando a iniciativa é rolada como reserva, quantos dados ela rola) e quanto ela anda em um turno, na sua própria unidade de distância.
- `abilities` e `saves`: usam como chaves os identificadores de atributos e salvaguardas que sua ficha declara. Uma salvaguarda ausente é lida como zero.
- `checks`: o que ela soma numa disputa, com os IDs de `combat.checks` como chaves. Um que ela não nomeia é lido como zero. Capability API 1.43.
- `soak`: só numa luta `dice-pool`, o que ela absorve: `all` para qualquer dano, `byKind` para um tipo da sua trilha de saúde. Capability API 1.47.
- `hardness`: quando a iniciativa é um número que os ataques movem, um golpe que gasta cujos dados ficam abaixo dela não faz nada. Capability API 1.56.
- `speeds` e `hover`: como ela se move além de andar (veja Outras formas de se mover, em Posições). Capability API 1.113.
- `shield: true`: as mãos dela estão ocupadas, então a alternativa `twoHanded` de uma ação não vale. Capability API 1.102.
- `size`: um dos `combat.sizes`, pelo ID, que o `maxSizeAbove` de uma disputa lê (veja Tamanhos e CDs de fuga). Capability API 1.103.
- `type` e `tags`: um dos `combat.creatureTypes.types` e até oito das `tags` dele, pelo ID, que os testes de alvo leem (veja Tipos de criatura e testes de alvo). Capability API 1.168.
- `resist`, `vulnerable`, `immune`: tipos de dano, comparados sem distinguir maiúsculas, e validados contra `combat.damageTypes` quando você declara algum. Uma entrada `resist` ou `immune` também pode dizer o que a atravessa, `{ "type": "tearing", "except": ["silver"] }`: um golpe de uma arma que tenha uma dessas tags de item é recebido por inteiro (Capability API 1.55, veja [Armas numa luta](ruleset-items.md#weapons-in-a-fight)), assim como uma ação cujo `damage.qualities`, ou uma entrada de catálogo cujo `mechanics.qualities`, nomeie uma delas (Capability API 1.101). `conditionImmunities` nomeia suas próprias condições, ou uma trilha que seus `combat.levels` leem (Capability API 1.115).
- `tier`: a qual patamar de `combat.threat` ela pertence.
- `loot` (Capability API 1.63): o ID da tabela de loot que uma luta vencida rola para ela (veja [Loot](ruleset-items.md#loot)).
- `inventory` (Capability API 1.795): o que ela pode carregar quando uma luta começa, até 16 linhas. Cada linha nomeia um dos seus itens (`item`, como `<catalog>/<entry>`) ou uma das suas tabelas de loot (`table`), com `chance` (em cem, padrão 100) e `count` (um número ou dados, padrão 1; uma tabela é rolada essa quantidade de vezes). Um `item` que não é um dos seus itens, como uma magia, é recusado. Ela usa o que pode na luta: uma criatura com uma `sheet` usa seus itens como um membro da equipe, e um bloco de estatísticas simples usa um item cujo `use` se esgota ao ser usado e não lê nada de quem o usa (uma poção, um óleo). O que sobra cai quando ela é derrotada, junto com seu `loot`; uma que foge leva tudo consigo. O Game Master pode, em vez disso, dar a um oponente um inventário próprio (`carrying` no encontro), que substitui essas linhas.
- `traits`: pares curtos de nome e texto mostrados ao Game Master. Nunca são resolvidos; portanto, qualquer coisa com números pertence a uma ação.
- `signaturePoints`: pontos devolvidos no início do próprio turno, gastos em ações `signature`.
- `riders`: até quatro, iguais ao `rider` de uma entrada de catálogo, escritos no bloco. Cada um é `{ "id": "pack", "name": "Pack", "on": "hit", "oncePer": "turn" | "round" | "own-turn", "amount": { "dice": "1d6" } }`, com um `type` opcional, um `when` opcional e um `actions` opcional que nomeia em quais ações do próprio bloco ele dispara. O efeito adicional de um bloco não lê listas de ficha; por isso, `sources` e `requires` são as duas chaves que ele não possui. Uma criatura escrita como ficha recebe os efeitos adicionais de suas listas, exatamente como um personagem.
- `actions`: até dezesseis (doze antes da Capability API 1.754), cada uma com seu próprio `id`. Uma ação carrega o que um bloco de estatísticas escrito à mão carrega (`toHit`, `autoHit`, `damage`, `save`, `applies`, `targetCount`, `reach`, `range`, `area`), mais as chaves abaixo. `reach` indica até onde ela golpeia, `range` até onde é arremessada ou disparada e `area` a forma em que atinge, tudo na sua própria unidade de distância; `range` pode ser um número simples ou `{ "normal": 30, "long": 120 }` quando ainda alcança mais longe com uma penalidade, e `area` é `{ "shape": "burst" | "cone" | "line" | "box" | "wall", "size": n, "friendlyFire": false }` (veja Posições; uma `wall` precisa de uma `zone`):
  - `uses`: `{ "per": "encounter" | "day", "count": n }`. Quando se esgotam, a ação sai do menu.
  - `recharge`: `{ "dice": { "count": 1, "sides": 6 }, "from": 5 }`. Ela começa o combate disponível, é gasta ao ser usada e rola no início do próprio turno da criatura: `from` ou mais a recupera. O registro contém os dados nos dois casos.
  - `damage.alternatives` (Capability API 1.102): até quatro quantidades que ela causa no lugar da primeira, cada uma `{ "when": ..., "dice": "1d10", "flat": 3 }`, vencendo a primeira que valer. O tipo, as cláusulas e as qualidades continuam sendo os da ação. `"when": "twoHanded"` vale a menos que a criatura tenha `"shield": true`, que é o "or 8 (1d10 + 3) slashing damage if used with two hands" de 5e; `"when": { "selfHealthAtMost": 0.5 }` vale enquanto a saúde dela for no máximo essa fração do máximo, que é o "or 5 (2d4) piercing damage if the swarm has half of its hit points or fewer" de um enxame. A previsão do menu e o golpe a leem como está.
  - `sequence`: outras ações do mesmo bloco, em ordem, cada uma com seu próprio alvo. **É assim que se escreve uma criatura que golpeia duas vezes em uma ação.** Um orçamento paga a sequência inteira. Uma sequência não tem ataque nem dano próprios e nunca pode nomear outra sequência.
  - `actions` e `lighter` (Capability API 1.856): `actions` é quanto do seu orçamento gasta um uso, um número inteiro de 1 a 10 (um quando omitido), e `lighter: true` faz os ataques dela usarem os passos `lighter` de `combat.attackRoll.multipleAttack`. Uma sequência é paga uma vez, pelas próprias `actions`, e as ações que ela nomeia não são cobradas de novo. Uma ação `free`, `signature` ou `lair` não gasta orçamento, então não leva `actions`. Veja [Ataques posteriores e ações que custam mais](#later-attacks-and-actions-that-cost-more).
  - `signature`: `{ "cost": n }`, comprada com os pontos da própria criatura em vez de um orçamento e apenas enquanto outra pessoa age: o combate a oferece na janela entre um turno e o seguinte (veja Janelas).
  - `reaction`: o mesmo objeto que o `mechanics.reaction` de uma entrada de catálogo (veja Janelas): a ação não aparece no menu de nenhum turno e é oferecida no momento que ela nomeia. Uma reação não é também uma ação característica, e nenhuma sequência pode incluir uma.
  - `self: true`: ela atinge a própria criatura em vez de outra pessoa, e por isso não aceita `targetCount` nem `area`. Ambos exigem Capability API 1.46. Um Parry é as duas coisas, com uma condição `parrying` que soma 2 à defesa:

    ```json
    {
      "id": "parry",
      "name": "Parry",
      "budget": "reaction",
      "self": true,
      "reaction": { "on": "hit" },
      "applies": [{ "condition": "parrying", "duration": { "rounds": 1 }, "endsAfter": "attacked" }]
    }
    ```
- Uma salvaguarda precisa de uma dificuldade na própria ação: `save.difficulty` para uma salvaguarda imposta pela ação, ou `saveDifficulty` para uma condição que termina com uma salvaguarda quando a ação não tem a sua própria. Uma ação de bloco é escrita com números simples mesmo em uma criatura com ficha; portanto, esse número fica na ação. A salvaguarda de uma cláusula pode omitir sua `difficulty` e recorrer ao mesmo número.
- `damage.plus` é a mesma lista de cláusulas que o `plus` de uma entrada de catálogo e é lida exatamente da mesma forma: `"damage": { "dice": "1d6", "flat": 2, "type": "piercing", "plus": [{ "dice": "1d4", "type": "fire" }] }` é uma mordida cujo dano de fogo é uma quantidade separada, à qual a resistência e a duplicação se aplicam separadamente.

Uma ação de criatura pode devolver pontos de vida com `heal` (dados, um valor fixo ou os dois), limitados ao máximo do alvo. `targets: "ally"` alcança o próprio lado, inclusive a si mesma; `targets: "any"` alcança qualquer lado. Sem `targets`, ela alcança o outro lado. Essas chaves exigem Capability API 1.121. Uma cura não leva `damage`, `toHit`, `save` nem `area`; uma ação com `targets` não pode ter `self` nem `sequence`, e uma sequência não pode ter `heal` nem `targets`. O Healing Touch de um deva é:

```json
{
  "id": "healing_touch",
  "name": "Healing Touch",
  "budget": "action",
  "heal": { "dice": "4d8", "flat": 2 },
  "targets": "ally",
  "uses": { "per": "day", "count": 3 }
}
```

O `spellcasting` de uma criatura (Capability API 1.123) conjura magias de catálogo sem gastar espaços nem pontos, a menos que nomeie `slots` (Capability API 1.642, veja [Ações de criaturas](ruleset-mechanics.md#creature-actions)). Seus `saveDifficulty` e `toHit` fornecem os números da magia; uma criatura com `sheet` pode omiti-los para usar os números de conjuração da ficha. Uma criatura simples precisa fornecer todo número de que suas magias precisam. Cada `entry` nomeia uma entrada de catálogo existente com `mechanics`. `uses` omitido significa à vontade (com `slots`, só para magias de nível 0); `level` é o nível de conjuração para a escala de `perCostStep`, ou a base da entrada quando omitido. A entrada ainda fornece orçamento, alvos, concentração, reações, áreas e invocações. A lista de uma dríade poderia ser escrita assim; esses IDs de magia são ilustrativos e precisam ser fornecidos num catálogo `spells`:

```json
"spellcasting": {
  "saveDifficulty": 14,
  "spells": [
    { "entry": "spells/druidcraft" },
    { "entry": "spells/entangle", "uses": { "per": "day", "count": 3 } },
    { "entry": "spells/goodberry", "uses": { "per": "day", "count": 3 } },
    { "entry": "spells/barkskin", "uses": { "per": "day", "count": 1 } },
    { "entry": "spells/pass-without-trace", "uses": { "per": "day", "count": 1 } },
    { "entry": "spells/shillelagh", "uses": { "per": "day", "count": 1 } }
  ]
}
```

Para um coven de bruxas, acrescente `"coven": { "id": "marsh_hags", "size": 3, "within": 30 }` ao lado de `spells` e `"coven": true` em cada magia compartilhada. Essas magias só são oferecidas enquanto pelo menos três combatentes de pé do lado do conjurador tiverem esse ID de coven, cada um a até 30 unidades de distância do conjunto do conjurador, pela simples distância em células. Sem tabuleiro, todos os membros de pé contam. Os usos de cada magia são uma única reserva compartilhada nesse coven, identificada pelo ID do coven e pela entrada. Um bloco de coven exige uma magia de coven, e uma magia de coven exige o bloco; entradas duplicadas são recusadas. Uma criatura proposta pelo Game Master perde `spellcasting` ao ser ajustada, porque uma escala de ameaça não pode limitar uma lista de magias.

A cópia de 5e usada pelo Engine para testes, `docs/development/ruleset-5e-2014.example.json`, tem um bestiário de cinco criaturas escritas à mão, cobrindo uma sequência, uma recarga, uma salvaguarda com condição, resistências e imunidades, usos limitados, pontos de ações lendárias e uma criatura escrita como ficha. O bestiário completo do SRD é o `catalogs/creatures.json` do [pacote 5e (SRD 5.1)](https://github.com/Pasta-Devs/Marinara-Agents/tree/staging/packages/ruleset-5e-2014).

#### Uma criatura escrita nos termos do seu conjunto de regras

Uma criatura não precisa ser escrita com números simples. Dê a ela uma `sheet`, com exatamente a estrutura de uma ficha de personagem, e o combate a constrói como um membro do grupo: sua saúde, defesa, salvaguardas, iniciativa, velocidade e todos os ataques e habilidades das listas são o que suas próprias fórmulas de ficha determinarem. É assim que um conjunto de regras indica que seus oponentes têm os mesmos atributos, perícias e listas que seus personagens, sejam quais forem. O Toll Warden de Ember Roads:

```json
{
  "id": "toll-warden",
  "label": "Toll Warden",
  "creature": {
    "tier": "pack",
    "traits": [{ "name": "Knows the road", "text": "It will not follow anyone past the last milestone." }],
    "sheet": {
      "abilities": { "brawn": 2, "wits": 1, "heart": 1 },
      "skills": { "sway": "trained" },
      "fields": { "calling": "Hauler", "toughness": 3 },
      "lists": {
        "gear": [{ "name": "Toll hook", "swing": "brawn", "damage": "1d6", "harm": "cut" }],
        "knacks": [{ "name": "Hold the Line", "_catalog": "knacks/hold-the-line" }]
      }
    }
  }
}
```

- **Todas as partes são opcionais**: `abilities`, `skills`, `saves`, `bonuses`, `fields` e `lists`, com os identificadores declarados pela ficha como chaves. Tudo que for omitido usa o padrão da própria ficha, exatamente como em um personagem em branco. O Grit do guardião é 9 porque seu `grit_max` soma 4, a Toughness e o Brawn dele, e sua Guard é 7 por um motivo semelhante.
- **Cada número tem uma única origem.** Uma criatura com ficha não fornece também `health`, `defense`, `initiativeModifier`, `speed`, `abilities`, `saves`, `checks`, `soak` ou `hardness`, e o Engine recusa o arquivo se ela fizer isso. Ela pode não ter `actions` próprias, pois suas listas definem o que faz. Uma criatura sem ficha ainda fornece os três primeiros e pelo menos uma ação.
- **Ela é validada como os dados de autoria que é.** Cada identificador deve ser declarado pela ficha; uma perícia ou salvaguarda recebe um dos níveis de proficiência oferecidos para ela; um campo, pontuação, bônus ou coluna contém o que declara aceitar (um inteiro dentro do intervalo, um de seus valores e assim por diante), e uma lista não contém mais linhas do que permite. Não há parte `live`, pois o combate guarda o que a criatura gastou.
- **Uma linha pode vir de um catálogo.** `_catalog: "<catalog>/<entry>"` nomeia a entrada de onde uma linha foi escolhida, como na ficha de um personagem, e é nessa entrada que o combate lê o que a linha custa e faz. O catálogo precisa alimentar essa lista. Quando o catálogo está escrito no próprio arquivo, a entrada deve estar nele; quando tem seu próprio arquivo, uma linha que nomeia uma entrada ausente do arquivo não dá nada à criatura. Os catálogos nomeados pelas fichas de um bestiário são carregados para o combate junto com o bestiário.
- **O que a entrada declara ao lado da ficha ainda conta**: `tier`, `traits`, `actions`, `signaturePoints`, `riders`, `resist`, `vulnerable`, `immune`, `conditionImmunities` e todas as outras chaves que a ficha não substitui.
- **Ela paga com suas próprias reservas.** Elas começam cheias, são gastas no que suas listas fornecem, e as formas maiores de pagamento (uma magia com um espaço superior) são oferecidas exatamente como para um membro do grupo, seja o Engine ou o Game Master quem decide por ela. Hold the Line custa Luck ao guardião.
- **Com uma trilha de ferimentos, a saúde é a trilha.** Um golpe marca a própria trilha da criatura segundo seus `damageKinds`, depois da aplicação de `resist`, `vulnerable` e `immune`, de modo que uma criatura imune a um tipo de dano não recebe nenhuma marca dele.
- **Ela continua sendo um oponente.** A zero, fica fora de combate em vez de morrer aos poucos; nunca rola contra a morte; a tela mostra o que sempre mostrou de um oponente e nada da ficha, e nada do que ela gastou é gravado de volta em outro lugar, mesmo quando um personagem compartilha seu nome.
- **Uma ficha cuja saúde total seja zero** fica fora do combate, e o registro inicial explica por quê, Ela não entra na luta como uma criatura que ninguém pode ferir.
- Uma camada que remova um valor de um dos campos enumerados nunca elimina uma criatura que o use: enquanto a camada estiver ativa, esse campo usa seu padrão para a criatura, exatamente como para um personagem, e a criatura não é recusada por isso.
- Um Game Master também pode inventar uma criatura com ficha, que fica limitada ao seu nível (veja Oponentes que ninguém escreveu).
- Um pacote que inclua uma declara Capability API 1.34.

O Toll Sergeant da cópia de teste de 5e é a mesma coisa em uma ficha d20: sua Armor Class, pontos de vida, salvaguardas e dois golpes por ação vêm de seus próprios campos e de sua lista de ataques.

#### Oponentes que ninguém escreveu

Quando um Game Master inventa um oponente, o Engine ajusta a proposta à sua escala `threat` antes de qualquer rolagem: a saúde fica na faixa do nível; defesa, ataque e dificuldades de salvaguarda ficam no máximo dois acima dos valores do nível; e o dano é reduzido até que a melhor rodada da criatura (sua sequência mais forte ou ação individual mais forte, medida contra um alvo) caiba no `damagePerRound` do nível. Primeiro reduz a quantidade de dados, depois a parte fixa, depois um golpe de uma sequência e só então o tamanho do dado, sem nunca reduzir nada a zero. Nomes ausentes do seu conjunto de regras são descartados: tipos de dano, condições e salvaguardas desconhecidos, e qualquer ação além das seis primeiras. Um nível que você nunca declarou recorre à base da escala. Cada alteração retorna como uma frase simples, para que o registro possa dizer o que foi feito.

Uma invenção também pode ser escrita como `sheet`, da mesma forma que uma criatura de bestiário; é assim que um mago inventado recebe espaços e magias. O Game Master vê os identificadores da ficha e o que cada um pode conter, as listas lidas pelo combate e os nomes que seus catálogos oferecem para elas, para que uma magia seja nomeada em vez de descrita: uma linha que nomeia uma entrada de catálogo, com qualquer combinação de maiúsculas, torna-se essa entrada, e os valores próprios do Game Master (como uma magia estar preparada) são aplicados por cima. A ficha é lida com tolerância, pois foi escrita por um modelo: um nome ausente do seu conjunto de regras é descartado, um valor é ajustado ao seu campo ou coluna e os números escritos ao lado da ficha não são usados.

Uma criatura inventada que não seja um chefe só pode usar o que seu conjunto de regras disponibiliza. Um filtro de catálogo com `startFrom` nomeia o campo de ficha pelo qual suas entradas são organizadas (a lista de magias do pacote 5e por `class`), e uma criatura inventada mantém apenas as entradas cujo filtro corresponde ao seu próprio valor desse campo, comparado como o seletor faz ao abrir. Assim, um Sorcerer nunca tem a lista inteira de magias, e quem não nomeia uma classe não recebe nada de um catálogo organizado por classe. As escolhas que ficaram abertas são preenchidas sem perguntar novamente ao Game Master: para cada lista cujas linhas só contam depois de escolhidas (`onlyWhen` em uma fonte de habilidades de combate), entre as entradas disponíveis que pode pagar com suas próprias reservas, cada reserva recebe um pequeno número de entradas (mais para uma criatura mais competente), assim como aquilo que pode usar à vontade. O que ela recebe depende do temperamento e da competência, os mesmos com que luta: uma criatura protetora ou de apoio busca o que sustenta seu lado; uma imprudente, dano; uma metódica ou paciente, o que detém o inimigo; e quanto mais competente for, maior a chance de carregar uma reação, uma contra-ação ou outra opção que altere o andamento de um turno. A seleção usa a semente do próprio combate, de modo que o mesmo combate sempre é preenchido da mesma maneira. Uma linha nomeada pelo Game Master de uma lista assim conta como escolhida.

Uma lista cuja fonte de habilidades de combate diz `invented: false` fica de fora do que o Game Master vê para uma ficha inventada, e as linhas que ele escrever nela são descartadas, seja chefe ou não, com uma frase que as nomeia.

O Game Master pode escrever um chefe por completo, incluindo exceções às suas regras. Nessa etapa, o Engine não remove nada do chefe, exceto uma lista com `invented: false`, e não preenche nada.

Depois, ambos ficam limitados ao seu nível:

- A saúde entra na faixa do nível pelo único campo do qual ela é lida: o máximo da reserva é esse campo ou uma `sum` com exatamente um campo (o máximo de pontos de vida de 5e, a Toughness de Ember Roads). Uma fórmula de saúde sem um campo único fica como foi escrita, e o registro informa isso. O comprimento de uma trilha de ferimentos é seu e nunca é alterado.
- Depois que a criatura é construída, defesa, ataque e dificuldades de salvaguarda ficam limitados a dois acima dos valores do nível, e o dano é reduzido até que sua melhor rodada caiba no `damagePerRound` do nível, contando o maior pagamento que ela pode fazer. O Engine reduz primeiro o efeito extra de pagamentos maiores, depois a quantidade de dados, o bônus fixo, um golpe e só então o tamanho do dado.

Seu próprio bestiário nunca é limitado. São dados que você escreveu, portanto o Engine os aceita como estão.

#### Criaturas encontradas na natureza

A Capability API 1.863 acrescenta três chaves para encontros na natureza no mapa-múndi de uma partida, onde o grupo encontra as criaturas da região ao acaso nas estradas e na natureza. O Engine verifica essas chaves ao importar seu conjunto de regras. Os encontros na natureza que as leem ainda não estão nesta versão, então, por enquanto, as chaves apenas deixam seu bestiário pronto para eles. Um conjunto de regras que usa qualquer uma delas declara 1.863.

O mapa-múndi dá a cada trecho de terra um nível de perigo de 1 a 30: baixo onde uma partida começa, mais alto nas regiões distantes e inóspitas. `combat.threat.wildLevels` diz quais níveis do seu grupo essa faixa cobre, como `[lowest, highest]`. Um conjunto de regras de 5e escreveria `[1, 20]`. Sem essa chave, o Engine usará o menor e o maior `byLevel` do seu orçamento de encontro, ou 1 a 20 se você não tiver orçamento.

Cada criatura pode dizer onde vive:

```json
"creature": { "tier": "pack", "habitats": ["forest", "swamp"], "…": "…" }
```

Os terrenos são `grassland`, `forest`, `desert`, `snow`, `swamp`, `mountain`, `coast`, `ruins`, `underground` e `urban`. Uma criatura com `habitats` só será encontrada nesses terrenos. Uma criatura sem eles será encontrada onde não vive nenhuma que nomeie o terreno.

Escreva `"wild": false` numa criatura que nunca deve ser encontrada ao acaso, como um vilão de uma cena planejada ou uma forma em que uma magia transforma alguém. Uma criatura com `legendaryResistance`, `lairInitiative` ou `signaturePoints` conta como chefe e também nunca é encontrada ao acaso.

<a id="positions-a-fight-on-a-board"></a>
## Posições: um combate no tabuleiro

Um combate não tem tabuleiro (teatro da mente) até que seu bloco defina o tamanho de uma célula do tabuleiro. Declare `distance` e ele poderá acontecer em uma grade; então movimento, alcance, distâncias, áreas, linha de visão, cobertura e golpes contra quem se afasta passam a ter efeito. Cada um é um número que você escreveu; o Engine fornece o tabuleiro e nada mais.

```json
"distance": { "label": "ft", "perCell": 5 },
"ranged": { "long": "disadvantage", "adjacentFoe": "disadvantage" },
"cover": { "bonus": 2, "threeQuarters": 5, "saves": ["dex_save"], "creatures": true },
"opportunity": { "budget": "reaction" }
```

Ember Roads declara uma linha disso e nada mais; esse é o objetivo: o restante não é obrigatório.

```json
"distance": { "label": "paces", "perCell": 2 }
```

**A célula.** `distance.perCell` indica o comprimento de uma célula na SUA unidade, e `label` é o nome dessa unidade. Todas as distâncias do bloco `combat` usam essa unidade: `economy.movement`, a `speed` de uma criatura, o `reach` e o `range` de uma arma e o `reach` e o `range` de uma ação de criatura. Um catálogo que declara seu próprio `units.distance` converte seus `mechanics.range` e `area.size` com seu próprio `perCell`; um que não declara usa este. Uma distância acima de zero é arredondada para a célula mais próxima, nunca para 0; assim, tudo a que você deu um número alcança pelo menos uma. Zero não é uma distância curta e mantém seu próprio significado: um `mechanics.range` de 0 significa si mesmo ou toque (e tocar outra pessoa alcança a célula vizinha), e uma coluna de arma `reach` ou `range` com valor 0 em uma linha significa que essa linha não tem essa distância.

**Se o combate usa um tabuleiro.** Duas coisas precisam coincidir: seu bloco declara `distance` e a partida do jogador usa o estilo de combate Tactical. Com o estilo Turn-based, ou um conjunto de regras sem `distance`, o combate se passa no teatro da mente: qualquer um pode mirar em qualquer um, e o Engine ignora as regras desta seção. Com o estilo Narrated, o Engine não inicia um combate do conjunto de regras: o Game Master narra a luta na história, e o seu bloco `combat` não resolve nada.

**Quais estilos uma partida pode usar.** Para decidir quais combinam com as suas regras, veja [Escolher os tipos de combate para o seu conjunto de regras](ruleset-design-guide.md#choose-the-combat-types-for-your-ruleset). `combat.styles` nomeia por ID os estilos de combate que uma partida no seu conjunto pode usar: `classic`, `tactical`, `cya` (**Choose Your Action**), `narrated` ou um estilo que um cliente registrou (até 8, cada um uma vez, e pelo menos um dos quatro integrados). Se omitido, todos os estilos que as suas regras podem usar são oferecidos. `cya` só conta em um conjunto de regras que tenha um bloco `cya` (veja [Capability API 1.882](../development/optional-agent-packages.md#capability-api-1882-a-rulesets-choose-your-action-fights)). Um conjunto de regras com esse bloco sempre oferece esse estilo, esteja ele listado em `styles` ou não, e um conjunto de regras com esse bloco e sem bloco `combat` oferece `cya` e `narrated`. O estilo `classic` é o que o aplicativo chama de **Turn-based** (por turnos). Um conjunto cujas regras precisam de um tabuleiro (áreas, alcance, cobertura, flanqueamento) diz `"styles": ["tactical"]`: o assistente New game e as configurações da partida passam a oferecer só Tactical, então suas lutas sempre têm posições. Uma partida já salva num estilo que você não lista usa o primeiro que você lista e que o cliente consegue desenhar (o primeiro integrado que você lista, num cliente sem um estilo registrado que você lista), e não é possível criar uma partida, nem alterá-la nas configurações, para um estilo que você deixa de fora. Uma luta já em andamento mantém o estilo em que começou. A lista vale com ou sem o diretor de combate ativado, então também restringe as batalhas Turn-based e Tactical do próprio Marinara no seu conjunto. Um conjunto que usa `styles` exige Capability API 1.379, ou 1.878 quando `narrated` é o único integrado que ele lista, ou 1.882 quando ele lista `cya`. Liste `narrated` quando o seu conjunto deve deixar essa opção aos jogadores.

```json
"combat": {
  "kind": "attack-vs-defense",
  "styles": ["tactical"],
  "distance": { "label": "feet", "perCell": 5 }
}
```

**O que o jogador vê.** O tabuleiro é desenhado com o terreno do próprio estilo tático. Cada quadrado é um botão, acessível pelo ponteiro ou pelas teclas de direção, e informa o que é, quem está nele e como a escolha atual o afetaria. Caminhar ilumina os quadrados oferecidos pelo menu, cada um com seu custo NA SUA UNIDADE, desenha o caminho e marca em âmbar qualquer quadrado cujo caminho provocaria um golpe de alguém, nomeando essa pessoa abaixo do tabuleiro. Uma opção que recebe um alvo ilumina quem pode ser escolhido, no tabuleiro e na lista ao mesmo tempo. Uma opção com `area` mira em um quadrado, e o quadrado sob o ponteiro informa quem seria atingido, incluindo aliados. O restante do deslocamento permitido aparece ao lado dos orçamentos, também na sua unidade. A tela não calcula nada disso: cada quadrado, custo, caminho, alvo e ponto de mira é enviado pelo servidor.

<a id="movement-and-walking-that-costs-an-action"></a>
### Movimento e caminhadas que custam uma ação

**Movimento.** O deslocamento permitido de um turno é `economy.movement` para um membro do grupo, ou a `speed` da própria criatura, dividido por `perCell` e arredondado PARA BAIXO, nunca menos de uma célula enquanto ela puder se mover. Ele é reposto no início do próprio turno de seu portador e pode ser gasto antes, entre e depois das ações: caminhar, golpear, caminhar de novo. Com `economy.movementCosts`, um turno começa sem movimento, e você compra movimento (veja **Caminhada que custa uma ação** abaixo). Entrar em uma célula custa um, ou mais em terreno difícil. Oito direções, todas com o mesmo custo, pois é assim que se jogam as grades de RPG de mesa a que isso se destina. É possível passar por um aliado, mas não parar sobre ninguém; não é possível passar por um oponente; não se pode entrar em nada sólido nem cortar um canto entre duas células sólidas.

**Caminhada que custa uma ação** (Capability API 1.864). Por padrão, todo turno começa com a caminhada inteira e um `dash` soma outra. Um sistema em que mover gasta uma das ações do turno escreve `movementCosts` em `combat.economy`:

```json
"economy": {
  "budgets": [{ "id": "action", "label": "Action", "per": "turn", "count": 3 }],
  "movement": { "field": "speed" },
  "movementCosts": { "budget": "action" }
}
```

`budget` é o orçamento de que se paga uma caminhada. Ele precisa ser um dos `budgets` e ser `per: "turn"`, para que o que uma caminhada comprou não passe para o turno seguinte. A chave também exige `economy.movement` e `combat.distance.perCell`, já que sem eles não há velocidade para comprar nem tabuleiro.

- Um turno, e uma luta, começa sem movimento para caminhar.
- Escolher uma caminhada maior do que o que resta compra uma velocidade inteira por 1 desse orçamento, quantas vezes a caminhada precisar, numa só escolha. Não há um botão separado. O preço é pago quando a caminhada começa, e uma caminhada que uma reação pausa não é cobrada de novo quando continua.
- Quando o portador escolhe qualquer outra coisa que gaste esse orçamento (um golpe, uma magia, levantar-se), o que sobrou da caminhada se perde. Opções gratuitas, reações e qualquer coisa paga por outro orçamento não a encerram. O que a própria opção concede, como um `dash`, é mantido.
- Levantar-se, montar e desmontar custam 1 desse orçamento e nenhum movimento.
- Saltar, uma caminhada cuidadosa, sair de um buraco subindo e voar para cima ou para baixo também são movimentos. Cada um é oferecido quando o que resta cobre o seu custo, ou quando comprar velocidade o cobriria, e compra o que precisa do mesmo modo.
- Comprar velocidade acrescenta movimento para todas as formas de se mover de uma vez, inclusive voar e nadar. Uma caminhada que as mistura é cobrada pela velocidade mais rápida.

Tome uma velocidade de 25 numa grade de cinco pés, num turno de três ações em terreno aberto:

| O turno | Ações gastas |
| --- | --- |
| Caminhar 20 ft | 1 |
| Caminhar 40 ft | 2 |
| Caminhar 75 ft | 3 |
| Caminhar 80 ft | Não é oferecido |
| Caminhar 10 ft, golpear, caminhar 10 ft | 3. Os 15 ft que sobram depois da primeira caminhada se perdem no golpe, então a segunda caminhada compra uma velocidade de novo. |
| Golpear três vezes | Nenhuma caminhada é oferecida |
| Caminhar 25 ft, depois uma opção que custa 2 | 3 |

O `dash` concede uma velocidade inteira pelo que custa. Um conjunto de regras com custos de caminhada costuma deixar o `dash` fora de `standard`. Uma condição que concede `dash` no seu próprio orçamento é a forma de escrever uma ação extra que só pode ser gasta movendo-se.

No tabuleiro, toda célula que o orçamento restante alcança é iluminada com a sua distância. Uma célula que custa ações acrescenta "1 action" ou "2 actions" e é desenhada num tom mais fraco. O registro da luta acrescenta "(spends 2 actions)" a uma caminhada que comprou movimento.

<a id="other-ways-of-moving-and-flying"></a>
### Outras formas de se mover e voar

**Outras formas de se mover** (Capability API 1.113). Os `speeds` de uma criatura dão como ela se move além de andar, `{ "fly": 60, "swim": 30, "climb": 30, "burrow": 20 }` na sua unidade, e `"hover": true` diz que um voador não precisa se mover para continuar no ar (exige uma velocidade `fly`). As de um membro do grupo vêm da ficha por `economy.movementModes`, referências de valor com as mesmas chaves, como seriam a velocidade de natação de uma raça ou a velocidade de voo de uma magia; um valor 0 significa que o personagem não pode se mover dessa forma. `speed` e `economy.movement` continuam sendo a caminhada. Num tabuleiro:

- o movimento permitido é o da maior velocidade do combatente, e cada célula percorrida é descontada de todas as velocidades ao mesmo tempo, então uma criatura que anda 30 e voa 60 pode andar 10 e depois voar 40, e nunca andar mais que 30;
- um voador entra em qualquer célula não sólida pelo custo de um, inclusive água e um degrau de qualquer altura;
- um nadador atravessa uma célula de água pelo custo de um e anda em terra;
- um escalador sobe um degrau de qualquer altura pelo custo do terreno em que pisa;
- a velocidade de escavação é mostrada ao Game Master e funciona como a caminhada, já que um tabuleiro não tem chão para escavar túneis.

Cada passo é dado da forma mais barata que ainda tenha deslocamento suficiente. Uma luta sem tabuleiro não lê nada disso, e quem só anda não é afetado.

**Altura de voo** (Capability API 1.114). Num tabuleiro cujo conjunto dá `combat.elevation.levelHeight` e `combat.distance.perCell`, um voador recebe as opções Fly up e Fly down onde está, cada uma custando um nível de distância de voo (um nível de 5 pés em células de 5 pés é uma célula). Até 20 níveis acima do chão sobre o qual está. Enquanto está no alto:

- ele só voa, uma célula por passo sobre qualquer coisa que não seja sólida;
- a distância entre ele e qualquer outra pessoa é a maior entre a distância plana e a altura entre os dois, então uma espada com 5 pés de alcance não toca um dragão a 30 pés de altura, e a mordida dele também não toca o cavaleiro;
- ele tem o terreno elevado sobre qualquer um abaixo, como uma colina lhe daria;
- sair do alcance de alguém para quem ele está alto demais não provoca golpe;
- derrubado, deixado caído ou com a velocidade reduzida a zero, ele cai no chão abaixo como `falling` diz, a menos que tenha `hover`.

Voar até um terreno tão alto quanto ele está, ou mais, o faz pousar, como um voador no chão voa até um penhasco. Nenhuma chave nova: um Engine anterior à 1.114 mantém os voadores no chão, então um pacote que depende de altura declara 1.114.

**No ar** (Capability API 1.354). Em qualquer tabuleiro, o Engine acompanha se cada voador está no ar. Um sem velocidade de caminhada, ou com `hover`, começa no ar; um no chão decola com a ação gratuita Take off, voando para cima ou dando um passo que só seu voo permite (sobre água, ou onde voar custa menos que caminhar), e desce com a ação gratuita Land (só um com caminhada) ou quando é deixado caído, derrubado ou tem a velocidade reduzida a zero, a menos que paire. Voar para baixo até o chão o mantém no ar à altura do chão até pousar. Enquanto a criatura está no ar, o tabuleiro mostra sua arte de voo. Uma ação de criatura com `whileFlying` só é usada nesse estado (Capability API 1.787).

<a id="reach-range-and-areas"></a>
### Alcance corpo a corpo, alcance à distância e áreas

**Alcance e distância.** Uma linha de arma os obtém de `combat.attacks[].reach` e `.range`, cada um sendo uma coluna da mesma lista ou o mesmo número em todas as linhas:

```json
"attacks": [
  {
    "list": "attacks",
    "budget": "action",
    "name": "name",
    "toHit": { "ability": { "column": "ability" } },
    "damage": { "dice": { "column": "damage" } },
    "reach": { "column": "reach" },
    "range": { "normal": { "column": "range" }, "long": { "column": "long_range" } }
  }
]
```

Uma coluna com valor 0 em uma linha indica que essa linha não possui tal distância; assim, uma espada comum pode estar na mesma lista que um machado de arremesso. Uma linha sem alcance chega a uma célula. Uma ação de criatura usa seu próprio `reach` ou `range`, e uma habilidade de catálogo usa `mechanics.range` (0 significa si mesmo ou toque, equivalente a uma célula quando mira em outra pessoa).

Uma linha com AMBOS é uma arma de arremesso: dentro do alcance, o ataque é um golpe corpo a corpo; além dele, é um disparo. As regras abaixo para disparos não se aplicam a um golpe corpo a corpo, e ela serve para golpear quem passa, algo que um arco não faz.

Uma ação de criatura também pode carregar a `area` em que atinge, na sua própria unidade: `{ "shape": "cone", "size": 15 }`, com `"friendlyFire": false` para poupar seu lado. É assim que uma arma de sopro se torna um cone real no tabuleiro em vez de um número de alvos. Uma sequência não tem forma própria; as ações que nomeia têm as suas. Um combate sem tabuleiro ignora a forma e usa `targetCount`, de modo que você pode definir as duas chaves numa ação de criatura para atender aos dois casos.

**Até onde uma forma pode ser enviada.** `range` informa isso: uma bola lançada a cem pés tem um alcance de cem pés. Sem distância, uma explosão ocorre onde é colocada, na célula do próprio ator, e um cone ou linha pode mirar em qualquer lugar dentro do comprimento que desenha, pois ali a célula só indica a direção. Isso vale tanto para o `mechanics.area` de uma entrada de catálogo quanto para a área de uma criatura.

`ranged` define a penalidade para um disparo feito além de sua distância comum `normal`, ou com alguém do outro lado na célula vizinha. Cada um é `"disadvantage"` ou `"normal"`; omita o bloco e nenhum custa nada. Um golpe nunca é um disparo, então nenhuma regra o afeta, nem uma arma de arremesso usada dentro do próprio alcance.

**Áreas.** O `mechanics.area` de uma entrada se torna uma forma real no tabuleiro, mirando em uma célula em vez de alguém, e `targetCount` não determina nada: a forma decide quantos alcança. Todos que estiverem nas células são atingidos, amigos e inimigos, a menos que a entrada diga `"friendlyFire": false`.

```
burst, size 1, aimed at X        cone, size 3, aimed right      line, size 3, aimed right
. . . . .                        . . . .                        . . . .
. # # # .                        . . # .                        A # # #
. # X # .                        A # # #                        . . . .
. # # # .                        . . # .
. . . . .                        . . . .
```

Uma explosão abrange todas as células dentro do seu tamanho ao redor da célula visada. Um cone parte do ator em direção a essa célula, com largura em cada passo igual à distância percorrida. Uma linha segue da mesma forma, com uma célula de largura. Os três param em qualquer coisa sólida, a menos que uma explosão ao redor de quem a usa indique `throughWalls`. Para `box` e `wall`, veja [Alcance e formas das áreas](ruleset-mechanics.md#range-and-area-shapes).

Uma linha no `mechanics.area` de uma entrada ou na `area` de uma ação de criatura pode ter `width`, na mesma unidade de `size`, arredondada para células com mínimo de uma (Capability API 1.128), por exemplo `{ "shape": "line", "size": 60, "width": 10 }` para uma linha de 60 pés com 10 pés de largura; omita-a para uma célula, e uma largura par em células coloca a coluna extra à esquerda do conjurador.

<a id="line-of-sight-cover-and-height"></a>
### Linha de visão, cobertura e altura

**Linha de visão e cobertura.** O Engine verifica uma linha reta de células entre o atacante e o alvo. Uma parede ou uma montanha nessa linha bloqueia um disparo e impede que uma área se espalhe além, e o alvo não aparece no menu. A água não bloqueia a visão: um disparo atravessa um rio, e uma área em linha continua por cima dele. As lutas próprias do Engine usam o mesmo teste de visão.

A cobertura é lida a partir de onde o atacante está, pelas linhas entre cantos da regra opcional de grade do DMG: do melhor canto do atacante, uma linha para cada canto da célula do alvo. Três ou quatro linhas que passam por uma parede ou uma montanha são cobertura de três quartos; qualquer linha que passe por uma delas, ou por um terreno que valha como cobertura (bosques, ruínas), é meia cobertura; terreno baixo sozinho nunca é mais que meia cobertura. Um alvo que o atacante não consegue ver de forma alguma tem cobertura total e não aparece no menu. Contra um ataque, um alvo num terreno que vale como cobertura tem pelo menos meia cobertura, a menos que `cover.groundUnderTarget` seja `false` (Capability API 1.770); para uma salvaguarda, só conta o que está entre o alvo e o efeito.

- `cover.bonus` é o que a meia cobertura soma à defesa contra a qual um ataque é rolado, e o registro diz isso.
- `cover.threeQuarters` (Capability API 1.74) é o que a cobertura de três quartos soma; sem ele, `bonus` vale para as duas.
- `cover.saves` (1.74) nomeia as salvaguardas que a cobertura também ajuda, contra a própria salvaguarda de uma ação (nunca uma salvaguarda que encerra uma condição ou mantém a concentração): a cobertura é medida a partir de onde uma explosão cai e, para qualquer outro efeito, a partir da criatura que usou a ação. O registro também menciona esse bônus.
- `cover.creatures` (1.74) faz de qualquer um que esteja no caminho meia cobertura, amigo ou inimigo.
- Uma salvaguarda cujo texto diz que o alvo não ganha nada com cobertura (o Sacred Flame de 5e) diz `"ignoresCover": true` (1.74), no `mechanics.save` de uma entrada, no `save` de uma ação de criatura ou no `save` do uso de um item.

**Altura.** Um tabuleiro pode ter altura, até três níveis, e toda luta posicionada anda e vê conforme ela, diga o que disser o conjunto: subir um nível custa uma célula a mais, descer não custa nada, um degrau de dois níveis ou mais é um penhasco que ninguém pode subir nem descer andando e que ninguém pode subir por um empurrão, e um terreno mais alto que o atacante e o alvo bloqueia a visão. Atirando de cima de um terreno mais alto, a cobertura baixa no meio não tem efeito. Um conjunto diz o que seu sistema acrescenta com `elevation` (Capability API 1.75, e exige `distance`):

```json
"elevation": {
  "levelHeight": 5,
  "highGround": "advantage",
  "rangeBonus": 1,
  "falling": { "per": 10, "dice": { "count": 1, "sides": 6 }, "max": 20, "type": "bludgeoning", "prone": "prone" }
}
```

- `levelHeight` é a altura de um nível na distância do próprio conjunto.
- `highGround` é o que golpear de cima de um terreno mais alto dá a uma rolagem de ataque: `"advantage"`, ou `{ "bonus": n }`, tirado da defesa contra a qual o ataque é rolado. Omitido, não dá nada.
- `rangeBonus` é quantas células a mais um disparo alcança de um terreno mais alto.
- `falling` é o que uma queda faz: quem é empurrado de um degrau de dois níveis ou mais cai embaixo e recebe `dice` para cada `per` da queda (níveis vezes `levelHeight`), no máximo `max` dados, do tipo `type`, e depois recebe a condição `prone`, quando houver uma. Os dados são rolados como o sistema rola dano: somados ou, em `dice-pool`, contados como sucessos com a absorção descontada. Uma queda é um golpe como qualquer outro, então pode derrubar alguém ou romper a concentração dele. O registro diz de que altura a pessoa caiu. Sem `falling`, a queda é anotada e não faz nada.

<a id="strikes-at-somebody-walking-away"></a>
### Golpes contra quem se afasta

**Golpes contra quem se afasta.** Declare `opportunity.budget` e, quando um combatente caminhar para fora do alcance de um inimigo de pé que possa agir, tenha esse orçamento e tenha algo corpo a corpo com que golpear, a caminhada PARA onde está e esse inimigo é consultado sobre golpear. Aceitar gasta o orçamento e resolve exatamente como o mesmo ataque no próprio turno; deixar passar não custa nada. Nos dois casos, a caminhada continua de onde foi interrompida, pagando cada célula que cruzou, e um golpe que derruba quem se move encerra a caminhada onde caiu. Uma oportunidade para cada inimigo na caminhada inteira, independentemente de quantas vezes o caminho saia do mesmo alcance. `disengage` impede isso pelo restante do turno, e um conjunto de regras sem `opportunity` não tem nada disso.

A pergunta é uma JANELA que pausa o combate inteiro: nada mais acontece até que todos os consultados respondam. O jogador responde pelo seu membro do grupo, escolhendo o golpe ou Pass (passar). Quem interpreta cada outro combatente responde por ele, e o Game Master responde por um chefe que interpreta. Veja Janelas abaixo.

<a id="what-an-opponent-does-with-a-board"></a>
### O que um oponente faz com um tabuleiro

**O que um oponente faz com o tabuleiro.** Um oponente controlado pelo Engine avalia cada célula alcançável contra cada opção que poderia executar dali, desconta cada golpe que a caminhada provocaria e prefere não se mover quando já pode fazer o melhor de onde está. Sem nada ao alcance, aproxima-se e primeiro corre se sua lista `standard` tiver `dash`. Com `movementCosts`, ele compara uma caminhada que custa uma ação com um golpe e se aproxima mesmo quando começa sem movimento. Ele não gasta a última ação num Disengage se depois não puder se afastar andando, não se teletransporta onde uma caminhada acessível bastaria e não corre com um `dash` pago pelo orçamento da caminhada.

**Recusas que você pode ver.** `out-of-reach` (mais longe do que alcança), `no-line-of-sight` (algo sólido no caminho), `unreachable` (uma célula cujo custo a caminhada não pode pagar ou onde não pode terminar) e `bad-cell` (uma forma mirando em um lugar proibido).

<a id="windows-holding-the-fight-open"></a>
## Janelas: manter o combate aberto

Alguns momentos permitem que alguém além do combatente que está agindo responda. O Engine pausa o combate e consulta essa pessoa em vez de decidir por ela, e essa pausa se chama janela.

Estes eventos abrem uma janela, e os dois primeiros vêm do que você já declarou:

- **Alguém se afasta.** Uma caminhada que sai do alcance de um inimigo capaz de golpear para nesse passo e pergunta a ele. Veja Golpes contra quem se afasta, acima.
- **Entre um turno e o próximo.** Quando um turno termina, cada oponente com `signaturePoints` que pode pagar uma de suas próprias ações `signature` é consultado sobre comprá-la, antes do próximo turno começar. Esse é o único momento em que elas são compradas, a menos que `combat.signatureAtTurnStart` diga o contrário: uma ação característica não aparece no menu de turno de ninguém, nem no próprio.
- **O turno de um inimigo começa** (Capability API 1.805). Com `"combat": {"signatureAtTurnStart": true}`, todos com `signaturePoints` também são consultados quando o turno de um oponente começa, depois que tudo que esse início dispara (condições, salvaguardas, reações) foi resolvido e antes que o oponente aja. Um chefe pode usar isso para agir antes do turno de um herói, como a antecipação faz numa luta genérica. As ações de um covil mantêm sua própria contagem e não são oferecidas ali. Se essa opção for omitida, as ações características só são compradas entre turnos, como as ações lendárias de 5e. Um conjunto de regras que usa isso exige Capability API 1.805.
- **Alguém usa algo.** Antes de resolver, todos do OUTRO lado que possuem uma entrada esperando esse momento são consultados, seja quem for o alvo, desde que essa entrada alcance quem está usando. Uma ação padrão ou uma disputa não abre essa janela.
- **Algo mira em alguém.** Antes de resolver, todos os alvos do OUTRO lado que possuem uma entrada esperando esse momento são consultados. Um amigo curando você não é uma ameaça à qual responder, então a ação de um amigo não abre uma janela.
- **Uma rolagem de ataque acerta alguém.** Antes do dano, quem foi atingido é consultado, quando tem uma entrada esperando esse momento. O que essa pessoa faz em resposta conta para este ataque: veja O momento depois de um acerto, abaixo.
- **Algo feriu alguém.** Depois de resolver, todos que receberam dano e possuem uma entrada esperando ESSE momento são consultados, independentemente de quem causou. Ser ferido é um fato sobre você; uma entrada direcionada de volta a quem causou isso ainda não pode mirar em um amigo.
- **Alguém cai.** Antes do dano e da queda ao chão, para quem tem uma reação que alcança quem cai e permite o lado dele (Capability API 1.124).

- **Alguém começa o turno.** Antes de agir, para uma entrada que o alcança no lado-alvo dela (Capability API 1.131).
- **Um projétil é pego.** Depois do ataque, para quem reduziu o dano dele a nada (Capability API 1.416).
- **Um ataque terminou.** Acertando ou errando, para quem era o alvo (Capability API 1.422). [Reações](ruleset-mechanics.md#reactions) explica esses dois momentos.

As oito últimas são as que uma entrada de catálogo, ou a própria ação de uma criatura, solicita ao nomear o momento que espera. Quando uma ação abre tanto uma janela `used` quanto uma `aimed`, a janela `used` vem primeiro. Se ninguém cancelar a ação, os alvos são consultados em seguida, e a ação se resolve depois das duas janelas. A janela `hit` abre depois de cada rolagem que acerta, e a janela `harmed` abre depois que a ação inteira termina. Algo preparado (Capability API 1.288) e, em `symbol-pool`, a escolha de uma pessoa sobre como gastar os símbolos também pausam a luta.

Toda janela funciona da mesma forma:

- **Nada mais se move enquanto ela está aberta.** O combatente que está agindo espera, o turno não termina e nenhuma outra janela abre, fora as exceções em [Ainda não](#not-yet). Uma queda não chega ao chão até que o passo da ação que a causou termine, e o Engine consulta sobre outras quedas depois.
- **Ela pergunta a um de cada vez**, na ordem dos turnos, uma vez a cada um. Passar sempre é permitido e não custa nada. Quem seria consultado e não tem nenhuma opção que possa executar é pulado em vez de consultado.
- **O combate continua exatamente de onde pausou.** Uma caminhada continua pelas células restantes e gasta movimento por cada célula atravessada.
- **Quem interpreta cada combatente responde.** Você responde pelo seu membro do grupo, com a opção e Pass no menu. Quem interpreta um oponente responde por ele, e um chefe interpretado pelo Game Master é consultado pelo Game Master, que também pode passar.
- **Ela é salva com o combate.** Uma partida fechada no meio de uma caminhada volta com as mesmos combatentes ainda a consultar e as mesmas células ainda a percorrer.

Você não declara nada para as duas primeiras: um conjunto de regras com `opportunity.budget` recebe uma, um bestiário com `signaturePoints` recebe a outra, e um conjunto de regras sem ambos nunca as vê.

<a id="saying-which-moment-an-entry-waits-for"></a>
### Dizer por qual momento uma entrada espera

**Indicar qual momento uma entrada espera.** Escreva `mechanics.reaction` como um objeto em vez de `true`:

```json
"reaction": { "on": "aimed", "at": "source", "cancels": true }
```

- `on` é `used`, `aimed`, `hit`, `harmed`, `falls`, `turn-start`, `caught` ou `attacked`, e é o que coloca a entrada no menu dessa janela. Esses oito são os únicos momentos que o Engine observa. Uma entrada com `"reaction": true` só informa que não é usada num turno. Isso não diz quando oferecê-la, então ela não aparece em nenhum menu.
- `at` é `source` (o padrão), `target` ou `chosen`. `source` direciona o que é executado a quem causou o momento e preenche o alvo, para que ninguém precise escolher; `chosen` mantém os alvos da própria entrada e pergunta. `target` aponta para a criatura de que o momento trata. Uma reação a `falls` se aplica às criaturas em queda que foram escolhidas.
- `cancels` impede que a ação pausada aconteça. Só uma entrada `used` ou `aimed` pode declará-lo: um momento que já aconteceu não pode ser cancelado, e um acerto já foi rolado.
- `against` restringe aquilo a que a entrada responde a coisas usadas de certos catálogos: `"against": { "catalogs": ["spells"] }` responde a uma magia e a nada mais. Uma ação sem entrada por trás (uma arma numa lista, a própria ação de uma criatura) não vem de nenhum catálogo, então nunca aciona uma entrada que nomeia catálogos. Também pode nomear `entries` ou `actions` (ambos abaixo) ou `qualities` (veja [Reações](ruleset-mechanics.md#reactions)). Omita `against` e a entrada responde a qualquer coisa.

Dê a ela também um `budget`, ou ela gastará o padrão da lista. Uma reação quase sempre gasta um orçamento próprio, o que impede um combatente de usar várias reações num turno.

**O custo da ação é gasto antes de consultar qualquer pessoa.** Cancelar impede que a ação aconteça, mas não reembolsa seu custo: o orçamento e os pontos das reservas já foram gastos. Um conjunto de regras ainda não pode declarar um reembolso.

Uma contra-ação se escreve assim e, num tabuleiro, só responde a alguém dentro do próprio `range`:

```json
"mechanics": {
  "kind": "utility",
  "range": 8,
  "free": true,
  "cost": [{ "pool": "luck", "amount": 1 }],
  "reaction": { "on": "used", "cancels": true, "against": { "catalogs": ["knacks"] } }
}
```

**Uma contra-ação que só alcança até certo ponto** (Capability API 1.116). `"upTo": "paid"` numa reação `used` que cancela só impede o que foi pago num nível não maior que o da própria resposta, e `"above": { "check": <value>, "dc": 10 }` é o teste que impede mesmo assim algo maior, contra `dc` mais o nível dele. Por exemplo, o Counterspell de 5e impede uma magia do nível do seu espaço ou menor e exige um teste de atributo de conjuração contra 10 + o nível da magia para magias de nível maior. Ele é lançado em nível superior como qualquer magia:

```json
"reaction": {
  "on": "used",
  "cancels": true,
  "against": { "catalogs": ["spells"] },
  "upTo": "paid",
  "above": { "check": { "abilityModFromField": "spellcasting_ability" }, "dc": 10 }
}
```

O nível de qualquer coisa paga é o nível da reserva de onde saiu: o `level` da própria reserva, um valor lido da ficha de quem a tem, quando ela diz um (os espaços de pacto de 5e, conjurados no nível de espaço do bruxo), e caso contrário o lugar dela no grupo, sendo a primeira reserva o nível 1. Uma magia do `spellcasting` de uma criatura, ou de um item cujo `use` define um `level`, conta nesse nível. Qualquer outra coisa que não custou nada, ou que saiu de uma reserva sem grupo, é de nível 0, então toda contra-ação assim o impede. O teste usa os próprios dados da luta com os modificadores de condição do combatente que reage nos testes; uma luta `dice-pool` não tem CD a alcançar e recusa `above`. Uma criatura sem ficha escreve o teste como `{ "const": n }`. Quando uma reação tenta impedir algo de nível maior, o registro mostra o nível e a rolagem, seguidos da linha habitual se ela tiver sucesso. Sem `above`, uma ação de nível maior não é impedida, e o custo da reação continua gasto.

**O momento depois de um acerto.** Uma entrada em `hit` é como se expressam Shield, um Parry e Uncanny Dodge. O ataque pausa depois da rolagem, e quem foi atingido é consultado antes de qualquer dano. A reação conta para aquele ataque: a rolagem não é feita de novo, mas verificada de novo, contra a defesa dela como estiver agora, então uma condição que soma à defesa pode transformar o acerto em erro, e uma face natural que sempre acerta continua acertando. Uma reação pode aplicar uma condição que dura um ataque (`endsAfter: "attacked"`). Ela cobre este ataque, inclusive o dano, e depois termina. Para escrever "reduzir à metade o dano daquele ataque", aplique `resist-all` por um ataque.

```json
"mechanics": {
  "kind": "buff",
  "targets": "self",
  "budget": "reaction",
  "reaction": { "on": "hit" },
  "applies": [{ "condition": "shielded", "duration": { "rounds": 1, "at": "turn-start" } }]
}
```

O ataque continua exatamente de onde pausou: o restante dos alvos e, para uma ação de criatura feita de outras ações, o restante das partes. Cada rolagem que acerta um combatente com essa reação pausa da mesma forma, e uma luta salva enquanto a janela está aberta volta da mesma forma. Um ataque feito dentro de uma janela (uma ação característica ou uma reação) não pausa, mas um golpe contra quem se afasta pausa (Capability API 1.243). O registro mostra a rolagem e contra o que ela foi feita quando a janela abre e, quando a reação mudou a defesa, se agora ela erra. Oponentes jogados pelo Engine só usam uma reação que aumenta a defesa quando ela transforma o acerto em erro.

Um pacote que nomeia um momento precisa da Capability API 1.33, e um que usa `used` ou `against` precisa da 1.44. Um que espera `hit` precisa da 1.46.

<a id="answering-one-spell-or-only-some-blows"></a>
### Responder a uma magia ou só a alguns golpes

**Responder a uma magia pelo nome** (Capability API 1.117). `against` pode nomear `entries` como `<catalog>/<entry>` ao lado de `catalogs`, e uma correspondência com qualquer um aciona a reação. `also` oferece a mesma reação em até mais três momentos, cada um com o próprio `against`. O `noDamageFrom` de uma condição impede todo o dano das entradas listadas a quem a porta enquanto a condição dura, seja qual for o tipo de dano. O Shield de 5e é usado quando um ataque acerta e quando Magic Missile mira o conjurador, e sob ele Magic Missile não faz nada:

```json
"reaction": {
  "on": "hit",
  "also": [{ "on": "aimed", "against": { "entries": ["spells/magic-missile"] } }]
}
```

```json
{
  "condition": "shielded",
  "modifiers": [{ "to": "defense", "flat": 5 }],
  "noDamageFrom": ["spells/magic-missile"]
}
```

Só o primeiro momento pode cancelar, então uma reação que cancela não tem `also`. O catálogo que uma entrada nomeia precisa ser um que o conjunto tenha. Um nome que não está nesse catálogo nunca aciona a reação. O registro mostra o dano evitado dessa forma como imunidade.

**Responder só a alguns golpes** (Capability API 1.118). Um momento `hit` pode dizer `"blow": "melee"` ou `"blow": "ranged"`. Um golpe é corpo a corpo enquanto o alvo está ao alcance da arma, então uma adaga arremessada de longe é à distância, e a mesma adaga usada ao lado do alvo é corpo a corpo. Uma arma com alcance e sem distância é sempre corpo a corpo, e uma com distância e sem alcance é sempre à distância. Numa luta sem tabuleiro, uma arma que tem alcance conta como uma arma corpo a corpo. `"seesSource": true`, em qualquer momento exceto `falls`, só oferece a reação enquanto quem a tem consegue ver quem causou o momento. Isso exige uma linha de visão entre os dois no tabuleiro (sem tabuleiro, todos veem todos). Um combatente que usou a ação padrão Hide não pode ser visto até o início do próximo turno dele ou, com `combat.hiding`, pelo tempo que [Esconder-se e procurar](ruleset-mechanics.md#hiding-and-searching) indica. O Parry de 5e tem as duas coisas:

```json
"reaction": { "on": "hit", "blow": "melee", "seesSource": true }
```

As duas chaves também podem ser escritas num momento em `also`, e `blow` só num momento `hit`, `aimed` ou `attacked`.

<a id="falls-allies-targets-and-turn-starts"></a>
### Quedas, aliados, alvos e inícios de turno

**Amparar uma queda** (Capability API 1.124). Uma reação em `falls`, inclusive em `also`, responde a uma criatura que cai de uma borda ou a um voador forçado ao chão, antes de a queda causar dano ou deixá-la caída. O alcance e o lado-alvo dela são verificados em relação a quem cai, e o efeito se aplica a essa criatura. Para Feather Fall, dê à entrada estas mecânicas e declare `feather_falling` nas condições vivas da ficha:

```json
{
  "kind": "buff",
  "targets": "ally",
  "range": 60,
  "budget": "reaction",
  "cost": [{ "pool": "slots_1", "amount": 1 }],
  "reaction": { "on": "falls" },
  "applies": [{ "condition": "feather_falling", "duration": { "rounds": 10 } }]
}
```

A entrada de `combat.conditions` dela é `{ "condition": "feather_falling", "fallsSafely": true }`. Enquanto vale, essa condição impede o dano da queda e a condição de caído que uma queda aplicaria; ela não remove uma condição que causou a queda. Use `targets: "self"` para uma reação que só cobre a queda do próprio conjurador. Uma queda não tem entrada de origem, então a reação dela não pode ter `cancels`, `blow`, `seesSource` nem `against`. Uma entrada de alvo único pergunta sobre cada queda separadamente. A condição só afeta a aterrissagem. O Engine não acompanha uma descida lenta.

**Responder por outra criatura** (Capability API 1.131). `for` é `self` por padrão; `ally` exclui quem a tem, enquanto `any` o inclui. Os dois perguntam a quem a tem do lado do alvo dentro do `within` exigido, na unidade de distância do catálogo, e só em `aimed` ou `hit`. Essas chaves também funcionam em cada momento de `also`. `seesSource` ainda exige ver o atacante. Neste exemplo, Protection impõe `own-attacks-disadvantage` à origem antes de os dados do ataque serem rolados. A duração `this-action` dela termina quando a ação se resolve ou é cancelada. Sem um alcance explícito até a origem, a reação de um espectador pode alcançar essa origem; `within` mede a distância até a criatura protegida. Declare `protected_attack` na ficha e dê à condição de combate dele esse efeito:

```json
{
  "kind": "debuff",
  "targets": "enemy",
  "budget": "reaction",
  "reaction": { "on": "aimed", "for": "ally", "within": 5, "at": "source", "seesSource": true },
  "applies": [{ "condition": "protected_attack", "duration": "this-action" }]
}
```

**Colocar a resposta no alvo.** `at: "target"` aplica a reação à criatura atacada, enquanto `source` continua sendo o atacante. Neste exemplo de Shield Guardian, quem usa o amuleto é um aliado a até 5; `parrying` concede `+2` de defesa. Depois da reação, o acerto pausado é verificado contra a nova defesa desse aliado:

```json
{
  "kind": "buff",
  "targets": "ally",
  "range": 5,
  "budget": "reaction",
  "reaction": { "on": "hit", "for": "ally", "within": 5, "at": "target" },
  "applies": [{ "condition": "parrying", "duration": "this-action" }]
}
```

**No início de um turno.** `on: "turn-start"` pergunta quando uma criatura do lado-alvo da entrada começa o turno dentro do alcance dela, antes que essa criatura aja. Essa criatura é a `source`. Uma entrada nociva responde ao outro lado, e uma entrada benéfica, ao próprio lado. Ela não pode ter `cancels`, `blow`, `against` nem `upTo`. A ação de criatura Unnerving Mask pede uma salvaguarda de Wisdom; uma duração de uma rodada contada pelos turnos da criatura afetada dura este turno inteiro e expira no fim dele (deixe `of: "source"` de fora):

```json
{
  "id": "unnerving_mask",
  "name": "Unnerving Mask",
  "range": 30,
  "budget": "reaction",
  "reaction": { "on": "turn-start", "at": "source", "seesSource": true },
  "save": { "save": "wis_save", "difficulty": 14, "onSuccess": "negates" },
  "applies": [{ "condition": "frightened", "duration": { "rounds": 1 } }]
}
```

**Cancelar com uma salvaguarda.** `cancelSave: { save, dc }` exige `cancels`; quem a tem rola com os modificadores de salvaguarda de costume. O sucesso cancela, a falha deixa a ação original se resolver, e os dois gastam a reação. `against.actions` nomeia de uma a doze ações de bloco de estatísticas, comparando o nome inteiro sem distinguir maiúsculas (no máximo 80 caracteres cada). Rock Catching representa pegar a pedra cancelando o ataque inteiro, inclusive todo o dano dele, e não só o dano contundente. Os IDs de salvaguarda são os do seu conjunto (`dex` aqui; `dex_save` no exemplo de 5e incluído):

```json
{
  "on": "aimed",
  "cancels": true,
  "cancelSave": { "save": "dex", "dc": 10 },
  "against": { "actions": ["Rock"] }
}
```

**Amparar várias quedas.** Uma entrada `falls` com `targetCount` maior que um pode mirar em todas as criaturas elegíveis que caem por causa de um mesmo golpe ou efeito, dentro do alcance e no lado-alvo dela. O menu e o diretor escolhem por padrão todas as elegíveis até a contagem, das mais próximas para as mais distantes; o jogador pode mudar a seleção. Uma queda posterior é um evento separado. Feather Fall usa a mesma condição `fallsSafely` de cima:

```json
{
  "kind": "buff",
  "targets": "ally",
  "targetCount": 5,
  "range": 60,
  "budget": "reaction",
  "reaction": { "on": "falls" },
  "applies": [{ "condition": "feather_falling", "duration": { "rounds": 10 } }]
}
```

<a id="not-yet"></a>
## Ainda não

O Engine não faz o que está listado a seguir, então seu conjunto de regras não deve afirmar que faz. Se suas regras precisarem de uma destas coisas, ou de qualquer outra que o Engine ainda não faz, [abra uma issue](https://github.com/Pasta-Devs/Marinara-Engine/issues/new/choose) no repositório do Marinara Engine e diga do que suas regras precisam.

- **O tabuleiro é limitado.** Uma criatura voadora não pode atravessar uma célula sólida, em nenhuma altura, a menos que o `passesObjects` de uma condição permita. Uma criatura só é movida pela própria caminhada, pela caminhada de uma montaria, por um teleporte, pelo que a empurra (uma disputa, uma entrada, a ação de uma criatura, uma zona ou um evento do tabuleiro) e por quem a arrasta ou carrega.
- **A rolagem de uma disputa não abre janela.** Não é possível reagir à rolagem, mas é possível reagir a uma queda ou a um dano que ela cause.
- **Uma entrada só pode esperar oito momentos**, `used`, `aimed`, `hit`, `harmed`, `falls`, `turn-start`, `caught` e `attacked` (veja Janelas, acima). Uma entrada só pode solicitar esses momentos. As outras janelas, como alguém se afastando e a pausa entre dois turnos, são abertas pelo próprio combate. Não há momento para uma salvaguarda ser rolada nem para uma morte.
- **Janelas raramente se encadeiam.** O combate tem uma janela por vez, então quase nada do que se faz dentro de uma janela abre outra: o dano de uma reação não abre outra janela, e um ataque feito como reação ou ação característica não pausa quando acerta. As exceções são uma entrada de catálogo usada como reação, à qual o outro lado pode responder (então uma contra-ação pode ser anulada por outra), um golpe contra quem se afasta, que pausa quando acerta, e uma conjuração lendária, uma ação de covil ou algo preparado, que abrem janelas como abririam num turno. Uma queda que pode ser respondida, causada durante uma janela, fica retida até ela se fechar e depois é consultada na sua vez.
- **Só uma rolagem de ataque é um acerto.** Algo que causa dano sem rolagem de ataque (dardos que acertam automaticamente, uma área contra a qual todos fazem salvaguardas) não abre o momento `hit`.
- **Modificadores de dano só se aplicam a acertos de ataque.** Uma reação pode impor um modificador de dano a quem a tem ou reduzir à metade o dano recebido com `resist-all`; modificadores de dano nunca mudam um efeito que só pede salvaguarda, a menos que definam `alsoUnrolled`.
- **Nada é reembolsado.** O custo de uma ação cancelada permanece gasto.
- **Os `modifiers` de uma condição só podem alterar estes valores:** defesa, rolagens de ataque, ataques contra quem a porta, salvaguardas, a dificuldade das salvaguardas que essa pessoa exige, testes, testes para encontrar essa pessoa, velocidade, máximo de saúde, dano causado e dano recebido. A mesma lista vale para níveis e efeitos de itens. Modificadores de dano só mudam acertos de ataque; só se somam a dano baseado em salvaguarda ou a acertos automáticos quando definem `alsoUnrolled`. As outras chaves de uma condição (veja [Mecânicas de entradas de conjuntos de regras](ruleset-mechanics.md)) alteram mais coisas, como valores de atributo e tamanho.
- **Uma criatura escrita com números simples não tem trilha de ferimentos.** Em um conjunto de regras cuja saúde é uma trilha, essa criatura ainda perde pontos; dê a ela uma `sheet` e os golpes recebidos marcarão casas, mitigados primeiro pelos próprios `resist`, `vulnerable` e `immune`.
- **Um efeito adicional se aplica automaticamente.** `on` tem um valor, `hit`, então o primeiro acerto qualificado do período o aplica, e você nunca é consultado sobre usá-lo.
- **A iniciativa que os ataques movem tem limites.** Um golpe que gasta rola só o número de iniciativa, então nenhuma arma o altera, inclusive o `floor` da arma. Só a absorção do alvo reduz um golpe que toma, e só a dureza dele detém um que gasta. Um colapso termina depois de um número fixo de turnos, independentemente de quanto o número caiu abaixo da linha. Um ataque feito numa janela (um golpe contra quem se afasta, uma reação ou uma ação característica) usa o primeiro estilo.
- **Um oponente inventado não absorve nada e não tem dureza.** Uma criatura que o Game Master cria para uma luta só em números fica limitada à sua escala de ameaça, que não define absorção nem dureza, então ela não tem nenhuma das duas. Uma escrita como `sheet` lê as duas da ficha dela.
