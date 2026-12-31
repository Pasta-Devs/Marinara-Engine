# Escrever conjuntos de regras de Game mode

Um conjunto de regras informa ao Game mode como funciona um sistema de mesa: quais dados um teste rola, o que há na ficha de personagem, quais recursos são gastos e o que um descanso recupera. Escreva um para trazer o seu próprio sistema para o Game mode e compartilhá-lo. Para jogar com um conjunto de regras criado por outra pessoa, veja [Jogar com um conjunto de regras](../game/rulesets.md).

Um conjunto de regras é um arquivo JSON. São dados, não código, então nada nele é executado e importá-lo não pode prejudicar o seu computador. Leia o texto do Game Master antes de importar o arquivo de outra pessoa, porque esse texto é enviado ao modelo em toda partida que usa o conjunto de regras.

Esta página trata de começar, testar e compartilhar um conjunto de regras. Para planejá-lo primeiro (como as partes se encaixam, até onde aprofundar o combate e o que funcionou para outros sistemas), leia o [Guia de criação de conjuntos de regras](ruleset-design-guide.md). Para criar um conjunto de regras pequeno em um formulário em vez de um arquivo JSON, use **Chat settings → Ruleset → New ruleset…** (Configurações do chat → Conjunto de regras → Novo conjunto de regras…) (veja [Crie seu próprio conjunto de regras](../game/rulesets.md#make-your-own-ruleset)).

<a id="start-a-ruleset"></a>

## Começar um conjunto de regras

1. Copie o arquivo de exemplo que corresponde ao jeito como o seu sistema rola os dados:
   - [`ember-roads.json`](https://github.com/Pasta-Devs/Marinara-Engine/blob/staging/docs/examples/rulesets/ember-roads.json) é um pequeno sistema de 2d6 com três atributos. Ele mostra que nada no formato pressupõe um d20 ou seis atributos.
   - [`gravewatch.json`](https://github.com/Pasta-Devs/Marinara-Engine/blob/staging/docs/examples/rulesets/gravewatch.json) é uma pequena reserva de dados de dez faces com três pontuações e seis ofícios.
   - O [pacote 5e (SRD 5.1)](https://github.com/Pasta-Devs/Marinara-Agents/tree/staging/packages/ruleset-5e-2014) oficial, um exemplo completo. O `ruleset.json` e os `catalogs/` dele são o que o Agent organizer instala.
2. Troque `id` pelo seu. Um ID é feito de letras minúsculas, dígitos e hífens simples, como `ember-roads`.
3. Abra a sua cópia em um editor de texto, como o Bloco de Notas ou o VS Code, e salve-a com a terminação `.json`. Mude primeiro `name`, depois os nomes dos atributos em `sheet` e, por fim, `rests` e o texto de `gm`. [Partes do arquivo](#parts-of-the-file) lista cada chave, e [Páginas de referência](#reference-pages) traz os links para as páginas que as explicam.
4. Importe o arquivo (veja [Experimentar o seu conjunto de regras](#try-your-ruleset)). A importação verifica o arquivo inteiro antes de salvar qualquer coisa e informa os três primeiros problemas com o lugar deles no arquivo.
5. Crie uma partida nova (veja [Game mode: primeiros passos](../game/getting-started.md)), escolha o seu conjunto de regras em **Rules** (regras) e jogue alguns testes.

Se não funcionou, veja [Solução de problemas](#troubleshooting).

Para receber ajuda do editor enquanto digita, adicione isto como a primeira linha dentro das chaves externas do arquivo. Isso aponta o editor para o JSON Schema:

```json
"$schema": "https://raw.githubusercontent.com/Pasta-Devs/Marinara-Engine/staging/docs/extending/ruleset.schema.json",
```

O esquema detecta chaves mal escritas e tipos errados. Ele não consegue verificar se os nomes apontam para coisas que existem, como uma perícia que nomeia um atributo. A importação faz isso. Você pode adicionar uma linha `"$comment": "..."` a qualquer objeto para deixar uma nota para si mesmo. O Engine a ignora.

<a id="what-a-ruleset-can-and-cannot-do"></a>

## O que um conjunto de regras pode e não pode fazer

Um conjunto de regras preenche as lacunas de uma mecânica que o Engine já conhece. O Engine conhece cinco formas de resolver um teste, e o seu arquivo escolhe uma com `resolution.kind`:

- **`dice-sum`**: rolar alguns dados, somar números da ficha e alcançar ou superar uma dificuldade. Isso cobre sistemas d20, sistemas de 2d6 mais atributo e muitos outros.
- **`dice-pool`**: rolar a quantidade de dados do próprio personagem e contar os que atingem um alvo. Isso cobre sistemas em que uma pontuação é um punhado de dados, e não um bônus.
- **`dice-highest`**: rolar uma reserva e ler o maior dado, ou somar os maiores. Isso cobre Blades in the Dark e Trophy Dark.
- **`roll-against`**: rolar igual ou abaixo (ou acima) do número da ficha. Isso cobre perícias percentuais e testes de GURPS.
- **`symbol-pool`**: monte e melhore dados narrativos, depois cancele símbolos opostos. Isso cobre os testes e as lutas de Genesys.

Os cinco são descritos por completo em [Tipos de resolução](ruleset-checks.md#resolution-kinds). O [Guia de criação de conjuntos de regras](ruleset-design-guide.md#checks-dice-and-the-sheet) lista mais sistemas em que cada tipo se encaixa.

Uma mecânica que não se encaixa nessas formas, como reservas opostas ou reservas somadas com um dado curinga (como em OpenD6), não pode ser escrita em um arquivo de conjunto de regras. Ela precisa de um novo tipo de resolução dentro do Engine, o que é uma contribuição de código com testes. Se o seu sistema precisa de um, [abra uma solicitação de recurso](https://github.com/Pasta-Devs/Marinara-Engine/issues/new/choose) no repositório do Engine e descreva a mecânica com algumas rolagens resolvidas. Essas rolagens viram os testes.

O mesmo vale para qualquer outra coisa que falte no Engine para o seu conjunto de regras funcionar, em testes, fichas, itens ou lutas: [abra uma issue](https://github.com/Pasta-Devs/Marinara-Engine/issues/new?template=feature_request.md) no repositório do Engine e diga do que as suas regras precisam, em vez de adaptar as regras para que se encaixem.

O Game mode resolve uma luta com o combate próprio do Marinara ou com as regras do seu conjunto de regras. Um bloco opcional `battle` permite que o combate do Marinara use os números das suas fichas de personagem: veja [Batalhas](ruleset-combat.md#battles-lending-the-sheet-to-marinaras-combat). Um bloco opcional `combat` define como o próprio conjunto de regras resolve a luta: veja [Combate](ruleset-combat.md#combat-a-fight-your-own-rules-resolve). Um bloco opcional `cya` define lutas como algumas escolhas importantes: veja [Capability API 1.882](../development/optional-agent-packages.md#capability-api-1882-a-rulesets-choose-your-action-fights). A **Combat preference** (preferência de combate) da partida escolhe a apresentação **Turn-based**, um campo de batalha **Tactical** quando o conjunto de regras define distância, **Choose Your Action** quando ele tem um bloco `cya`, ou **Narrated** (narrado), em que o Game Master conta a luta na história e nenhuma regra a resolve. Um conjunto de regras pode limitar quais dessas opções as partidas dele usam com `combat.styles`, em que `classic` é o id de **Turn-based** (veja [Posições: uma luta no tabuleiro](ruleset-combat.md#positions-a-fight-on-a-board)). Para saber quais tipos combinam com as suas regras, veja [Escolher os tipos de combate para o seu conjunto de regras](ruleset-design-guide.md#choose-the-combat-types-for-your-ruleset). Até onde um conjunto de regras deve aprofundar as lutas está em [Combate](ruleset-design-guide.md#combat), no Guia de design de conjuntos de regras.

<a id="parts-of-the-file"></a>

## Partes do arquivo

| Chave | Conteúdo |
| --- | --- |
| `schemaVersion` | Sempre `1`. |
| `id`, `version` | O nome do conjunto de regras para o Engine e um número inteiro que você aumenta a cada mudança publicada. |
| `name` | O que os jogadores veem no assistente de configuração. |
| `edition` | Opcional. Uma linha sobre a edição ou o rascunho. |
| `license` | Opcional. Um ID SPDX e o texto de atribuição que a sua fonte exige. |
| `coverage` | O que o conjunto de regras cobre e o resumo de uma linha exibido no assistente de configuração. |
| `resolution` | Como um teste ou uma salvaguarda é rolado. |
| `sheet` | Tudo o que há na ficha de personagem. |
| `party` | Opcional. Uma ficha compartilhada da equipe, como uma tripulação, um navio ou pontos de história compartilhados. |
| `clocks` | Opcional. Relógios de progresso que o Game Master cria e avança, e os tamanhos que ele pode usar. |
| `rests` | O que cada tipo de descanso restaura e limpa. |
| `gm` | O texto fornecido ao modelo do Game Master e os valores da ficha que ele vê de cada personagem. |
| `gmReference` | Opcional. Regras mais completas para o Game Master, até 16.000 caracteres. |
| `catalogs` | Opcional. Entradas prontas que o editor de fichas oferece, para que os jogadores não digitem listas longas à mão. |
| `items` | Opcional. Os termos usados pelos seus itens: categorias, raridades, estatísticas, espaços, dinheiro. |
| `battle` | Opcional. O que uma batalha pode ler da ficha e o que ela grava de volta depois. |
| `combat` | Opcional. Como as suas próprias regras resolvem uma luta e o que a tela de batalha mostra em seguida. |
| `cya` | Opcional. Como uma luta acontece em Choose Your Action. |
| `layers` | Opcional. Variantes do seu conjunto de regras que um jogador ativa quando uma partida é criada. |

[Fichas de conjuntos de regras](ruleset-sheets.md) explica `sheet`, `party`, `clocks`, `rests`, `gm` e `gmReference`. As outras chaves têm uma página cada (veja [Páginas de referência](#reference-pages)).

O arquivo pode ter até 512 KB (256 KB antes da Capability API 1.340). O texto que vai parar num prompt (nomes, rótulos, texto do Game Master) não pode conter quebras de linha, colchetes nem chaves duplas.

Os ids dentro da ficha (atributos, perícias, campos, reservas e assim por diante) usam letras minúsculas, dígitos e sublinhados, começando com uma letra, como `grit_max`. Mantenha os ids estáveis depois de publicar, porque personagens salvos, outros conjuntos de regras que usam seus catálogos e sobreposições de Experiences apontam para eles.

<a id="reference-pages"></a>

## Páginas de referência

Leia as páginas de conjuntos de regras nesta ordem:

1. Escrever conjuntos de regras para Game mode (esta página): começar, testar e compartilhar um conjunto de regras.
2. [Guia de criação de conjuntos de regras](ruleset-design-guide.md): planejar um conjunto de regras, escolher o quanto ele aprofunda as lutas e aprender com sistemas já convertidos.
3. As páginas de referência abaixo, um assunto por página, na ordem em que você provavelmente vai precisar delas.
4. [Escrever pacotes de criaturas](writing-creature-packs.md): arte para o seu bestiário no tabuleiro de batalha.

As páginas de referência:

- [Testes de conjuntos de regras](ruleset-checks.md): os cinco tipos de resolução, as faixas de resultado, os testes que rolam do próprio jeito e os gastos ou amuletos que mudam uma rolagem.
- [Fichas de conjuntos de regras](ruleset-sheets.md): atributos, perícias, campos e listas, estados vivos, trilhas de ferimentos, penalidades, descansos, o texto do Game Master, a ficha do grupo e os relógios de progresso.
- [Catálogos de conjuntos de regras](ruleset-catalogs.md): entradas prontas que o editor de fichas oferece num seletor.
- [Mecânicas de entradas de conjuntos de regras](ruleset-mechanics.md): o bloco `mechanics` de uma entrada de catálogo, lido por testes, descansos e lutas.
- [Construtor de personagens de conjuntos de regras](ruleset-character-builder.md): criar um personagem em etapas, de raça e classe a pontuações, proficiências, magias e equipamento.
- [Itens de conjuntos de regras](ruleset-items.md): categorias, armas, armaduras, munição, saque, dinheiro, equipamento inicial e mercados.
- [Combate de conjuntos de regras](ruleset-combat.md): o bloco `battle` e o bloco `combat`, com o bestiário, o tabuleiro, as reações e as disputas.
- [Camadas, traduções e migrações de conjuntos de regras](ruleset-layers-and-translations.md): variantes que um jogador ativa para uma partida, traduções e a transferência de valores para novos IDs quando uma ficha muda.

<a id="try-your-ruleset"></a>

## Experimentar o seu conjunto de regras

Antes de começar, ative **Allow custom agent imports** (permitir importações de agentes personalizados) em **Settings → Advanced → Danger zone** (Configurações → Avançado → Zona de perigo). Os conjuntos de regras importados usam o mesmo botão liga/desliga de segurança dos agentes importados, então ele fica desligado até você ativá-lo. A importação também precisa de acesso por localhost ou do segredo de administrador (em **Settings → Advanced → Server & updates → Admin access**).

1. Abra o painel **Agents** (agentes) e escolha o botão **Import agents** (importar agentes), o ícone de download na fileira de botões no topo do painel.
2. Escolha **Game mode ruleset** (conjunto de regras do Game mode) e selecione o seu arquivo JSON, ou um arquivo de pacote de conjunto de regras terminado em `.ruleset.json` (veja [Compartilhar o seu conjunto de regras](#sharing-your-ruleset)).
3. Leia a revisão. Ela mostra o nome, a versão, a licença, o que o conjunto de regras cobre e o texto do Game Master. Escolha **Import** (importar).

O seu conjunto de regras aparece na seção **Rules** do painel e na opção **Rules** do assistente de configuração para novas partidas. Um conjunto de regras importado de um arquivo é classificado como `local/<your id>`, então ele nunca é confundido com um conjunto oficial ou com o de outra pessoa.

<a id="change-a-ruleset-you-already-imported"></a>

### Alterar um conjunto de regras já importado

Uma versão importada nunca é reescrita. Se você importar um arquivo alterado com a mesma `version`, a importação é recusada e pede que você aumente o número. Uma partida continua na versão em que foi criada até o jogador escolher **Update this game** (atualizar este jogo) no Journal dela, então uma importação nunca muda os cálculos de uma campanha em andamento.

Enquanto você faz o rascunho, o ciclo é: editar, aumentar `version`, importar e depois iniciar uma partida nova ou atualizar aquela em que você testa. As versões antigas continuam instaladas ao lado da nova até você remover o conjunto de regras da seção **Rules**. Remover um conjunto de regras que uma partida ainda usa faz essa partida dizer que o conjunto de regras dela está ausente até você importá-lo de novo.

Se você mudar a estrutura da ficha (adicionar, remover ou renomear coisas), aumente também `sheet.version`. As fichas existentes são lidas com tolerância: os valores que a nova ficha não conhece são mantidos, e os que faltam recebem os seus padrões.

<a id="sharing-your-ruleset"></a>

## Compartilhar o seu conjunto de regras

Há quatro formas de compartilhar. Uma Experience também pode acrescentar conteúdo de aventura ao seu conjunto de regras com uma sobreposição (veja [Camadas, sobreposições e migrações](ruleset-design-guide.md#layers-overlays-and-migrations)).

### Como arquivo

Envie o arquivo JSON para um amigo. Ele o importa do mesmo jeito que você.

<a id="as-a-package-file"></a>

### Como arquivo de pacote

Um conjunto de regras grande demais para um único arquivo, com catálogos em arquivos próprios, é compartilhado como um único arquivo JSON simples chamado `<name>.ruleset.json`. Ele contém o manifesto do pacote e os documentos do conjunto de regras, cada um guardado em base64 (uma forma de escrever um arquivo como texto simples):

```json
{
  "format": "marinara-ruleset",
  "version": 1,
  "manifest": { "kind": ["ruleset"], "…": "the package manifest" },
  "files": {
    "ruleset.json": "<base64>",
    "catalogs/spells.json": "<base64>",
    "locales/ru.json": "<base64>"
  }
}
```

O manifesto lista `ruleset.json`, cada `catalogs/<id>.json` e cada tradução em `locales/<language>.json` em `contributions.assets.paths` e em `files`, com o tamanho e o sha256 (uma impressão digital do arquivo) de cada um. Um editor de conjuntos de regras como o Pixelforge cria esse arquivo. **Import agents** → **Game mode ruleset** recebe o arquivo e mostra a mesma revisão de um arquivo de conjunto de regras, com cada catálogo e o número de entradas dele. Um pacote de idioma (uma tradução em seu próprio arquivo) é escolhido junto com o arquivo `.ruleset.json` na mesma importação. Só é usado o pacote do idioma atual do Marinara, ou o pacote do seu idioma-base (`pt` para `pt-BR`).

O arquivo é lido como dados e nunca é instalado como pacote. Nada nele é compactado, então seu conteúdo nunca é maior que o próprio arquivo. Limites:

- Ele é classificado como `local/<its id>`, como um arquivo de conjunto de regras.
- Ele tem no máximo 132 MB, com até 12 arquivos de catálogo de 2 MB cada e 40 traduções de 8 MB cada (veja [Traduções](ruleset-layers-and-translations.md#translations)).
- Uma versão abrange o conjunto de regras e os catálogos dele juntos, então um catálogo alterado também exige uma `version` maior.
- Pacotes de conjunto de regras não são aceitos como zip.

Ele é recusado, com o motivo, se:

- contiver outra chave ou qualquer outro arquivo, ou um documento que não seja base64 estrito ou não seja texto UTF-8
- o manifesto dele pedir mais do que um conjunto de regras precisa (qualquer código, permissão ou outra contribuição)
- um arquivo não for o que o manifesto lista
- um `$comment` passar de 2.000 caracteres, ou `$schema` nomear qualquer coisa além do esquema do próprio Engine
- o conjunto de regras ou um catálogo não passar na validação

### De um repositório do GitHub

Se você mantém o seu trabalho em um repositório público do GitHub, coloque cada conjunto de regras em uma pasta `rulesets` na raiz do repositório, um arquivo por conjunto de regras:

```text
your-repository/
  agents.json        (optional, only if you also share agents)
  rulesets/
    ember-roads.json
    another-system.json
```

Um usuário adiciona o seu repositório uma vez, revisa o que ele contém e sincroniza depois para receber novas versões. A lista de repositórios personalizados é um recurso avançado. A pessoa que executa o servidor a ativa com `ENABLE_CUSTOM_AGENT_REPOS=true` e depois abre **Agents → Agent organizer → Custom sources** (Agentes → Organizador de agentes → Fontes personalizadas). Os conjuntos de regras de um repositório são classificados sob o nome do dono do repositório, como `alice/ember-roads`, para que dois autores possam publicar um conjunto de regras chamado `v20` sem conflito.

Dois limites se aplicam. Um repositório pode conter no máximo 32 arquivos JSON diretamente dentro de `rulesets`, e um que tenha mais é recusado. Uma conta chamada `local` não pode publicar conjuntos de regras, porque `local/` é reservado aos conjuntos de regras importados de um arquivo.

### No catálogo oficial

Um sistema muito jogado e com licenciamento claro pode ser oferecido a todos pelo **Agent organizer**. Para propor um, abra um pull request no repositório [Marinara-Agents](https://github.com/Pasta-Devs/Marinara-Agents). Veja o pacote `ruleset-5e-2014` de lá para conferir a estrutura.

<a id="through-the-official-agents-catalog"></a>

Um conjunto de regras publicado no catálogo é um arquivo de pacote de conjunto de regras exatamente neste formato, `<id>.ruleset.json`, nunca um pacote zip. O manifesto dele declara Capability API 1.374 ou mais recente, então ele nunca é oferecido a um Engine mais antigo. O Engine o lê com o mesmo leitor e as mesmas verificações de um arquivo de pacote que você importa, exige que ele corresponda ao manifesto listado pelo catálogo e o instala como qualquer pacote do catálogo. Um conjunto de regras do catálogo cujo artefato é um zip é recusado antes de qualquer download; os conjuntos de regras já instalados continuam funcionando. Um conjunto de regras oficial mantém seu id simples, sem `local/` nem nome de proprietário na frente.

<a id="licensing"></a>

## Licenciamento

Publique apenas textos de regras que você tem o direito de compartilhar. Muitos sistemas publicam um documento de referência sob uma licença aberta, e é desse documento que você pode copiar. Coloque em `license` o ID da licença (um ID SPDX, um nome padrão curto como `CC-BY-4.0`) e o texto de atribuição que a licença pede. Não copie textos de livros de regras que não tenham licença aberta. Um conjunto de regras precisa principalmente de nomes e números. Escreva o texto do Game Master com as suas próprias palavras.

<a id="troubleshooting"></a>

## Solução de problemas

- **A importação diz que um nome não existe.** Algo no arquivo aponta para um ID que não foi declarado, como uma perícia que nomeia um atributo que você removeu. A mensagem informa o caminho até a linha.
- **A importação diz que uma versão já está instalada com conteúdo diferente.** Aumente `version` e importe de novo.
- **O meu conjunto de regras não aparece no assistente de configuração.** Confira se **Allow custom agent imports** está ativado. Enquanto estiver desativado, os conjuntos de regras importados ficam fora das partidas novas, e as partidas que já usam um continuam funcionando.
- **Uma partida diz que o conjunto de regras dela está ausente.** A versão exata que a partida usa não está instalada. Importe essa versão do arquivo de novo.
- **As minhas regras precisam de algo que o Engine não consegue fazer.** Se nenhuma chave ou valor nas páginas de referência cobre uma regra de que o seu sistema precisa, [abra uma issue](https://github.com/Pasta-Devs/Marinara-Engine/issues/new?template=feature_request.md) no repositório do Engine. Diga o que a regra faz e dê um exemplo resolvido de uma partida.
