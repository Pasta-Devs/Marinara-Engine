# Scripts de regex

Um script de regex é uma regra de localizar e substituir que reescreve o texto do chat automaticamente. Use um para limpar uma resposta da IA, reformular a sua própria mensagem ou mudar o texto que o modelo recebe. Você não precisa saber programar para usar um.

Regex é a abreviação de "regular expression" (expressão regular), um padrão de busca que encontra o texto que corresponde a uma regra. Você define o padrão uma vez, e ele roda em toda mensagem que corresponder.

Exemplo: alguns modelos colocam as ações entre asteriscos.

```text
*She smiles* Hello there.
```

Copie este padrão exatamente: `\*([^*]+)\*`. Use `$1` como substituição para remover os asteriscos e manter o texto de dentro:

```text
She smiles Hello there.
```

`$1` significa "o texto capturado pelo primeiro par de parênteses". Outros usos comuns são excluir observações fora do personagem entre parênteses, censurar uma palavra e corrigir as manias de formatação de um personagem.

## Criar um script de regex

Os seus scripts globais ficam no painel **Presets**, na seção **Regexes**. Abra-o com o botão **Presets** na barra superior.

<a id="creating-a-regex-script"></a>

1. Abra **Presets** e encontre **Regexes**.
2. Clique em **Add** (adicionar). O editor completo se abre.
3. Digite um nome no topo. Um script novo se chama "New regex script".
4. Em **Find pattern (regex)** (padrão de busca), digite `\*([^*]+)\*` (veja [Campos do editor](#editor-fields)).
5. Em **Replace with** (substituir por), digite `$1`.
6. Em **Apply to** (aplicar a), deixe **AI output** selecionado. O modo de aplicação padrão, **Only display**, é a escolha segura (veja [Escolher onde um script roda](#choose-where-a-script-runs)).
7. Cole `*She smiles* Hello there.` em **Live test** (teste ao vivo). **Result:** deve mostrar `She smiles Hello there.`
8. Clique em **Save** (salvar). Um aviso verde **Saved** aparece por um instante.
9. Confira em um chat: quando uma resposta da IA tiver texto entre asteriscos, os asteriscos não aparecem mais.

Se não funcionou:

- Um erro em vermelho abaixo de **Find pattern (regex)** bloqueia o salvamento. Ele diz o que há de errado no padrão, como a falta de um colchete de fechamento.
- Um script com a etiqueta **Took too long** (demorou demais) foi interrompido. Veja [Segurança e desempenho](#safety-and-performance).

<a id="manage-your-scripts"></a>

### Gerenciar os seus scripts

Cada linha mostra o nome do script, uma etiqueta **IA** ou **Usuário** e o padrão como `/pattern/flags`. Clique no nome ou em **Editar regex** para abrir o editor. Use o botão liga/desliga ao lado do script para mudar se ele roda, ou **Excluir regex** para removê-lo. Sem scripts ou pastas, a aba mostra "Ainda não há regexes". Os scripts específicos de um personagem ficam com ele. Veja [Limitar um script a um personagem](#limit-a-script-to-one-character).

Para encontrar um script, digite em **Search regexes** (buscar regexes). A busca procura nos nomes e padrões dos scripts e abre as pastas com resultados. Durante a busca, você não pode arrastar os scripts para mudar a ordem.

<a id="organize-scripts-in-folders"></a>

### Organizar scripts em pastas

1. Clique em **New folder** (nova pasta) e dê um nome à pasta.
2. Clique no ícone de pasta na linha de um script para abrir **Move to folder** (mover para a pasta).
3. Escolha a pasta. Para tirar um script de uma pasta, escolha **No folder (top level)** (sem pasta, nível superior).

Clique no nome de uma pasta para expandi-la ou recolhê-la. Desligue a pasta para pausar seus scripts em todos os chats. O cabeçalho mostra **Paused** (pausada). Cada script mantém a posição salva do próprio botão liga/desliga. Um script ativado em uma pasta pausada aparece com o botão cinza e a etiqueta **Paused by folder** (pausado pela pasta). Uma pasta dentro de uma pasta pausada também fica pausada. Excluir a pasta move seus scripts para a pasta onde ela estava, ou para o nível superior, onde cada um segue o próprio botão liga/desliga. Você pode colocar pastas dentro de outras pastas: veja [Pastas dentro de pastas](../characters/library-organization.md#folders-inside-folders).

As pastas agrupam scripts sem mudar a ordem de execução. Clique em **Execution order** (ordem de execução) para ver a lista completa na ordem em que os scripts rodam. Arraste um script pela alça para mudar a ordem. Quando não há pastas, a lista já aparece nessa ordem. Nessa visualização, um ícone de pausa indica que um script está ligado, mas a pasta está pausada.

### Alterar vários scripts de uma vez

1. Abra **More actions** (mais ações, **…**) ao lado da caixa de busca e escolha **Select regex scripts**.
2. Marque os scripts que você quer alterar.
3. Clique em **Enable** (ativar), **Disable** (desativar) ou **Move** (mover). Você também pode exportar ou excluir a seleção.

**Enable** muda os botões de cada script. Retome uma pasta pausada para os scripts ativados voltarem a rodar.

<a id="editor-fields"></a>

## Campos do editor

### Find pattern (regex)

O padrão de busca. Escreva só o padrão, sem barra no começo nem no fim. O texto provisório do campo traz um exemplo: `\*([^*]+)\*`.

### Replace with

O texto que substitui cada correspondência. Deixe vazio para excluir a correspondência. Reaproveite o texto capturado com `$1`, `$2` e assim por diante. `$0`, `$&` e `{{match}}` recolocam a correspondência inteira, como no SillyTavern. Estas mudanças de caixa funcionam antes de uma captura:

| Escreva | Resultado |
| --- | --- |
| `\u$1` | Deixa a primeira letra da captura em maiúscula |
| `\U$1\E` | Deixa a captura inteira em maiúsculas |
| `\l$1` | Deixa a primeira letra da captura em minúscula |
| `\L$1\E` | Deixa a captura inteira em minúsculas |

Texto com barra invertida literal, como um caminho do Windows do tipo `C:\Users`, fica como foi escrito.

### Regex flags

Botões liga/desliga que mudam a forma como o padrão encontra o texto. Um script novo começa com `g` e `i` ativados.

| Sinalizador | Significado |
| --- | --- |
| `g` | Global: substitui todas as correspondências, não só a primeira |
| `i` | Case-insensitive: não diferencia maiúsculas de minúsculas |
| `m` | Multiline: `^` e `$` valem nas quebras de linha |
| `s` | dotAll: `.` também corresponde aos caracteres de quebra de linha |
| `u`, `y`, `d` | Unicode, sticky e match indices, para casos especiais |

### Trim strings

Uma lista opcional de textos simples a remover. Clique em **Adicionar um texto a remover** para adicionar uma linha e no botão **X** para remover uma. Use para um trecho fixo de texto que é mais fácil digitar do que encontrar com um padrão.

Quando um script tem um texto a remover, **Remover de** decide de onde ele é removido:

- **Resultado inteiro**: da mensagem inteira depois da substituição, mesmo onde o padrão não encontra correspondência. Scripts novos começam aqui.
- **Texto encontrado (como no SillyTavern)**: só do texto encontrado que `$0`, `{{match}}` ou `$1` recolocam. O texto que você digitou em **Substituir por** e o restante da mensagem ficam como estão, e nada muda onde o padrão não encontra correspondência.

Scripts importados do SillyTavern usam **Texto encontrado**. Se um script importado mais antigo remove texto demais, veja [Scripts e mensagens antigos](#older-scripts-and-messages).

### Live test

Cole um texto de exemplo, e o resultado aparece em **Result:**. O **Live test** confere só a lógica de localizar, substituir e remover. Teste o script em um chat para conferir o local de aplicação, a pausa da pasta, os botões dos scripts, o escopo de personagem ou a profundidade. Você pode usar macros como `{{user}}` e `{{char}}` no padrão, na substituição e nos textos a remover. No **Live test**, elas usam valores de exemplo. Veja [Macros](../prompts/macros.md).

<a id="choose-where-a-script-runs"></a>

## Escolher onde um script roda

### Apply to

**Apply to** define em qual lado do chat um script roda. Mantenha pelo menos uma opção marcada. Você pode escolher as duas.

- **AI output**: roda nas respostas da IA.
- **User input**: roda nas suas próprias mensagens.

### Apply mode

**Apply mode** (modo de aplicação) fica dentro de **Advanced options** (opções avançadas). Ele define o que a reescrita muda. Um script novo começa em **Only display**.

- **Only display**: muda o que você vê no chat. A mensagem salva e o contexto que o modelo recebe depois continuam iguais. É a opção mais segura para arrumar a aparência de uma resposta.
- **Only prompt**: muda o que o modelo recebe, o que também aparece na prévia do prompt. A exibição e a mensagem salva continuam iguais. Use para tirar algo que o modelo fica copiando.
- **Both**: muda a exibição e o texto do prompt.

Os scripts de **User input** funcionam do mesmo jeito que nas respostas da IA, como no SillyTavern. Um script em **Only display** muda a aparência da sua mensagem no chat, e a mensagem é salva como você a digitou. **Both** também muda o que o modelo recebe, e **Only prompt** muda só isso. As mensagens importadas do SillyTavern são salvas como foram digitadas, então os scripts se aplicam a elas.

### Execution order e Depth range

As duas configurações ficam em **Advanced options**.

- **Execution order** (ordem de execução) é um número. Números menores rodam primeiro, o que importa quando vários scripts podem corresponder ao mesmo texto. Um script novo começa em 0, e o aplicativo atribui o próximo número livre quando você salva. Para mudar a ordem pelo painel, veja [Organizar scripts em pastas](#organize-scripts-in-folders).
- **Depth range** (faixa de profundidade) limita até onde no passado um script roda, com **Min** e **Max**. A mensagem mais nova é a profundidade 0, a anterior é a profundidade 1, e assim por diante. Deixe os dois vazios para rodar em qualquer profundidade. O salvamento é bloqueado se **Min** for maior que **Max**.

### Chats em grupo

Isto vale para **Only prompt** e **Both** em um chat **Roleplay** com o modo de grupo **Individual**.

- O local de aplicação segue o personagem que recebe o prompt.
- As suas mensagens e as dos outros personagens contam como **User input**.
- As respostas do próprio personagem que vai responder contam como **AI output**, incluindo as respostas anteriores do mesmo turno do grupo.
- As restrições por personagem continuam definindo quem recebe o prompt reescrito. Um narrador deixado de fora de um script que oculta pensamentos mantém os pensamentos originais.

## Mostrar HTML em uma mensagem

Um script pode transformar parte de uma mensagem em HTML, como um painel de status com abas. As mensagens de Roleplay mostram esse HTML. Um script novo muda só as respostas, então selecione também **User input** em **Apply to** (aplicar a) para as suas próprias mensagens. Mantenha **Apply mode** (modo de aplicação) em **Only display**, para que o modelo não leia o HTML.

Este texto de **Replace with** (substituir por) coloca o texto capturado em uma caixa com um menu suspenso que muda as cores:

```html
<style>
.scene:has(option[value="night"]:checked) { background: #1b2340; color: #dfe6ff; }
</style>
<div class="scene"><select><option value="day">Dia</option><option value="night">Noite</option></select> $1</div>
```

| Parte da mensagem | HTML a escrever |
| --- | --- |
| Texto, listas, tabelas, imagens | As tags habituais, como `<div>`, `<ul>`, `<table>` e `<img>` |
| Texto expansível | `<details>` com um `<summary>` |
| Caixas de seleção e abas | `<input type="checkbox">` ou `<input type="radio">`, cada um com um `<label>` |
| Menus suspensos | `<select>` com linhas `<option>` |
| Pop-ups e os botões que os abrem | Um elemento com `popover` e um `id`, e `<button popovertarget="the-id">` |
| Cores e layout | Um bloco `<style>` ou um atributo `style` |

O CSS define o que muda com cada caixa de seleção, aba ou menu suspenso, usando `:checked` e `:has()`, como no exemplo. O Card CSS não pode usar `:has()`, mas uma mensagem pode.

Estas partes são removidas das mensagens:

- JavaScript e qualquer outra coisa que execute código, como `onclick`.
- Formulários, campos de texto, controles deslizantes e todos os outros tipos de `<input>`.
- `!important`, `position: fixed` e qualquer outro CSS que possa cobrir o aplicativo.

Cada mensagem funciona de forma independente. Um rótulo ou botão só funciona na mensagem em que está, mesmo quando várias mensagens usam os mesmos nomes. Um pop-up só abre quando você clica no botão dele. Para fechá-lo, clique fora dele ou pressione <kbd>Esc</kbd>.

O que você marca ou escolhe não é salvo. Se você recarregar a página ou passar para outro swipe, a mensagem volta a aparecer como foi escrita.

<a id="limit-a-script-to-one-character"></a>

## Limitar um script a um personagem

Um script pode pertencer a personagens específicos em vez de rodar em todo lugar. Há duas maneiras.

- No editor, ative **Specific characters** (personagens específicos) no cartão **Apply to** e escolha um ou mais personagens. Com o botão liga/desliga desativado, o script "Applies to all characters". Quando ele estiver ativado, escolha pelo menos um personagem.
- No personagem: abra o personagem, vá até a seção **Prompts & scripts** (prompts e scripts) e procure **Regex scripts**. Ela lista só os scripts daquele personagem e tem os seus próprios botões **Create regex**, de importação e de exportação. Salve o personagem antes, ou ela avisa que ainda não pode adicionar scripts.

Abrir o editor completo a partir desse cartão faz você sair do Character editor. Se o personagem tiver alterações não salvas, o aplicativo avisa antes.

<a id="the-per-chat-scoped-regex-scripts-setting"></a>

### A configuração Scoped regex scripts, por chat

Os scripts limitados a personagens não rodam sozinhos em todo chat. Uma configuração de cada chat os controla. Abra **Chat settings** (configurações do chat). A seção **Scoped regex scripts** só aparece quando pelo menos um personagem daquele chat tem scripts limitados.

| Modo | O que acontece |
| --- | --- |
| **Disabled** (padrão) | Os scripts limitados ficam desativados. Só os scripts globais rodam. |
| **Exclusive** | Cada script limitado muda só as mensagens do próprio personagem. |
| **Chat** | Todo script limitado muda todas as mensagens do chat. |

A opção **Use preset default** (usar o padrão do preset) segue o **Scoped regex default** (padrão de regex com escopo) do preset de prompt. Escolher um modo substitui esse padrão neste chat. Para começar os novos chats com um modo, use uma destas formas:

- Defina-o como o padrão do preset.
- Salve-o no seu [perfil de configurações padrão](../chats/settings-profiles.md#choosing-the-default-profile).
- Escolha-o e depois clique na estrela do layout favorito ao lado de **Reset view** (veja [Escolher um layout para novos chats](../chats/windows-and-layouts.md#choose-a-layout-for-new-chats)).

Abaixo dos modos, o painel lista os scripts limitados de cada personagem, com um botão liga/desliga para cada um. Esse botão é do próprio script, então ele muda o script em todos os chats. O modo controla os scripts do lado da exibição. Os scripts de prompt sempre acompanham o personagem que está gerando a resposta.

<a id="limit-a-script-to-prompt-presets"></a>

## Limitar um script a presets de prompt

Um script também pode rodar só enquanto certos presets de prompt estiverem em uso. Há duas maneiras.

- No editor, ative **Specific prompt presets** (presets de prompt específicos) no cartão **Apply to** e escolha um ou mais presets com **Add prompt preset…** (adicionar preset de prompt…). O script passa a rodar só enquanto um desses presets estiver ativo. Com o botão liga/desliga desativado, o script "Applies to all prompt presets". Quando ele estiver ativado, escolha pelo menos um preset.
- No preset: abra o preset e vá até a seção **Regex**. O cartão **Regex scripts** lista os scripts vinculados àquele preset. Clique em **Create regex** para criar um script que já começa vinculado àquele preset ou em **Import** (importar) para vincular todos os scripts de um arquivo de regex, ou use **Add existing script** (adicionar script existente) para vincular um que você já tem. Os scripts importados vão para uma pasta com o nome do preset em **Presets → Regexes**.

Vincular um script global a um preset impede que ele rode com outros presets. A mesma seção contém o **Scoped regex default** do preset; veja [Presets](../prompts/presets.md).

<a id="import-and-replace-scripts"></a>

## Importar e substituir scripts

<a id="import-from-sillytavern"></a>

### Importar do SillyTavern

Marinara lê os scripts de regex que vêm dentro de um card de personagem do SillyTavern. Ao importar um card, uma seção **Imported regex scripts** (scripts de regex importados) oferece duas opções:

- **Character only** (o padrão): os scripts ficam limitados àquele personagem.
- **Global**: acrescenta os scripts a **Presets → Regexes**, e eles podem rodar em diferentes chats.

Essa escolha aparece na janela de importação de um personagem e no fluxo em lote **Import from SillyTavern folder**. Marinara deixa de fora os scripts com o padrão vazio ou inválido e os que só atuam em comandos de barra, World Info ou raciocínio. Para importar um arquivo JSON simples de scripts, clique em **Import / Export** (importar / exportar) em **Regexes** e depois em **Import** (importar). Veja [Importar do SillyTavern](../data/importing-from-sillytavern.md).

Um preset do SillyTavern também pode trazer os próprios scripts de regex. Quando você [importa o preset](../data/importing-from-sillytavern.md), os scripts ficam vinculados a ele, então só rodam enquanto você usa aquele preset. Cada script continua ativado ou desativado, como no arquivo. Os scripts vão para uma pasta com o nome do preset em **Presets → Regexes**. Use o botão liga/desliga da pasta para pausar ou retomar todos de uma vez.

**Export regexes to JSON**, em **More actions** (**…**), salva todos os scripts globais em um arquivo. Para salvar só alguns, clique em **Import / Export** e depois em **Export** (exportar), ou use **Export** ao selecionar scripts. Uma exportação de regex em JSON mantém as configurações de cada script. Para manter também a organização em pastas e as configurações de pausa, use **Export profile** com **Marinara native**. Veja [Exportar um perfil](../data/backup-and-restore.md#export-a-profile). Os scripts que você importa em **Regexes** aparecem no nível superior. Mova-os para uma pasta depois de importar.

### Substituir um pacote de regex

1. Em **Presets → Regexes**, abra **More actions** (**…**) e escolha **Select regex scripts** (selecionar scripts de regex).
2. Marque as entradas do pacote antigo. **Select all** (selecionar tudo) seleciona a biblioteca inteira, inclusive os scripts em pastas recolhidas.
3. Clique em **Delete** (excluir) na barra de ações. O Marinara pede confirmação. Para guardar uma cópia, clique em **Export** (exportar) antes de excluir.
4. Importe o pacote atualizado.
5. Se você usa uma pasta para o pacote, mova os novos scripts para ela.

As exclusões que falharem continuam selecionadas para você tentar de novo. Os scripts não selecionados ficam onde estão. Para rodar os novos scripts só com certos presets de prompt, veja [Limitar um script a presets de prompt](#limit-a-script-to-prompt-presets).

<a id="safety-and-performance"></a>

## Segurança e desempenho

Alguns padrões são rápidos na maioria dos textos, mas podem passar minutos buscando em outros. O Marinara reconhece os mais comuns pela forma e os executa com um tempo limite, para que não travem o aplicativo. Um padrão lento que ele não reconhece não tem limite no chat. Enquanto você edita um padrão com tempo limite, esta linha aparece abaixo de **Find pattern (regex)**:

```text
This regex can take long on some texts. Marinara then stops it and shows the text without it.
```

Isso é uma dica, não um erro. Você pode salvar o script, e ele roda.

### Quando uma regex demora demais

- **No chat**: Marinara interrompe a regex depois de cerca de um segundo e mostra a mensagem sem aplicá-la. Os seus outros scripts continuam mudando essa mensagem. Na primeira vez, um aviso curto informa o nome do script. Se continuar acontecendo, o script não roda mais até você recarregar a página ou mudar o padrão ou os sinalizadores dele.
- **No texto que o modelo recebe**: o script é pulado só naquela mensagem. Além disso, se um padrão com a dica continuar demorando demais no mesmo prompt, ele deixa de ser aplicado às mensagens mais antigas.

Um script interrompido no chat tem uma etiqueta cinza **Took too long**. Ela aparece em **Presets → Regexes**, na lista de scripts do personagem ou do preset e abaixo do padrão no editor. A etiqueta some quando você recarrega a página ou muda o padrão ou os sinalizadores.

### Deixar uma regex mais rápida

Abra o script e cole a mensagem lenta em **Live test**. Mude o padrão até **Result:** mostrar o texto certo e **Took too long** não voltar a aparecer. Estes formatos causam a maior parte dos problemas. Aqui, um curinga é uma parte como `.*`, `\s*` ou `\w+`.

| Formato | Exemplo | O que ajuda |
| --- | --- | --- |
| Um grupo de repetição dentro de outro | `(a+)+` | Repita uma vez só: `(a+)`. Mantenha os parênteses se a substituição usar `$1` |
| Dois curingas seguidos | `\s*\w*` | Remova um deles |
| Três ou mais curingas, mesmo com texto entre eles | `<b>.*<i>.*<u>.*` | Escreva `[^<]*` no lugar de `.*`, para que cada parte pare no próximo `<` |
| Mais de 1.000 caracteres | | Divida o padrão em vários scripts |

<a id="older-scripts-and-messages"></a>

## Scripts e mensagens antigos

- Scripts que Marinara considerava inseguros: versões antigas mantinham alguns scripts importados, mas nunca os executavam. Agora eles rodam, com o tempo limite descrito acima. Desative os que você não quiser.
- **Remover de** nas importações antigas: scripts importados antes de **Remover de** existir usam **Resultado inteiro**. Se um deles remove texto demais, importe-o de novo ou mude para **Texto encontrado**.
- Mensagens antigas que você enviou: algumas das suas mensagens antigas já têm os scripts de **Only display** e **Both** gravados no texto salvo. Essas mensagens aparecem como foram salvas, para que um script não seja aplicado duas vezes.

## Guias relacionados

- [Macros](../prompts/macros.md)
- [Criando e editando personagens](../characters/creating-and-editing-characters.md)
- [Importar do SillyTavern](../data/importing-from-sillytavern.md)
