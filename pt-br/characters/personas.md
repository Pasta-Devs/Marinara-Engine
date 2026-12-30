# Personas

A persona é o card de personagem que representa você em um chat: o seu nome, a sua descrição e outros detalhes opcionais. Marinara envia esses dados em todo prompt para que a IA saiba com quem está falando. Você pode manter muitas personas e escolher uma por chat. Para usar uma, veja [Escolhendo a persona de um chat](choosing-your-persona.md).

## Criar uma persona

1. Clique em **Personas** na barra de navegação superior. Se não aparecer, abra **More** (mais) primeiro.
2. Clique em **Add** (adicionar). A janela **Create persona** (criar persona) abre.
3. Digite um nome em **Name**. Esse é o único campo obrigatório.
4. Clique em **Create**.

A persona é criada com a descrição vazia e abre no Persona editor (editor de persona).

5. Abra a seção **Personality & story** (personalidade e história) e escreva a sua **Description**: o seu nome, a sua aparência e o seu jeito de agir.
6. Clique em **Save** (salvar) no cabeçalho.

Depois, escolha a persona no chat em que quiser usá-la. Veja [Escolhendo a persona de um chat](choosing-your-persona.md).

## O que uma persona faz

Marinara envia a sua persona para a IA em todo prompt. Escolha **None** (nenhuma) em um chat para não enviar nenhuma persona. Sem persona, a IA chama você de "User".

A macro `{{user}}` é um marcador. Marinara troca esse marcador pelo nome da persona antes de enviar o prompt. Se a sua persona se chama Alex, `{{user}}` vira Alex. Veja [Macros](../prompts/macros.md).

## O painel Personas

O painel **Personas** é a sua biblioteca de personas. Em **List view**, clique em uma linha para abrir essa persona no Persona editor. Em **Grid view**, clique em uma imagem para ver a persona maior e depois em **Edit persona** (editar persona) para abrir o editor.

