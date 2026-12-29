# Exportar e importar chats

Salve um chat em um arquivo, compartilhe-o como uma história legível ou carregue de volta um arquivo de chat do Marinara ou do SillyTavern (outro aplicativo de chat para roleplay). Você pode exportar um chat, parte de um chat ou vários chats de uma vez.

<a id="file-formats-you-will-see"></a>

## Formatos de arquivo que você vai encontrar

| Formato | O que é | Dá para importar de volta? |
| --- | --- | --- |
| **JSONL** | JSON Lines, um arquivo de texto simples com uma mensagem por linha. O formato padrão. | Sim |
| **Text** | Uma transcrição `.txt` legível. | Não |
| **Markdown** | Um arquivo `.md` legível. Ele começa com o nome do chat e as datas que ele abrange, e depois traz cada mensagem abaixo do nome de quem a enviou. | Não |
| **Story** | Uma página web `.html` estilizada, com o nome e o avatar de quem envia cada mensagem. Abra o arquivo em um navegador para ler, compartilhar ou imprimir. | Não |

Os arquivos **Markdown** e **Story** deixam de fora as mensagens de sistema e as mensagens ocultas para você. A importação de chats aceita arquivos **JSONL**, sozinhos ou reunidos em um `.zip`, então exporte como **JSONL** se quiser importar o chat depois.

Um arquivo **JSONL** deixa de fora alguns endereços salvos com o chat: o webhook do espelho do Discord, o endereço do DeepLX, a chave do DeepL, o endereço do Intiface e a pasta do Music DJ. A importação também ignora esses endereços. Digite-os de novo em **Chat settings** do chat importado se você os usa.

Um arquivo **JSONL** do chat inteiro também mantém a memória do chat: as memórias do Memory recall de qualquer chat e, em um chat de Roleplay, os resumos das cenas, as recordações e as configurações do Advanced memory. O chat importado mantém essa memória, seja nesta instalação ou em outra. Os personagens dele são associados primeiro pelo id e depois pelo nome. O arquivo não traz vetores de busca, então a sua fonte de embeddings os recria em segundo plano depois da importação. O Advanced memory lembra as cenas desde a primeira resposta, e as memórias do Memory recall são recuperadas assim que os vetores delas ficam prontos. Uma exportação de intervalo deixa a memória de fora.

## Exportar um único chat

1. Abra o chat.
2. Abra **Chat settings** e expanda **Chat branches** (ramificações do chat), abaixo de **Chat name** (nome do chat). Os botões de exportação ficam nesta seção mesmo que o chat tenha só uma ramificação.
3. Toque em **JSONL**, **Text**, **Markdown** ou **Story**.

O navegador baixa o arquivo. Ele contém a ramificação que você está vendo, com as mensagens dela.

<a id="export-part-of-a-chat"></a>

## Exportar parte de um chat

Use **Export a range** (exportar um intervalo) para salvar só algumas mensagens. Essa opção não está disponível em chats de Game.

1. Em **Chat branches**, clique em **Export a range**.
2. Clique na primeira mensagem e depois na última. Uma dica diz "Select the first and last message to export."
3. Clique em **Export selected** (exportar selecionadas).
4. Na janela **Export messages** (exportar mensagens), confira a contagem de mensagens e a primeira e a última mensagem, e depois escolha **Text**, **Markdown**, **JSONL** ou **Story**.

Marinara exporta todas as mensagens, da primeira à última que você escolheu. Clique em **Cancel** (cancelar) para parar sem exportar.

<a id="export-several-chats-at-once"></a>

## Exportar vários chats de uma vez

Você pode escolher chats na janela **Import / Export** (importar / exportar) ou selecioná-los na lista.

Pela janela **Import / Export**:

1. Em **Chats**, clique na aba do modo desejado: **CONVO**, **RP** ou **GM**. A janela lista só os chats dessa aba.
2. Clique em **Import / Export** no topo do painel. A janela **Import / Export chats** (importar / exportar chats) abre.
3. Clique em **Export**.
4. Marque os chats desejados. **Select all** (selecionar tudo) marca todos os chats mostrados, e **Add all** (adicionar todos) em uma pasta acrescenta os chats dela e das subpastas. Use a busca para filtrar a lista.
5. Clique em **Export (N)** (exportar (N)).

Pela lista:

