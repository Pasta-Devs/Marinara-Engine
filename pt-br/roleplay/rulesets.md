# Roleplay: jogar com um conjunto de regras

Um chat de Roleplay pode ser jogado com um conjunto de regras de mesa, do mesmo tipo que o Game mode usa. O narrador pede um teste quando acontece algo incerto, o Marinara rola os dados a partir da ficha do personagem e a resposta descreve o resultado da rolagem. Use isso quando quiser dados de verdade e uma ficha de personagem em um roleplay sem começar uma partida de Game mode.

Qualquer conjunto de regras que você tenha instalado para o Game mode funciona, como 5e (SRD 5.1), e as fichas que você já fez para ele no editor de personagens e de personas também.

## Ativar um conjunto de regras em um chat

Antes de começar: instale um conjunto de regras. Veja [Obter um conjunto de regras](../game/rulesets.md#get-a-ruleset).

1. Abra o chat de Roleplay.
2. Abra **Chat settings** (Configurações do chat) e encontre a seção **Ruleset** (Conjunto de regras).
3. Escolha um conjunto de regras na lista. Ela mostra os conjuntos que você tem instalados.
4. O Marinara dá uma ficha a cada membro do chat e diz quantas acrescentou. Cada membro aparece listado abaixo do conjunto de regras.

Cada membro recebe uma cópia da própria ficha para esse conjunto de regras, vinda do editor de personagens ou de personas (veja [Fichas de conjuntos de regras](../characters/colors-and-stats.md#ruleset-sheets)). Um membro sem ficha recebe uma em branco, marcada como **blank sheet** (ficha em branco) na lista, para montar no chat. Sua persona vem primeiro. As mudanças que você faz no chat valem só para esse chat. Elas nunca são copiadas de volta para o personagem ou a persona.

Se não funcionou: um conjunto de regras importado precisa de **Allow custom agent imports** (permitir importações de agentes personalizados) ativado. Veja [Obter um conjunto de regras](../game/rulesets.md#get-a-ruleset).

### Montar uma ficha em branco

1. Na seção **Ruleset**, clique em **Build sheet** (montar ficha) ao lado do membro.
2. A ficha de personagem abre no editor de fichas. Quando o conjunto de regras tem um construtor passo a passo, ele abre ali primeiro, igual ao Game mode e ao editor de personagens.
3. Faça suas escolhas e clique em **Save sheet** (salvar ficha).

### Acrescentar uma ficha para um novo membro

Quando um personagem entrar no chat mais tarde, clique em **Add missing sheets** (adicionar as fichas que faltam). Os membros que já têm ficha continuam com ela.

### Remover uma ficha

Você pode remover a ficha de um membro que não deveria ter uma, como um card de narrador.

1. Na seção **Ruleset**, clique no ícone de lixeira ao lado do membro.
2. Clique em **Remove sheet** (remover ficha).

O chat lembra que você removeu a ficha, então **Add missing sheets** e uma versão mais nova do conjunto de regras não dão uma ficha nova a esse membro. Para dar uma ficha de novo, clique no botão dele depois de **No sheet:** (Sem ficha), como **Give Mira a sheet** (Dar uma ficha a Mira).

### Trocar o conjunto de regras ou desligá-lo

- Escolha **None** (Nenhum) para parar de jogar com o conjunto de regras. As fichas são mantidas, então, se você escolher o mesmo conjunto outra vez, continua de onde parou.
- Escolher outro conjunto reinicia todas as fichas, porque uma ficha feita para um conjunto não funciona com outro.

## Testes durante o jogo

Você escreve seu turno como de costume. Quando seu personagem tenta algo que pode falhar e o resultado importa, o narrador pede um teste em vez de decidir o resultado. Marinara rola os dados usando a ficha, e então o narrador descreve o resultado.

A mensagem pronta mostra um cartão de dados onde o teste aconteceu, com a perícia, a dificuldade, os dados e **Success** (Sucesso) ou **Failure** (Falha). Ações comuns que não podem falhar não recebem teste.

> **Dica:** Alguns modelos ignoram a instrução de pedir testes e decidem o resultado sozinhos. Se nenhum teste aparecer, tente um modelo mais forte na **Connection** (Conexão) do chat.

Testes não são rolados em turnos de **Impersonate** (Personificar). Uma sala multijogador não pode jogar com um conjunto de regras.

## Usar as fichas de personagem

Clique em **Open sheet** ao lado de um integrante na seção **Ruleset**. O botão de pergaminho no topo do painel de trackers abre a ficha da sua persona. A ficha é a mesma que o Game mode mostra, com os mesmos botões **−** e **+** e **Edit ruleset sheet** (editar a ficha do conjunto). Veja [A ficha do conjunto de regras](../game/rulesets.md#the-ruleset-sheet) e [Editar a ficha do conjunto de regras](../game/rulesets.md#edit-the-ruleset-sheet). Uma mudança é salva com a mensagem atual, então cada swipe e ramificação mantém os próprios valores.

O narrador lê as fichas em cada turno e as muda com comandos de ficha na resposta, que o Marinara aplica e esconde da mensagem. Para descansar, diga isso no seu turno, por exemplo "a gente faz um descanso longo". O narrador registra o descanso, e as fichas recuperam tudo o que o conjunto de regras diz que um descanso restaura. Você também pode clicar em um dos botões de descanso de uma ficha.

## Criar seu próprio conjunto de regras

O construtor de conjuntos de regras cria um conjunto de regras pequeno a partir de um formulário, para um sistema que o Marinara não tem. Ele abre pela seção **Chat settings → Ruleset** deste chat: clique em **New ruleset…** (novo conjunto de regras). Um conjunto de regras criado por você funciona no Roleplay e no Game mode. Em um chat sem conjunto de regras, o novo é ativado.

<a id="lay-out-the-sheet"></a>
<a id="tell-the-narrator-about-your-rules"></a>

Para ver as etapas, as opções de dados, [a organização da ficha](../game/rulesets.md#lay-out-the-sheet) e [os prompts do narrador](../game/rulesets.md#tell-the-narrator-about-your-rules), veja [Criar seu próprio conjunto de regras](../game/rulesets.md#make-your-own-ruleset).

<a id="change-a-ruleset-you-made"></a>

Para mudar um conjunto de regras que você criou, ative-o em um chat e clique em **Edit ruleset** (editar o conjunto de regras) em **Chat settings → Ruleset**. O chat passa para a nova versão e mantém todas as fichas. Veja [Mudar um conjunto de regras que você criou](../game/rulesets.md#change-a-ruleset-you-made).

## Solução de problemas

| Sintoma | Solução |
| --- | --- |
| **This chat's ruleset is not installed here, so its checks and sheets are paused.** | Instale o conjunto de regras de novo ou escolha outro. |
| O narrador nunca pede testes. | Use um modelo mais forte para o chat. Alguns modelos ignoram a instrução dos testes. |
| Um personagem novo não tem ficha. | Clique em **Add missing sheets**. |

## Guias relacionados

- [Game mode: jogar com um conjunto de regras](../game/rulesets.md)
- [Game mode: dados e testes de perícia](../game/dice-and-skill-checks.md)
- [Roleplay mode: primeiros passos](getting-started.md)
