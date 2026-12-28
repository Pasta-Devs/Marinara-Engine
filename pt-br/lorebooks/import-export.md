# Importar e exportar lorebooks

Importe lorebooks para adicionar fatos do mundo a partir de arquivos, e exporte-os para compartilhar ou fazer backup. Este guia trata de um arquivo, de vários arquivos de uma vez e dos quatro formatos de exportação. Um lorebook é um conjunto de anotações acionadas por palavras-chave, que Marinara acrescenta ao prompt quando uma palavra correspondente aparece. Outras ferramentas chamam esse recurso de World Info.

## O que você pode importar

Marinara reconhece o tipo de arquivo sozinho, e você não precisa de conta nem de chave de API.

| Arquivo | O que é |
| --- | --- |
| `.json` | Um lorebook exportado do Marinara, que mantém todos os campos e pastas, ou um arquivo World Info de outra ferramenta, como o World Info do SillyTavern ou o formato "character-book" do card de personagem V2. Marinara converte os campos para os seus próprios. |
| `.md` ou `.csv` | Um arquivo Markdown ou CSV no formato que Marinara exporta. Cada arquivo vira um novo lorebook com o nome do arquivo. Veja o formato em [Importar entradas de Markdown ou CSV](#import-entries-from-markdown-or-csv). |
| `.zip` | Vários dos arquivos acima em um zip, como uma exportação em lote. Marinara descompacta o zip e importa cada arquivo. |

## Importar um lorebook

1. Abra o painel **Lorebooks**.
2. Clique no ícone de seta para baixo na linha do topo, o do meio entre três ícones. A dica dele é **Import** (importar). O ícone de mais é **New** e o ícone de visto é **Select**.
3. Na janela **Import lorebook**, toque ou clique na caixa com o texto **Drop one or more lorebook files here or click to browse** e escolha os seus arquivos. No computador, também dá para soltar os arquivos sobre a caixa. Você pode escolher vários de uma vez e misturar os tipos de arquivo.
4. Espere a janela fechar sozinha. Uma mensagem traz o nome do lorebook ou diz quantos foram importados. Os novos lorebooks ficam no painel **Lorebooks**.
5. Se a janela continuar aberta, leia a observação ao lado de cada arquivo e clique em **Close** (fechar). Isso acontece quando um arquivo falhou (uma marca vermelha com um erro) ou quando Marinara moveu entradas para outro lugar do prompt, como as que o SillyTavern coloca ao lado da Nota do autor.

Marinara mantém a data do próprio arquivo como data de criação.

Se não funcionou: leia o erro ao lado do arquivo. Um arquivo que não é um lorebook, ou que está danificado, falha sozinho enquanto os outros arquivos são importados.

<a id="download-a-lorebook-from-chub"></a>

## Baixar um lorebook do Chub

Você pode importar lorebooks compartilhados no [Chub](https://chub.ai/lorebooks) sem precisar salvar um arquivo antes. Quando o aplicativo do celular roda Marinara no próprio celular, **Download** fica cinza, e você importa um arquivo de lorebook no lugar.

1. Abra o painel **Lorebooks**.
2. Clique em **Download** (baixar) no topo. O Card Browser abre com o título **Browse lorebooks online** (navegar por lorebooks online).
3. Busque, ordene ou filtre por tags e clique em um lorebook. A página exibe a descrição e as primeiras 30 entradas. Clique em uma entrada para ler.
4. Em **Imported tags** (tags importadas), escolha **All tags** (todas as tags), **No tags** (nenhuma tag) ou **Existing only** (só as tags que seus lorebooks já usam).
5. Clique em **Import**. O lorebook, todas as entradas, a imagem e as tags escolhidas aparecem no painel **Lorebooks**.

O Chub não oferece filtro para lorebooks adultos, então eles continuam visíveis. Um lorebook com NSFW nas tags exibe o selo **NSFW**, e sua imagem fica desfocada enquanto a caixa **NSFW** estiver desmarcada. Marque-a para ver essas imagens. As imagens dos lorebooks sem essa tag aparecem sem desfoque, qualquer que seja o conteúdo.

## Depois da importação

Um lorebook importado funciona com palavras-chave de imediato. Se você usa a busca semântica, gere os vetores dele de novo. Veja [Busca semântica para lorebooks](semantic-search.md).

## Exportar um lorebook

1. No painel **Lorebooks**, clique em um lorebook para abri-lo.
2. Clique em **…** (**More actions**, mais ações) no cabeçalho do editor, depois em **Export lorebook** (exportar lorebook).
3. Na janela **Export Lorebook**, escolha um formato. O navegador baixa o arquivo.

| Formato | O que você recebe | Para que usar |
| --- | --- | --- |
| **Marinara Native** | Todos os campos das entradas e todas as pastas. O arquivo termina em `.marinara.json`. | Levar um lorebook para outra instalação do Marinara. |
| **Compatible JSON** | Um arquivo World Info sem pastas, terminado em `.json`. Alguns detalhes exclusivos do Marinara são descartados. | Outras ferramentas de roleplay. |
| **Markdown** | Um título `## Name` por entrada, com uma linha `Keys:`. | Ler e editar em um editor de texto. |
| **CSV** | Uma planilha com as colunas name, keys, content, folder, enabled, constant e probability. | Editar muitas entradas em uma planilha. |

## Exportar vários lorebooks de uma vez

1. No painel **Lorebooks**, clique no ícone de visto (**Select**).
2. Marque cada lorebook que você quer.
3. Clique em **Export** (exportar) na barra da parte de baixo. A janela **Export Lorebook** abre.
4. Escolha um formato. O navegador baixa um zip com um arquivo por lorebook nesse formato, como `marinara-lorebooks.zip`.

Com um lorebook selecionado, você recebe o arquivo dele sem um zip. Para trazer um zip de volta, importe-o na janela **Import lorebook**. Use **Marinara Native** para que todos os campos e pastas voltem.

<a id="import-entries-from-markdown-or-csv"></a>

## Importar entradas de Markdown ou CSV

Você pode acrescentar entradas a um lorebook a partir de um arquivo de texto Markdown ou CSV, por exemplo um que você editou depois de exportar.

1. Abra o lorebook, clique em **…** (**More actions**) no cabeçalho do editor, depois em **Import entries from Markdown or CSV** (importar entradas de Markdown ou CSV).
2. Na janela **Import entries**, clique em **Choose file** (escolher arquivo) ou cole o texto na caixa.
3. Confira **Format** (formato). Marinara o deduz a partir do texto.
4. Leia a prévia. No Markdown, use um título `## Name` por entrada, uma linha `Keys: a, b` opcional e depois o texto. No CSV, use uma linha de cabeçalho com name, keys e content, e as colunas opcionais folder, enabled, constant e probability. A prévia mostra quantas entradas estão prontas e lista os erros e avisos por linha.
5. Em **Import into** (importar para), escolha **This lorebook** ou **New lorebook**. Para um novo, digite um nome em **New lorebook name**.
6. Em **When an entry name already exists** (quando já existe uma entrada com esse nome), escolha **Skip the imported entry**, **Import as a renamed copy** ou **Overwrite the existing entry**.
7. Clique no botão **Import**, que mostra a quantidade de entradas.

Uma notificação mostra quantas entradas foram acrescentadas, substituídas e puladas.

Se não funcionou: o botão continua desativado quando o arquivo tem um erro que afeta o arquivo inteiro, como colunas obrigatórias ausentes, ou quando nenhuma entrada é válida. Corrija as linhas que a prévia lista.

## Importar uma pasta inteira do SillyTavern

Para importar de uma pasta completa do SillyTavern, com personagens, chats e presets, veja [Importar do SillyTavern](../data/importing-from-sillytavern.md).

## Guias relacionados

- [Visão geral dos lorebooks](overview.md)
- [Vincular lorebooks a personagens e personas](linking-to-characters.md)
- [Busca semântica para lorebooks](semantic-search.md)
- [Importar do SillyTavern](../data/importing-from-sillytavern.md)