1. Clique em **More actions** (mais ações, o botão **⋯** ao lado do menu de ordenação) e depois em **Select chats** (selecionar chats).
2. Clique em cada chat que você quer. Uma barra na parte de baixo mostra a contagem, por exemplo "3 selected".
3. Clique em **Export** (exportar) na barra.

Em ambos os casos, o navegador baixa um arquivo `.zip` com um arquivo **JSONL** por chat. A exportação em lote sempre usa **JSONL**. A barra de seleção também pode excluir, mover e aplicar um perfil aos chats: veja [Selecionar vários chats](managing-chats.md#selecting-multiple-chats).

<a id="import-a-chat-as-a-new-chat"></a>

## Importar um chat como um chat novo

Isso cria novos chats a partir de arquivos `.jsonl` salvos pelo Marinara ou exportados do SillyTavern, ou de um `.zip` deles, como uma exportação em lote.

1. Em **Chats**, clique em **Import / Export** no topo do painel. A janela **Import / Export chats** abre.
2. Clique em **Import**.
3. Solte um ou mais arquivos na janela ou clique nela para procurar. Cada arquivo pode ser um chat `.jsonl` ou um `.zip` de chats `.jsonl`.

A janela fecha sozinha e uma mensagem diz o que foi importado. Marinara então muda para a aba do modo do chat importado e o abre. Com vários arquivos, abre o último. A janela continua aberta com uma lista quando um arquivo falhou ou quando um chat precisa da sua atenção, por exemplo porque a persona dele não está na sua biblioteca.

Uma exportação do Marinara mantém seu modo. Um arquivo do SillyTavern vira um chat de Roleplay. Um chat cujo arquivo nomeia um personagem fica ligado ao personagem com esse nome na biblioteca. Para saber mais sobre arquivos do SillyTavern, veja [Importando do SillyTavern](../data/importing-from-sillytavern.md).

Se não funcionar: a janela mostra o motivo ao lado do arquivo. Um `.zip` sem arquivo `.jsonl` dentro mostra "No importable files were found inside that ZIP archive."

<a id="import-a-chat-as-a-new-branch"></a>

## Importar um chat como uma nova ramificação

Isso carrega um arquivo `.jsonl` em um chat que você já tem, como uma nova ramificação. Veja [Ramificações de chat](branches.md).

1. Abra o chat que vai receber a ramificação.
2. Abra **Chat settings**, expanda **Chat branches** e clique em **Import**.
3. Escolha um arquivo `.jsonl` exportado do SillyTavern ou do Marinara.

Você vê "Imported N messages as a new branch", e Marinara muda para a nova ramificação. Ela entra no grupo de ramificações do chat e reutiliza os personagens, a persona, a conexão e o preset de prompt do chat aberto.

Se não funcionar: uma mensagem mostra **Import failed** (falha na importação) com o motivo.

## Incluir o raciocínio e as notas privadas nas exportações

Duas configurações decidem se o texto oculto vai para os arquivos exportados. As duas são botões liga/desliga em **Settings → Advanced → Message tools** (Configurações → Avançado → Ferramentas de mensagem), e as duas vêm desativadas por padrão. Elas valem para a exportação de um único chat e para a exportação em `.zip`.

| Configuração | Quando está ativada |
| --- | --- |
| **Include reasoning in exports** (incluir o raciocínio nas exportações) | Acrescenta o pensamento salvo do modelo a todos os formatos. Nos arquivos **Markdown** e **Story**, ele fica em uma seção recolhível **Thinking** (pensamento), abaixo da mensagem. |
| **Include private notes in exports** (incluir as notas privadas nas exportações) | Acrescenta as suas notas privadas de mensagem às exportações em **JSONL** e **Text**. |

> **Aviso:** deixe as duas desativadas antes de compartilhar uma transcrição. O raciocínio oculto e as notas privadas podem conter coisas que você não pretendia compartilhar.

## Guias relacionados

- [Ramificações de chat](branches.md): a seção **Chat branches** e seus botões de exportação.
- [Como gerenciar a lista de chats](managing-chats.md): selecionar, mover e excluir muitos chats.
- [Importando do SillyTavern](../data/importing-from-sillytavern.md): transferir chats, personagens e mais do SillyTavern.
- [Fazer backup e restaurar Marinara](../data/backup-and-restore.md): salvar todos os dados de uma vez.
