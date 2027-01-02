# Importar do SillyTavern

Traga os seus dados do SillyTavern para o Marinara Engine. Importe um arquivo por vez ou escaneie uma pasta inteira do SillyTavern e importe tudo de uma vez.

## O que você pode trazer

| Dados do SillyTavern | No Marinara |
| --- | --- |
| Characters | Personagens |
| Chats e chats em grupo | Chats |
| Presets | Presets (as seções do prompt e as configurações de amostragem do preset) |
| World Info | Lorebooks (notas que a IA lê quando certas palavras aparecem) |
| Backgrounds | Planos de fundo de chat |
| Personas | Personas (o perfil que representa você) |
| Scripts regex | Scripts regex (regras de localizar e substituir texto): os próprios de cada card, os próprios de cada preset e os globais de `settings.json` (importação de pasta) |

## Importações rápidas de um arquivo

1. Abra **Settings → Data** (Configurações → Dados).
2. Em **SillyTavern import**, clique no botão do seu tipo de arquivo.
3. Escolha o arquivo. **Importar personagem**, **Importar preset** e **Importar lorebook** abrem a mesma janela que **Importar / Exportar → Importar** no respectivo painel, com as mesmas opções e o mesmo relatório do que foi trazido e do que ficou de fora.

| Botão | Arquivo |
| --- | --- |
| **Import character (JSON/PNG)** | Um cartão de personagem `.json` ou `.png`. |
| **Import chat (JSONL)** | Um registro de chat `.jsonl` (um registro JSON por linha, o formato em que o SillyTavern salva os chats). |
| **Import preset (JSON)** | Um preset `.json`. |
| **Import lorebook (JSON)** | Um arquivo de World Info `.json`. |

Se um card de personagem contém um lorebook, a janela Importar personagem pergunta o que fazer com ele: **Importar lorebook** o mantém como um lorebook que você pode reutilizar, e **Pular lorebook** importa apenas o personagem.

**Import chat (JSONL)** cria um chat de Roleplay, a menos que o arquivo registre outro modo, e o abre. Uma mensagem curta informa o que foi trazido: a Nota do autor, a persona e as mensagens que ficam ocultas para a IA.

### Importar um chat pela lista de chats

