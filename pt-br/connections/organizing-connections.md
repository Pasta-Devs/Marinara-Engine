# Organizando as conexões

Neste guia você aprende a manter as contas e os modelos em ordem no painel **Connections** (Conexões): recolher, dar estrela, mover, remover, pastas, Shuffle e exportação. Para adicionar uma conta, veja [Conectando a um provedor de IA](connecting-to-a-provider.md).

No computador, o painel **Connections** pode flutuar em uma janela própria. Ele abre com largura suficiente para mostrar as configurações de um modelo, um dispositivo ou outra lista de modelos ao lado da lista de contas. Veja [Deixar um painel flutuando ao lado do seu trabalho](../chats/windows-and-layouts.md#float-a-panel-beside-your-work-computer).

## A lista de contas

A aba **Accounts** (contas) do painel lista as suas contas. Cada conta mostra a imagem, o nome, o número de modelos e o endereço. Quando uma conta precisa da sua atenção, um rótulo ao lado do nome informa o motivo: **Off**, **Needs key**, **Low balance** (saldo baixo: resta menos de 1 na moeda da conta) ou **No credit left** (sem crédito). Quando Marinara consegue ler o saldo ou o uso do plano de uma conta, mostra esses dados em **Edit account** (editar conta), em **Usage and balance** (uso e saldo). Uma linha de modelo mostra a imagem do modelo, o nome dele e selos como a tarefa que ele faz (**Main**, **Agents**, **Images**), **Custom settings**, o preço ou **Plan**, para os modelos incluídos em uma assinatura. Os modelos que Marinara executa neste dispositivo ficam na aba **Built-in** (embutido). Veja [Como configurar o Built-in model](local-model.md).

Clique na linha de uma conta para recolher os modelos dela e clique de novo para mostrá-los. Marinara lembra quais contas você recolheu.

No topo da aba **Accounts**, **Add** (adicionar) abre **Add account** (adicionar conta), e **Import / Export** (importar / exportar) abre **Import / Export connections** (importar / exportar conexões; veja [Exportar e importar](#export-and-import)). A caixa de busca, **Search N models** (buscar N modelos), filtra a lista conforme você digita. **Sort accounts** (ordenar contas), ao lado dela, ordena as contas: **Manual order** (ordem manual; arraste para reordenar), **A-Z**, **Z-A**, **Newest** (mais novos) ou **Oldest** (mais antigos). **New folder** (nova pasta) adiciona uma pasta (veja [Pastas](#folders)).

**More actions** (mais ações, o botão de três pontos), ao lado da caixa de busca, tem estes itens:

| Item | O que faz |
| --- | --- |
| **Select models** (selecionar modelos) | Permite mover, exportar ou excluir vários modelos de uma vez. |
| **Export all accounts** (exportar todas as contas) | Veja [Exportar e importar](#export-and-import). |
| **Fold all accounts**, **Open all accounts** | Recolhe ou abre todas as contas. |
| **Group by account** (agrupar por conta), **Group by folder** (agrupar por pasta) | Troca o jeito de agrupar os modelos. Veja [Pastas](#folders). |
| **Show only Off or Needs key** | Lista só as contas que precisam de atenção. A opção aparece apenas quando alguma conta precisa de atenção. |
| **Show cost badges**, **Prices, plan badges and balances** (preços, selos de plano e saldos) | Mostra o preço de cada modelo e os selos de plano e saldos que Marinara lê dos seus serviços. |

Algumas contas alcançam modelos de vários criadores, como o NanoGPT ou um proxy. Os modelos delas ficam agrupados em títulos como **via NanoGPT**.

### Ações da conta

Clique em **⋯** na linha de uma conta:

| Ação | O que faz |
| --- | --- |
| **Edit account** (editar conta) | Abre as configurações dela, entre elas **Name**, **Address**, **API key** e **Use this account**. |
| **Replace key** (substituir a chave) | Cola uma chave nova. Se a chave antiga está em outras contas, Marinara pergunta se deve atualizar essas contas também. |
| **Test** (testar) | Verifica a chave e mostra o resultado. |
| **Add model** (adicionar modelo) | Abre a lista de modelos da conta. |
| **Select models** (selecionar modelos) | Permite mover ou excluir vários modelos de uma vez. |
| **Duplicate** (duplicar) | Adiciona uma cópia da conta, com cópias dos modelos dela. |
| **Turn off** / **Turn on** (desligar / ativar) | Faz Marinara parar de usar a conta ou voltar a usá-la. |
| **Delete account** (excluir conta) | Veja abaixo. |

Para excluir uma conta, clique em **Delete account**. Marinara pede confirmação e lista o que usa os modelos dela, em **Used by** (usado por): chats, agentes, modelos e tarefas. Clique em **Delete with its N models** (excluir com os N modelos dela) para remover a conta e os modelos dela. Esses chats e essas tarefas passam a precisar de outro modelo. Se um modelo não puder ser removido, o editor lista esse modelo em **This account still has models. Remove these first:**. Abra cada um e remova-o.

Em **Edit account**, **Test account** (testar conta) verifica a chave, **Usage and balance** (uso e saldo) mostra o uso do plano e **More options** tem **Requests per minute** e **Parallel requests**.

### Ícones dos provedores

Cada conta mostra o ícone do serviço dela. Os ícones vêm com Marinara e nunca são carregados da internet. Um endereço personalizado mostra o ícone de um servidor ou gateway conhecido quando o endereço ou o nome contém um deles, como Ollama, LM Studio, KoboldCpp, Bifrost ou LiteLLM. Caso contrário, mostra a primeira letra do nome. Para escolher uma imagem sua, clique na imagem de uma conta e escolha o logotipo de um serviço, envie uma imagem ou use letras.

<a id="starred-models"></a>

## Modelos com estrela

A estrela marca os modelos que você quer encontrar rápido. Os modelos com estrela aparecem em **Starred** (com estrela), perto do topo de todo seletor de modelos. Isso vale para as janelas **Model for** (modelo para) da aba **Jobs** (tarefas), para o **Model for this chat** e para os campos de modelo em **Chat settings** (configurações do chat) e no editor de agente.

Para dar estrela a um modelo, clique na estrela dele na lista **Add model** da conta ou escolha **Star** (dar estrela) no menu **⋯** do modelo. Dar uma tarefa a um modelo também o salva.

Para tirar a estrela de um modelo, clique na estrela de novo. Marinara remove o modelo e mostra **Undo** (desfazer) por alguns segundos. Marinara mantém o modelo, sem a estrela, quando um chat o usa, quando ele tem um papel em **Jobs**, quando tem configurações próprias ou quando é o último modelo da conta. A mensagem informa o motivo.

Para mudar a ordem, clique em **Edit order** (editar ordem) ao lado de **Starred** no seletor de modelos e arraste um modelo pela alça. Você pode misturar modelos de contas diferentes em qualquer ordem. Pelo teclado, coloque o foco em uma alça e pressione **Alt + Up** ou **Alt + Down**. Ao terminar, clique em **Done** (concluído). Enquanto você muda a ordem, clicar em um modelo não o seleciona. A ordem é salva junto com as outras configurações, então aparece igual em todos os dispositivos. A lista **Starred** de cada conta segue essa ordem. Um modelo que receber uma estrela depois entra no fim.

## Ações do modelo

Clique em **⋯** na linha de um modelo:

| Ação | O que faz |
| --- | --- |
| **Use for…** | Abre a lista de tarefas. Clique em uma para atribuí-la ao modelo, como na aba **Jobs**. Uma marca indica as tarefas que já foram atribuídas. |
| **Edit model** (editar modelo) | Abre as configurações dele. Clicar na linha do modelo faz o mesmo. |
| **Move to account…** (mover para a conta) | Move o modelo para outra conta. Ele passa a usar a chave daquela conta. |
| **Folder** (pasta) | Coloca o modelo em uma pasta. |
| **Duplicate** | Faz uma cópia completa, com as mesmas configurações. |
| **Add to Shuffle** / **Remove from Shuffle** (adicionar ao Shuffle / remover do Shuffle) | Veja [Shuffle](#shuffle). |
| **Change picture** (trocar a imagem) | Abre as opções de imagem. |
| **Remove** (remover) | Exclui o modelo depois que você confirma. A confirmação lista o que usa o modelo. |

Quando você move um modelo, o nome, a imagem, as tarefas e os chats dele vão junto, e as opções do serviço voltam ao padrão.

No computador, você pode arrastar a linha de um modelo para cima de um chat para usar aquele modelo no chat.

### A janela de configurações de um modelo (computador)

No computador, as configurações de um modelo abrem em uma janela flutuante, sem escurecer a tela atrás dela. Você pode continuar usando o restante do Marinara enquanto ela está aberta.

- Arraste a janela pelo cabeçalho e mude o tamanho pelas bordas. Solte-a na borda esquerda ou direita da tela para encaixá-la ali, ou na borda superior para preencher a tela. Ela abre onde você a deixou, para qualquer modelo.
- Abra um modelo por uma janela flutuante de **Connections**, e essa janela vai para a barra lateral enquanto as configurações estão abertas. A lista de modelos continua visível na barra lateral, para você trocar de modelo.
- Clique em outro modelo na lista para mostrar as configurações dele. Se houver mudanças não salvas, Marinara pergunta antes: **Keep editing** (continuar editando), **Discard** (descartar) ou **Save & close** (salvar e fechar).
- Quando a janela é larga, as configurações ficam em duas colunas, para você precisar rolar menos.
- **Escape** ou o **×** fecha a janela. Se a janela de **Connections** foi para a barra lateral, ela volta a flutuar na mesma posição, e a barra lateral mostra o que mostrava antes. No celular, as configurações de um modelo continuam abrindo como um painel.

<a id="folders"></a>

## Pastas

As pastas agrupam as suas contas e modelos, por exemplo **RP** e **Work**. Escolha **Group by folder** em **More actions** para mostrá-las.

Para colocar uma conta inteira em uma pasta, arraste o card dela para a pasta, ou clique em **⋯** na conta e escolha **Folder**. Os modelos dela vão junto, e os modelos que você adicionar a ela depois ficam na mesma pasta. Uma conta que ainda não tem modelos também pode ir para uma pasta.

Um modelo também pode ficar em uma pasta própria, separado da conta dele. Essa pasta passa a mostrar um segundo card da conta, só com esse modelo, e o seletor de modelos do chat também o lista ali. Se você mover a conta depois, esse modelo continua na própria pasta. Para devolvê-lo ao card principal, escolha a pasta da conta para ele, ou arraste o card dele para essa pasta.

1. Clique em **⋯** em um modelo e escolha **Folder**.
2. Escolha uma pasta, ou clique em **New folder…** (nova pasta), digite um nome e clique em **Create** (criar).

Uma pasta pode ter um ícone e uma cor. Para renomear ou excluir uma pasta, abra o menu **⋯** dela. O mesmo menu tem **New subfolder** (nova subpasta) e **Move folder** (mover pasta): as pastas podem conter pastas, veja [Pastas dentro de pastas](../characters/library-organization.md#folders-inside-folders). Excluir uma pasta mantém as contas e os modelos dela: eles vão para a pasta onde ela estava, ou para **Not in a folder** (fora de pasta).

## Shuffle

O Shuffle faz o chat escolher um modelo diferente a cada resposta que escreve. Use-o para dividir as requisições entre vários serviços ou modelos.

1. Clique em **⋯** em cada modelo que você quer no conjunto e escolha **Add to Shuffle**.
2. Em um chat, abra **Model for this chat** pela caixa de mensagem, ou **Chat settings → Connection → Model**, e escolha **Shuffle** (sortear).

A partir daí, cada resposta sorteia um modelo do seu conjunto do Shuffle.

<a id="pick-some-models-more-often"></a>

### Como sortear alguns modelos com mais frequência

Todos os modelos do conjunto têm a mesma chance, a menos que você dê pesos a eles. Use pesos quando um modelo deve escrever a maioria das respostas e os outros devem trazer variedade.

1. Abra **Settings → Advanced → Features** (Configurações → Avançado → Recursos) e ligue **Weighted shuffle** (Shuffle com pesos).
2. Em um chat, abra **Model for this chat** e escolha **Shuffle**.
3. Digite um peso na caixa ao lado de cada modelo do conjunto e depois pressione <kbd>Enter</kbd> ou clique fora da caixa.

A chance de um modelo é o peso dele dividido pelo total de todos os pesos. Com pesos 1, 4 e 2, os três modelos escrevem, em média, 1, 4 e 2 de cada 7 respostas. A porcentagem ao lado de cada caixa mostra essa parcela. Um modelo aguardando revisão, ou cuja conta está desligada ou precisa de uma chave, mostra **Skipped** no lugar da porcentagem, porque o Shuffle não o sorteia. Aponte para **Skipped** para ver o motivo.

Um modelo novo começa com 1. Um peso pode ser qualquer número de 0,001 a 1.000. Um número fora dessa faixa muda para o limite mais próximo, então 0 vira 0,001. Uma parcela abaixo de 0,1% aparece como `<0.1%`. Para tirar um modelo do conjunto, desmarque-o. Quando você desliga **Weighted shuffle**, os pesos são mantidos, mas não são usados, e todos os modelos voltam a ter a mesma chance.

Se o modelo sorteado para uma resposta falhar e o **Main** (principal) tiver um modelo em **If it fails** (se falhar), esse modelo escreve a resposta no lugar dele. Um aviso mostra o modelo que falhou e um motivo curto, como "key rejected", "rate limited" ou "not found", com o código de erro quando o serviço envia um. A resposta fica com um pequeno rótulo **Fallback** (reserva). Toque nele, ou aponte para ele, para ver a mesma linha de novo.

Uma escolha em **Model for this chat** muda só aquele chat. Para mudar o modelo dos chats novos, defina o **Main** na aba **Jobs**.

<a id="export-and-import"></a>

## Exportar e importar

Você pode exportar as contas para um arquivo, para fazer backup ou levá-las a outra instalação, e importá-las depois.

> **Aviso:** a exportação nunca inclui as chaves de API. Depois de importar, abra cada conta e digite a chave de novo. Nunca compartilhe uma chave com ninguém.

- **Exportar um modelo:** abra o modelo com **Edit model** e clique em **Export model** (exportar modelo).
- **Exportar alguns ou todos:** clique em **Import / Export** e depois em **Export** (exportar). Marque os modelos que você quer e clique em **Export (N)** (exportar N). Para exportar todas as contas de uma vez, abra **More actions** e escolha **Export all accounts**. Marinara lembra que o arquivo não tem chaves. Clique em **Export**.
- **Exportar os modelos selecionados:** escolha **Select models** em **More actions**, marque os modelos e clique em **Export** na barra na parte inferior.
- **Importar:** clique em **Import / Export** e depois em **Import** (importar). Solte um ou mais arquivos (`.json`, `.jsonl` ou `.zip`) na janela, ou clique para procurar os arquivos. Isso inclui o `marinara-connections.zip` que você exportou. Cada conta importada fica com a chave vazia até você preenchê-la.

Um modelo sozinho é baixado como um arquivo `.connection.json`. Vários vêm juntos como `marinara-connections.zip`. As estrelas são incluídas. O catálogo de modelos do serviço não é incluído, então ele é carregado de novo na primeira vez que você abrir os modelos da conta.

## Guias relacionados

- [Conectando a um provedor de IA](connecting-to-a-provider.md)
- [Visão geral do painel Chat settings](../chats/chat-settings.md)