| Controle | O que faz |
| --- | --- |
| **Download** (baixar) | Abre o [Card browser](bot-browser.md), onde você também encontra personas no PlotLight. |
| **List view** (visualização em lista) / **Grid view** (visualização em grade) | No fim do título **Personas**. **Grid view** mostra imagens. Clique em uma para ver a persona maior. O controle deslizante **Picture size** (tamanho das imagens), ao lado desses botões, deixa as imagens menores ou maiores. O botão **Full screen** (tela cheia) no cabeçalho do painel abre a grade na janela inteira. No celular esse botão não aparece. |
| **Add** | Cria uma persona. |
| **Import / Export** (importar / exportar) | Abre a janela **Import / Export personas**. |
| **More actions** (mais ações, **⋯**) | **Select personas** (selecionar personas) liga o modo de seleção para mover, exportar ou excluir várias de uma vez. |
| Caixa de busca | Texto de exemplo **Search personas/tags** (buscar personas/tags). Procura no nome, na descrição, no comentário e nas tags. Para buscas por tag, veja [Busca](library-organization.md#search). |
| Menu suspenso de ordenação | **Manual order** (ordem manual), **A-Z**, **Z-A**, **Newest**, **Oldest**, **Most tokens** (mais tokens) ou **Fewest tokens** (menos tokens) (tamanho estimado, também exibido em cada linha). |
| **New folder** (nova pasta) | Cria uma pasta. As pastas podem conter pastas: veja [Pastas dentro de pastas](library-organization.md#folders-inside-folders). |
| **Tags** | Abre a lista de tags para filtrar. Veja [Tags](library-organization.md#tags). |

Em **Manual order**, arraste uma linha ou pressione <kbd>Alt</kbd>+<kbd>Up</kbd> ou <kbd>Alt</kbd>+<kbd>Down</kbd> em uma linha com foco. Em uma tela sensível ao toque, mantenha uma linha pressionada para pegá-la. Passe o mouse sobre uma linha para ver **Duplicate** (duplicar) e **Delete** (excluir). Um botão **Load more** (carregar mais) aparece quando há mais personas do que cabe em uma página. Sem nenhuma persona, o painel mostra **No personas yet**.

### Deixar o painel Personas flutuando (computador)

Clique em **Float Personas** (deixar Personas flutuando) no cabeçalho do painel, o botão de picture-in-picture, ou arraste o cabeçalho com firmeza, para abrir o painel em uma janela própria ao lado do seu trabalho. Com o painel esticado na largura, a lista mostra as linhas em duas colunas, e em três numa janela muito larga. Mover, encaixar e fechar funcionam como em Settings: veja [Deixar um painel flutuando ao lado do seu trabalho](../chats/windows-and-layouts.md#float-a-panel-beside-your-work-computer).

## O Persona editor

Abrir uma persona troca a área do chat pelo Persona editor em página inteira. O cabeçalho tem:

- Uma seta **Back** (voltar).
- O quadro do avatar. Clique nele para fazer upload de uma imagem. Com uma conexão de geração de imagens configurada, um botão de varinha também gera uma.
- O campo de nome e um campo de comentário, para um rótulo curto como `Modern AU version`.
- **Save**, que fica desativado até você mudar alguma coisa.
- O menu **…** (**More actions**, mais ações) reúne **Ask Professor Mari** (falar com a Professor Mari), **Export persona** (exportar a persona), **Move to Characters** (mover para Personagens), **Add persona as character** (adicionar a persona como personagem), **Duplicate persona** (duplicar a persona) e **Delete persona** (excluir a persona).

Sair do editor salva as suas mudanças antes. Se o salvamento falhar, o editor continua aberto com o seu rascunho.

O editor de persona funciona como o [Character editor](creating-and-editing-characters.md#the-character-editor-at-a-glance): um painel lateral lista as seções em grupos, e todas as seções ficam em uma única página que você rola. As observações abaixo tratam do que é diferente.

| Seção | Observações específicas da persona |
| --- | --- |
| **Basics** (informações básicas) | O avatar, **Name**, **Creator**, **Title / comment**, **Phonetic name** (usado só quando o Text to speech lê o seu nome), **Other names** e **Tags**. Nos chats de Roleplay, os outros nomes podem aparecer na cor do nome. Veja [Dê cor ao nome nas mensagens](choosing-your-persona.md#color-your-name-in-messages). |
| **Personality & story** | Veja [Personalidade e história](#personality--story) abaixo. |
| **Appearance** (aparência) | A sua aparência, com **Image tags** (tags de imagem) e o **Wardrobe**, como nos personagens. |
| **Colors** | Cores do nome, do diálogo e da caixa de mensagem. Veja [Cores do personagem e Status de Roleplay](colors-and-stats.md). |
| **Images** (imagens) | **Character sheet** (ficha do personagem), **Sprites** e **Gallery**, como nos personagens. Veja [Sprites de personagem](sprites.md) e [Galerias de personagem e de persona](galleries.md). |
| **Dialogue** (diálogo) | **Example dialogue** (diálogo de exemplo): trocas de mensagens de exemplo. Separe-as com `<START>`. Use `{{user}}` para a sua persona e `{{char}}` para o outro personagem. Uma persona não tem saudações. |
| **Conversation** | Campos usados só no modo Conversation. Veja [Perfis do Conversation mode](../conversation/profiles.md). |
| **Lorebook** | Anexe lorebooks que são ativados quando esta persona está no chat. Veja [Vincular lorebooks a personagens e personas](../lorebooks/linking-to-characters.md). |
| **Game stats** (status de jogo) | Barras de status e atributos de RPG. Veja [Status da persona](colors-and-stats.md#persona-stats). |
| **Card details** (detalhes do card) | **Persona ID** com **Copy**, **Version** (padrão `1.0`) com um botão liga/desliga **Automatic versioning**, **Summary** (resumo: uma ou duas frases para a prévia do card e a busca em **Personas**, não enviadas à IA nos chats), **Creator notes** (nunca enviadas à IA) e **Version history**. |

Uma persona não tem as seções **Greetings & dialogue** (saudações e diálogo), **Player setup** (configuração do jogador), **Voice** ou **Prompts & scripts**.

<a id="card-tab"></a>

<a id="personality--story"></a>

### Personalidade e história

A seção **Personality & story** guarda os campos que descrevem você para a IA.

| Campo | O que escrever | Enviado à IA |
| --- | --- | --- |
| **Description** | A sua identidade e o seu papel em termos gerais. | Em todo prompt |
| **Personality** | Temperamento, comportamento, jeitos de falar. | Sim |
| **Backstory** | História, origem, relações. | Sim |
| **Scenario** | A sua situação padrão nos roleplays. | Sim |
| **Public face** (face pública) | O card sem as partes privadas. | Só por `{{personaPublicFace}}`, se a fonte **Persona** de um agente estiver definida como **Public face** ou pela opção **Send public face** de um chat de Roleplay |

**Public face** e a aba **Image tags** de **Appearance**, com as **Negative tags** (tags negativas), funcionam como nos personagens. Veja [Personalidade e história](creating-and-editing-characters.md#personality--story) e [Aparência](creating-and-editing-characters.md#appearance). Um chat de Roleplay também pode enviar o seu **Public face** no lugar do resto do seu card. Veja [Envie só a sua face pública](choosing-your-persona.md#send-only-your-public-face). As caixas de texto aceitam macros.

Estes recursos funcionam como nos personagens, com a persona como assunto:

- O botão de varinha acima de cada campo escreve o campo para você. Veja [Escreva um campo do card com a varinha](creating-and-editing-characters.md#write-a-card-field-with-the-wand).
- O **Wardrobe** (guarda-roupa) em **Appearance** guarda roupas e transformações que um chat pode escolher em **Chat settings → Wardrobe** (configurações do chat → guarda-roupa). Veja [Guarda-roupa: roupas e transformações](wardrobe.md).
- **Add alternative field** (adicionar campo alternativo), abaixo de cada campo, dá a chats selecionados uma versão diferente. A lista **Active in** (ativo em) mostra só os chats que usam esta persona, e as atribuições ficam suspensas quando um chat escolhe outra persona. Você pode dar um nome a cada alternativa e trocar entre elas em **Chat settings → Card field alternatives** (configurações do chat → alternativas dos campos do card). Veja [Use um campo alternativo em chats selecionados](creating-and-editing-characters.md#use-an-alternative-field-in-selected-chats).
- **Version history** (histórico de versões) fica na seção **Card details**. Antes da sua primeira edição, ele mostra `Previous persona states will appear here after the next edit.` **Reset** exclui todos os instantâneos e define a versão como 1.0. Veja [Histórico de versões](creating-and-editing-characters.md#version-history).

<a id="stats-tab"></a>

### Status de jogo

A seção **Game stats** tem dois blocos separados: **Enable Persona Stats** (barras de status para necessidades como fome e humor, que o agente **Persona Stats** ajusta conforme a história avança) e **Enable Roleplay stats** (reservas como HP e atributos como força). Ela também tem **Tracker custom fields** (veja [Campos personalizados do tracker](colors-and-stats.md#tracker-custom-fields)), **Game mode icon** (ícone de Game mode) e, quando há um conjunto de regras de Game mode instalado, **Ruleset sheets** (fichas de conjuntos de regras). Os valores que você define são o ponto de partida padrão dos chats novos. Veja [Status da persona](colors-and-stats.md#persona-stats) e [Como os agentes atualizam os seus status](colors-and-stats.md#how-agents-update-your-stats).

## Importar e exportar personas

As personas usam a mesma janela de importação e os mesmos formatos de exportação dos personagens. Para importar, clique em **Import / Export** no painel **Personas** e depois em **Import** (importar). A janela **Import persona** (importar persona) aceita os mesmos arquivos de **Import character**, vários de uma vez. Para exportar, clique em **…** e depois em **Export persona** no editor. Para exportar várias, clique em **Import / Export** e depois em **Export** (exportar), marque as personas e clique em **Export (N)**. A janela **Export persona** oferece **Marinara native**, **Compatible JSON** e **Compatible PNG card**. Veja [Importar e exportar personas](import-export.md#import-and-export-personas).

## Duplicar ou excluir uma persona

Para duplicar, clique em **Duplicate** em uma linha ou em **Duplicate persona** no menu **…** do editor. A cópia recebe o nome "{original name} (copy)" e mantém todos os campos do card, as cores, os stats e os campos de Convo. Nenhum chat muda de persona.

Para excluir, clique em **Delete** em uma linha ou em **Delete persona** no menu **…** do editor e confirme. Não é possível desfazer. Para excluir várias, clique em **More actions** (**⋯**) e depois em **Select personas**, marque as personas e use **Delete** na barra de seleção. Se uma exclusão falhar, essas personas continuam selecionadas para você tentar de novo.

<a id="move-a-card-between-characters-and-personas"></a>

## Mover um card entre Characters e Personas

**Move to Characters** no menu **…** do Persona editor, e **Move to Personas** (mover para Personas) no do Character editor, movem o mesmo card para a outra biblioteca. Nada é copiado. O card mantém os chats, a galeria, as versões, os lorebooks e a voz, e o editor continua aberto nele.

- As mudanças não salvas são salvas primeiro. Se o salvamento falhar, o card fica onde está.
- Cada biblioteca tem as próprias pastas, então o card é removido das pastas dele.
- Uma mensagem oferece **Undo** (desfazer) por alguns segundos. Ele move o card de volta para as pastas de onde saiu.
- Professor Mari continua como personagem.
- Se você interpreta o card em um chat, continua interpretando-o depois da movimentação. Os lorebooks, a roupa e o histórico de mensagens dele nesse chat são mantidos.
- Uma partida existente mantém o jogador depois de uma movimentação. Para uma nova partida, você só pode escolher um jogador entre as suas personas.

Para manter o card e fazer uma cópia independente na outra biblioteca, use **Add persona as character** ou **Import character as persona**.

## Adicionar a persona como personagem

**Add persona as character**, no menu **…** do cabeçalho do editor, cria um card novo entre os seus personagens. Ele copia os campos do card e o avatar, mas não a galeria nem a ficha do personagem. Ajuste de novo três coisas no card novo: o recorte do avatar, um **Game mode icon** tirado da galeria e os chats que usam um campo alternativo. A persona continua como estava. Para editar o card novo, veja [Criando e editando personagens](creating-and-editing-characters.md).

## Guias relacionados

- [Escolhendo a persona de um chat](choosing-your-persona.md)
- [Cores do personagem e Status de Roleplay](colors-and-stats.md)
- [Guarda-roupa: roupas e transformações](wardrobe.md)
- [Criando e editando personagens](creating-and-editing-characters.md)
- [Perfis do Conversation mode](../conversation/profiles.md)
- [Macros](../prompts/macros.md)