Você também pode importar um arquivo de chat pela lista de chats: em **Chats**, clique em **Import / Export** (importar / exportar) e depois em **Import** (importar). Ele funciona da mesma forma: o chat abre no modo registrado no arquivo ou como um chat de Roleplay quando o arquivo não registra nenhum. Veja [Importar um chat como um novo chat](../chats/export-import.md#import-a-chat-as-a-new-chat).

## Importar uma pasta do SillyTavern

Antes de começar: quando o aplicativo do celular roda Marinara no próprio celular, não há importação de pasta, então importe os arquivos um a um. O assistente lê arquivos no computador do servidor. Se o SillyTavern está em outro computador, copie primeiro a pasta dele (a pasta em que você instalou o SillyTavern) para o computador do Marinara. No computador do Marinara, o assistente funciona sem configuração extra. Em outro dispositivo, defina o segredo de administrador e digite-o em **Settings → Advanced → Server & updates → Admin access**. Veja [Fazer backup e restaurar o Marinara](backup-and-restore.md) e a seção "Privileged APIs (ADMIN_SECRET)" da [Referência de configuração do servidor](../CONFIGURATION.md).

1. Abra **Settings → Data → SillyTavern import**.
2. Clique em **Import from SillyTavern folder**.
3. Escolha a sua pasta do SillyTavern. Escolha a pasta principal, normalmente a que contém uma pasta `data/` ou `public/`. Use uma destas formas:
   - Clique em **Browse** e escolha a pasta.
   - Se não houver um seletor de pastas (um servidor remoto), um navegador de pastas do aplicativo se abre. Ele lista só as pastas dentro da pasta pessoal do usuário que executa o servidor. Clique em **Select this folder**.
   - Digite o caminho em **SillyTavern folder path** (caminho da pasta do SillyTavern), por exemplo `/home/you/SillyTavern`. Um caminho digitado funciona se estiver dentro da pasta pessoal do usuário que executa o servidor. Se a configuração `IMPORT_ALLOWED_ROOTS` do servidor estiver definida, ele precisa estar dentro de uma dessas pastas.
4. Clique em **Scan folder** (analisar a pasta). O Marinara mostra quantos itens encontrou em cada categoria.
5. Em **Choose exactly what to import**, marque os itens que você quer. Cada categoria tem os botões **All** e **None** e um botão **Show** ou **Hide** para os itens individuais.
6. Clique em **Import selected**. Uma barra de progresso mostra o item atual e uma contagem por categoria.
7. Quando tudo foi importado, a janela fecha e uma mensagem **Import complete!** mostra a contagem de cada categoria. Se algo falhou, foi pulado ou precisa ser conferido, a janela continua aberta: leia os resultados e clique em **Done**. Abaixo das contagens, uma lista curta informa quantos chats mantiveram a Nota do autor e a persona, quais nomes de usuário do SillyTavern não tinham persona aqui, como os presets posicionam World Info e quais configurações de preset ficaram de fora.

**Ignorar o que já está aqui** (ativado por padrão) deixa de fora personagens, chats e personas que você já tem, sejam de uma importação de pasta anterior ou de arquivos importados um a um. Uma persona do SillyTavern com o mesmo nome de uma das suas não é copiada: os chats dela são vinculados à sua. Um chat que uma versão antiga importou como arquivo individual não é reconhecido e é importado novamente.

A maioria dos itens começa selecionada. O Marinara deixa desmarcados os presets de fábrica do SillyTavern, como `deterministic`, `neutral` e os presets `universal-*`, e um aviso informa isso. Deixe-os desmarcados, a menos que você queira cópias.

Se o escaneamento encontrar personagens, mais duas opções aparecem:

**Imported character tags** (padrão **All tags**):

- **All tags** mantém as tags de origem.
- **No tags** as ignora.
- **Existing only** mantém só as tags que você já tem.

**Imported regex scripts** (padrão **Character only**):

- **Character only** aplica os scripts a cada personagem.
- **Global** os adiciona a **Presets → Regexes**, onde você pode gerenciar scripts que rodam em diferentes chats. Veja [Scripts de regex](../extending/regex-scripts.md#manage-your-scripts).

Se não funcionou:

- "Could not find SillyTavern data directory." significa que o Marinara não consegue ler essa pasta. Escolha a pasta principal do SillyTavern.
- "Marinara só pode ler pastas dentro da sua pasta pessoal" significa que a pasta está fora da pasta pessoal do usuário que executa o servidor. Mova a pasta do SillyTavern para dentro dela ou peça a quem executa o servidor para permitir esse local com a configuração `IMPORT_ALLOWED_ROOTS`. Se ela estiver definida, até uma pasta escolhida precisa estar dentro de uma dessas pastas. Veja a [Referência de configuração do servidor](../CONFIGURATION.md).
- Se **Browse** receber um caminho digitado fora da pasta pessoal, o navegador de pastas abre na pasta pessoal.
- Se um item falhar, o Marinara o pula, continua e o lista em avisos na última etapa, por exemplo `Character "Foo": error message`.

## O que acontece com os seus dados

- Arquivos de chat que pertencem a um personagem são importados como ramificações de um único chat. Uma ramificação é uma cópia de um chat que você continua separadamente. Cada chat recebe o nome do arquivo do SillyTavern, como na importação de um único arquivo. Um arquivo ainda chamado "New Chat" recebe o nome do personagem.
- Chats em grupo são importados como chats de Roleplay no modo **Individual**, para que cada personagem responda na sua vez, na ordem de fala do SillyTavern.
- Mensagens ocultas para a IA no SillyTavern continuam ocultas.
- Os itens importados mantêm a data da última alteração do arquivo de origem, não a data da importação. Cada mensagem de chat mantém a data com que o SillyTavern a salvou.
- A **Nota do autor** de um chat é importada com sua profundidade. Se o SillyTavern usava outra frequência, posição ou papel para ela, Marinara ainda a acrescenta a cada resposta nessa profundidade, e a importação informa isso. Uma nota que estava desativada no SillyTavern continua desativada.
- Um chat é vinculado à persona que o SillyTavern usava: a persona fixada nele ou, na falta dela, a persona com o mesmo nome do usuário do chat. Importe as personas na mesma execução ou crie uma com esse nome antes. Quando não há correspondência, o chat fica sem persona e a importação informa o nome da persona que falta.
- Um preset mantém as duas posições de World Info do SillyTavern. **World Info (antes)** e **World Info (depois)** viram seções próprias, para que entradas definidas para depois do personagem continuem depois dele. Um preset que desativa uma delas deixa essas entradas de fora, como no SillyTavern. Um preset com apenas uma posição para World Info recebe uma seção **World Info** que envia os dois tipos de entrada. Um preset importado por uma versão antiga pode ter uma seção **World Info**. Para separá-la, importe-o de novo ou, nas seções dele, adicione **Marcador de lorebook (antes)** e **Marcador de lorebook (depois)** onde quiser e remova a seção **World Info** antiga.
- Entradas de World Info posicionadas ao redor da Nota do autor do SillyTavern são inseridas como mensagens de sistema na profundidade 4, onde fica a Nota do autor. As entradas definidas para depois da nota vêm logo depois das entradas definidas para antes dela. Entradas posicionadas ao redor das mensagens de exemplo vão depois das definições dos personagens. A importação informa quantas foram movidas.
- Um preset é importado com as configurações de amostragem: temperatura, Top P, Top K, Min P, penalidade de frequência e de presença e esforço de raciocínio. São os valores iniciais dos chats que usam o preset; os valores próprios de uma conexão ou de um chat ainda prevalecem. O tamanho máximo da resposta e o tamanho do contexto ficam na conexão. Top A e a penalidade de repetição não têm configuração aqui e ficam de fora.
- Os scripts de regex próprios de um preset são importados com ele e só rodam enquanto você usa esse preset. Veja [Scripts de regex](../extending/regex-scripts.md#import-from-sillytavern).

## O que não é transferido

O assistente lê apenas as categorias da primeira tabela. Outros dados do SillyTavern, como configurações globais do aplicativo e perfis de conexão, não são importados. A lista **Não importados** no resultado da importação de pasta conta o que foi encontrado sem um recurso correspondente aqui: conjuntos de Quick Reply, templates de instrução, templates de contexto e prompts de sistema. Se uma versão antiga usou a hora da importação como data das mensagens de um chat, exclua o chat e importe o arquivo de novo. Em uma importação de pasta, desmarque **Ignorar o que já está aqui**.

## Guias relacionados

- [Importando e exportando cartões de personagem](../characters/import-export.md)
- [Importando e exportando lorebooks](../lorebooks/import-export.md)
- [Exportando e importando chats](../chats/export-import.md)
- [Scripts de regex](../extending/regex-scripts.md)
