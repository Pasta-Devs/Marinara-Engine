# Importar e exportar cards de personagem

Um card de personagem é um arquivo que contém um personagem: nome, descrição, personalidade, saudações iniciais e, muitas vezes, uma imagem de avatar. Importe cards para adicionar personagens de outros aplicativos e sites. Exporte os seus próprios personagens para fazer backup deles ou compartilhá-los.

<a id="importing-a-character"></a>

## Como importar um personagem

Antes de começar: tenha um arquivo de card de personagem no seu dispositivo. Se preferir encontrar cards na internet, veja [Card Browser](bot-browser.md).

1. Clique em **Characters** (personagens) na barra de navegação superior. Se não encontrar esse item, abra **More** (mais) primeiro.
2. Clique em **Import / Export** (importar / exportar) na barra de ferramentas e depois em **Import** (importar). A janela **Import character** (importar personagem) abre.
3. Defina as opções de importação abaixo. Elas valem para todos os arquivos deste lote.
4. Solte os arquivos na janela, ou toque ou clique nela para abrir o seletor de arquivos do dispositivo. Você pode escolher vários arquivos, inclusive de tipos diferentes.
5. Espere a janela fechar sozinha. Uma mensagem diz `Imported "Name"` ou quantos personagens foram importados.
6. Encontre o novo personagem em **Characters**.

A janela continua aberta com uma lista de resultados quando algo precisa da sua atenção: um arquivo falhou (uma marca vermelha com um erro), você pulou um card, não foi possível criar um lorebook embutido ou **Split description into fields** moveu texto.

Marinara aceita estes tipos de arquivo:

| Tipo de arquivo | O que é |
| --- | --- |
| **.json** | Um card salvo como texto. As exportações do Marinara (`.marinara.json`) também são arquivos .json. |
| **.png** | Uma imagem de card com os dados do card escondidos dentro da figura. |
| **.charx** | Um pacote de card salvo como arquivo zip. |
| **.marinara** | Um arquivo de exportação do Marinara. |
| **.zip** | Vários arquivos de card em um zip, como uma exportação em lote. Marinara descompacta o arquivo e importa cada card. |

Uma exportação do Marinara preserva o máximo de detalhes. Os outros tipos vêm de SillyTavern, Chub, Risu e ferramentas parecidas.

Se não funcionou: leia a mensagem vermelha ao lado do arquivo. Os outros arquivos do lote são importados mesmo assim.

<a id="import-options"></a>

### Opções de importação

| Opção | Escolhas |
| --- | --- |
| **Imported card tags** (tags do card importado) | **All tags** (padrão): mantém todas as tags. |
| | **No tags**: ignora as tags. |
| | **Existing only**: mantém as tags que já existem na sua biblioteca. |
| **Imported regex scripts** (scripts de regex importados) | **Character only** (padrão): as regras valem para este personagem. |
| | **Global**: as regras vão para **Presets → Regexes** e podem rodar em diferentes chats. |
| **Split description into fields** (dividir a descrição em campos) | Desligada por padrão. Marque a opção para tirar de **Description** (descrição) o texto rotulado de personalidade, aparência e similares e colocá-lo nos campos próprios. |

Os scripts de regex são pequenas regras de substituição de texto. Mantenha **Character only**, a não ser que você queira as regras em todo lugar. A divisão deixa como estão os cards de narrador, de mundo e de vários personagens.

<a id="cards-with-a-built-in-lorebook"></a>

### Cards com lorebook embutido

Um lorebook é um conjunto de fatos de fundo que a IA consulta durante o chat. Se um card traz um lorebook embutido, a importação faz uma pausa e mostra **Embedded lorebook found** (lorebook embutido encontrado). Ali aparecem cada arquivo e quantas entradas ele tem. Escolha uma opção para o lote inteiro:

