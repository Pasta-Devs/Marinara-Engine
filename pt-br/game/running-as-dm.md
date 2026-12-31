# Game Mode: conduzir um jogo como DM

Você pode conduzir um jogo por conta própria em vez de deixar a história com a IA. Você escreve as cenas e decide o que acontece. O Game Master (GM) de IA coloca as cenas na tela e cuida das regras, dos dados, das fichas de personagem e das lutas. Em um jogo compartilhado, o anfitrião é o DM.

<a id="choose-who-runs-the-game"></a>
## Escolha quem conduz o jogo

No assistente de configuração, a etapa **Grupo** tem a opção **Who runs the game** (quem conduz o jogo):

| Opção | O que você faz | O que a IA faz |
| --- | --- | --- |
| **AI Game Master** (Game Master de IA) | Joga com o seu personagem. | Conduz a história, as regras e as lutas. É o padrão. |
| **Co-DM** | Joga e também orienta a história: diz ao GM o que acontece em seguida e quando as lutas começam. | Cuida das regras, dos dados e das fichas e segue as suas orientações. |
| **You are the DM** (você é o DM) | Escreve as cenas. Você não tem um personagem na história. | Coloca as cenas na tela e cuida das regras, dos dados, das fichas, das lutas e das reações do grupo. |

Com **Co-DM** ou **You are the DM**, aparecem mais duas configurações:

- **The AI can start fights too** (a IA também pode iniciar lutas): quando esta opção está desativada, uma luta só começa quando você pede.
- **The AI plays the party's reactions** (a IA interpreta as reações do grupo; só em **You are the DM**): depois da sua cena, os membros do grupo que nenhum jogador controla reagem dentro do personagem. Quando esta opção está desativada, eles dizem apenas o que você escreve para eles.

Você também pode escrever uma **Opening scene (optional)** (cena de abertura opcional). O jogo começa com ela, palavra por palavra. Deixe o campo vazio para a IA preparar apenas o primeiro passo da história e depois passar o controle para você.

<a id="write-your-story"></a>
## Escreva a história

Na etapa **Objetivos**, **Your story (optional)** (sua história opcional) contém o enredo que você planeja: os grandes momentos, os vilões, os segredos e como ele pode terminar. O GM segue esse enredo e nunca o reescreve, e os outros jogadores nunca o veem. Se você escrever os passos como uma lista, a tela do DM os mostra como o plano da história.

Você pode mudar quem conduz o jogo e a história a qualquer momento em **Sessão → DM → Configurações**.

<a id="write-a-turn"></a>
## Escreva um turno

Quando você é o DM, você escreve o turno como uma cena na caixa de mensagem. O GM a coloca na tela quase palavra por palavra e acrescenta o que ela implica: rolagens, mudanças nos itens e nas fichas, mudanças de cena e de música.

Coloque tudo que só o GM deve saber entre parênteses duplos, como `((the innkeeper is lying))`. O GM lê esse texto e nunca o mostra na história. Os outros jogadores nunca o veem, e os resumos da história, o agente Lorebook Keeper e os retratos também não o leem.

As **DM tools** (ferramentas do DM) acima da caixa de mensagem ajudam você a escrever:

- **Write draft** (escrever rascunho) escreve a próxima cena a partir das suas notas, para você editar.
- **Polish** (refinar) melhora a redação da cena e mantém tudo que acontece.
- **Ideas** (ideias), **Person** (pessoa), **Fight** e **Recap** sugerem o que pode acontecer em seguida, criam uma pessoa nova, preparam uma luta para o grupo ou resumem a história até aqui.
- **Make something happen** (fazer algo acontecer) acrescenta uma ação ao seu turno: pedir um teste, iniciar uma luta, dar ou tirar um item, curar ou ferir alguém, dar uma recompensa, mudar a cena, trazer alguém ou encerrar a sessão. Um teste pode ser oculto: o GM compara a perícia do personagem com a dificuldade sem rolar dados, e os jogadores nunca veem o teste.

<a id="the-dm-screen"></a>
## A tela do DM

Pressione `Shift+D` ou clique em **DM screen** (tela do DM) nas ferramentas do DM para abrir a tela do DM sobre o jogo. `Esc` leva você de volta à história. Ela mostra:

- **Grupo**: a saúde de cada membro e ações com um toque.
- **Story plan** (plano da história): os passos da história ou os objetivos de uma Experience. Marque o passo em que a história está agora, e o GM é avisado.
- **People met** (pessoas conhecidas) e **Lugares**, agrupados por onde estão, com o lugar do grupo primeiro. **Add person** (adicionar pessoa) acrescenta alguém ao jogo, com um segredo que só o GM sabe.
- **Prepared fights** (lutas preparadas): as lutas de uma Experience e as que você salvou, prontas para começar.
- **My notes** (minhas notas): notas privadas que só você vê. Elas nunca são enviadas ao GM.

Os links na tela abrem o editor de dados do jogo, onde você pode mudar missões, lutas, pessoas e o arco da história da IA.

<a id="fights"></a>
## Lutas

Com o estilo de combate **Narrado**, uma luta acontece nas suas cenas. O GM joga os turnos dos inimigos que você deixa em aberto, seguindo as regras, mas nunca decide como a luta termina. Essa decisão é sua.

Enquanto uma luta narrada está em andamento, a tela do DM mostra um **Fight tracker** (tracker de luta): a rodada, a saúde e a condição de cada inimigo e se ele ainda está na luta. Iniciar uma luta preparada preenche esse tracker. O GM vê os números que você define a cada turno e narra com base neles. Para terminar, use **End fight** (encerrar luta): **Party wins**, **Foes give up**, **Party escapes** ou **Party loses**.

Com os outros estilos de combate, as lutas usam a tela de batalha habitual. Veja [Game Mode: combate](combat.md).

<a id="related-guides"></a>
## Guias relacionados

- [Game mode: primeiros passos](getting-started.md)
- [Game mode: configurações da história](story-settings.md)
- [Game Mode: combate](combat.md)
- [Game mode: sessões e saves](sessions-and-saves.md)