- **Import lorebook** (importar lorebook) cria também um lorebook independente no Marinara, ligado ao personagem.
- **Skip lorebook** (pular lorebook) mantém o lorebook apenas dentro do card.

### Importar uma pasta inteira do SillyTavern

Para trazer uma instalação inteira do SillyTavern, use o importador em lote em **Settings → Data** (Configurações → Dados). Ele traz personagens, chats, presets e lorebooks juntos. Veja [Importar do SillyTavern](../data/importing-from-sillytavern.md).

<a id="update-a-character-you-already-have"></a>

## Atualizar um personagem que você já tem

Quando o autor de um card lança uma versão mais nova, você pode atualizar a sua cópia no próprio lugar em vez de adicionar outra. O personagem mantém o **Title / comment** (título / comentário), os chats, as memórias, a galeria, os sprites, a pasta, a estrela de favorito, as cores e as suas próprias tags. O card atual é salvo primeiro no **Histórico de versões** (mesmo com o versionamento automático desligado), para você poder voltar atrás.

### Pela janela de importação

1. Importe o arquivo do card mais novo como de costume (passos acima).
2. Se ele parecer um personagem que você já tem, a importação pausa em **Já está na biblioteca**. Marinara identifica um card baixado da mesma página do Card Browser, ou um com o mesmo nome e criador. O motivo aparece abaixo de cada escolha.
3. Para cada card, escolha uma opção:
   - **Atualizar "Nome"**: atualiza esse personagem no próprio lugar (o padrão).
   - **Atualizar outro personagem…**: escolha qualquer personagem em uma lista. Use essa opção para um card que chegou por outro caminho, por exemplo de um site para o SillyTavern e depois para o Marinara, e por isso o nome ou o criador já não corresponde.
   - **Adicionar como novo personagem**: mantém os dois.
   - **Pular este card**: deixa o card de fora.
4. Escolha se quer **Usar a imagem do novo card** e o que acontece com as **Notas do criador** (veja abaixo).
5. Clique em **Continuar**. Se o card tiver um lorebook embutido, a próxima etapa pergunta sobre ele como de costume. O lorebook vinculado a um personagem atualizado recebe as novas entradas, em vez de ser copiado de novo.
6. A janela fecha e uma mensagem diz `Updated "Name". Its old card is in Version history.` Se você pulou um card, a janela continua aberta e mostra os resultados.

### Pelo editor de personagem

1. Abra o personagem e salve antes qualquer mudança.
2. Clique em **…** (**More actions**, mais ações) ao lado de **Salvar** e escolha **Atualizar a partir de arquivo de card…**.
3. Escolha o card mais novo (.png, .json ou .charx), confira as opções e clique em **Atualizar**.

Para um personagem baixado do [Card Browser](bot-browser.md), o mesmo menu tem **Procurar atualização**. A opção abre a página desse card no Card Browser, onde você pode comparar e importar a versão mais nova.

### Notas do criador

As Notas do criador são as notas do autor sobre o card, e algumas pessoas guardam CSS personalizado ali. Escolha uma opção:

| Opção | O que acontece |
| --- | --- |
| **Mesclar: manter as minhas e adicionar as alterações do autor** (padrão) | O seu texto e CSS ficam. As linhas que o autor adicionou entram antes do seu primeiro bloco de estilo, e as linhas que ele removeu são retiradas se você não as tiver alterado. Se você nunca editou as notas, elas simplesmente passam a ser as do card novo. |
| **Usar as notas do card** | As suas notas são substituídas pelas do card. |
| **Manter as minhas** | As suas notas ficam exatamente como estão. |

Quando Marinara não tem uma cópia das notas originais do card, a primeira mesclagem só adiciona linhas que você ainda não tem.

### Desfazer uma atualização

Abra o personagem, encontre **Histórico de versões** na seção **Card details** (detalhes do card) e restaure a versão anterior à atualização. Veja [Histórico de versões](creating-and-editing-characters.md#version-history).

## Exportar um personagem

1. Abra o personagem no editor.
2. Clique em **…** no cabeçalho e depois em **Export character** (exportar personagem). A janela **Export Character** abre.
3. Escolha um formato. Marinara baixa o arquivo.

| Formato | O que você recebe | Melhor para |
| --- | --- | --- |
| **Marinara Native** | Um arquivo `.marinara.json` com os metadados do Marinara, os sprites, as imagens da galeria e os lorebooks anexados. | Levar um personagem de uma instalação do Marinara para outra com todos os detalhes. |
| **Compatible JSON** | Um arquivo de card simples que outros aplicativos conseguem ler. Ele descarta os extras exclusivos do Marinara, como sprites e imagens da galeria. | Outros aplicativos que leem cards em JSON. |
| **Compatible PNG Card** | Uma imagem de card com os dados dentro da figura. Ela inclui os seus sprites, mas não as imagens da galeria. | Aplicativos e sites que esperam um card em PNG, como SillyTavern, Chub e Risu. |

Os dois formatos **Compatible** acrescentam os campos **Backstory** (história do personagem) e **Appearance** (aparência) que não estejam vazios à **Description** padrão, para que outros aplicativos mantenham essas informações. O card salvo não muda.

Os três formatos mantêm o **Title / comment** do personagem, a nota curta abaixo do nome dele. Quando você ou alguém com quem você compartilhar o card importa o arquivo no Marinara como um personagem novo, esse personagem fica com a mesma nota. Outros aplicativos a ignoram.

O [Player Setup](interactive-onboarding.md) de um card é mantido por **Marinara Native** e **Compatible PNG Card**, então o card continua fazendo as perguntas quando alguém o importa no Marinara. **Compatible JSON** deixa o Player Setup de fora.

<a id="export-many-characters-at-once"></a>

## Exportar vários personagens de uma vez

1. Clique em **Characters** na barra de navegação superior (ou em **More** primeiro, se esse item não aparecer).
2. Clique em **Import / Export** na barra de ferramentas, depois em **Export** (exportar), e marque os personagens que você quer.
3. Clique em **Export (N)**. A janela **Export Character** abre.
4. Escolha um formato. Marinara baixa um zip com um arquivo por personagem nesse formato: `marinara-characters.zip`, `compatible-characters.zip` ou `compatible-png-characters.zip`.

Com um personagem selecionado, você recebe o arquivo dele sem um zip. Para conhecer outras formas de selecionar personagens, veja [Organizando a biblioteca de personagens](library-organization.md#export-or-delete-many-characters).

<a id="import-and-export-personas"></a>

## Importar e exportar personas

As personas usam o mesmo importador e os mesmos formatos de exportação dos personagens.

- **Importar**: clique em **Import / Export** no painel **Personas** e depois em **Import**. A janela **Import Persona** (importar persona) aceita os mesmos tipos de arquivo e opções de **Import character** e adiciona cada card às suas personas.
- **Exportar uma persona**: abra a persona, clique em **…** (**More actions**), depois em **Export persona** (exportar persona). A janela **Export Persona** oferece **Marinara Native**, **Compatible JSON** e **Compatible PNG Card**. **Marinara Native** mantém todos os detalhes de persona do Marinara, sprites, imagens da galeria e lorebooks anexados.
- **Exportar várias**: no painel **Personas**, clique em **Import / Export** e depois em **Export**. Marque as personas e clique em **Export (N)**. Você recebe um zip com um arquivo por persona no formato escolhido.

Para usar um card de personagem como persona, ou o contrário, veja [Mover um card entre Characters e Personas](personas.md#move-a-card-between-characters-and-personas).

## Guias relacionados

- [Criando e editando personagens](creating-and-editing-characters.md)
- [Card Browser: encontrar e importar personagens](bot-browser.md)
- [Personas](personas.md)
- [Importar do SillyTavern](../data/importing-from-sillytavern.md)
