# Temas de CSS personalizados (Theme Library)

Um tema de CSS personalizado repinta todo o visual do Marinara. Use a **Theme Library** (biblioteca de temas) para criar, importar, exportar e trocar de tema. Este guia também lista as variáveis e as classes de CSS que um tema pode usar e explica como os temas convivem com o Card CSS. Para uma mudança rápida sem CSS, veja [Estilos prontos para janelas de chat](#ready-made-chat-window-styles).

Antes de começar: se você abre Marinara em outro dispositivo, como um celular, o servidor precisa de um segredo de administrador antes que você possa criar, editar, importar, ativar ou remover temas. No computador que roda o servidor, nenhum segredo é necessário.

1. No servidor, defina `ADMIN_SECRET` no arquivo `.env`.
2. No aplicativo, abra **Settings → Advanced → Admin Access** (Configurações → Avançado → acesso de administrador) e informe o mesmo valor.

Veja a [Referência de configuração do servidor](../CONFIGURATION.md) e o guia [Acesso remoto](../REMOTE_ACCESS.md). Para trocar para um tema que alguém passou para você, vá para [Ativar um tema](#activating-a-theme).

## O que é um tema personalizado

CSS, sigla de Cascading Style Sheets, é o código que define cores, bordas e espaçamentos. Um tema é um bloco de CSS que pode mudar o plano de fundo da página, a cor de destaque, os cards, as bordas, o texto e muito mais.

Os temas ficam na **Theme Library**, no seu servidor do Marinara, então eles sincronizam com todos os dispositivos conectados ao mesmo servidor. A maioria das outras configurações de aparência fica em um só dispositivo. Só um tema fica ativo por vez, e você pode guardar quantos quiser.

## Onde encontrar a Theme Library

1. Abra **Settings**.
2. Abra a aba **Addons**.
3. Procure a seção **Theme Library**.

## Criar um tema

1. Na seção **Theme Library**, clique em **Create Theme** (criar tema).
2. Digite um nome na caixa de nome (ela mostra "Theme name...").
3. Escreva ou cole o CSS na caixa de texto grande.
4. Deixe a opção **Preview** ativada para ver as mudanças ao vivo enquanto digita. Desative-a para parar a visualização ao vivo.
5. Clique em **Save**.

Todo tema novo começa a partir de um modelo que lista as variáveis mais comuns como exemplos comentados. Remova as marcas de comentário e coloque os seus valores. Um tema recém-criado é ativado quando você o salva, e aparece: Theme "My Theme" saved and activated.

Para mudar um tema depois, encontre-o em **Installed Themes** (temas instalados), clique no ícone de código (dica **Edit theme CSS**), faça as edições e clique em **Save**. Editar não muda qual tema está ativo.

## Importar e exportar temas

Para importar um tema:

1. Clique em **Import File** (importar arquivo) na seção **Theme Library**.
2. Escolha um arquivo `.css` ou `.json`.
3. Leia a mensagem. Ela informa quantos temas foram importados, ignorados ou falharam.

Um arquivo `.css` vira um tema só, com o nome do arquivo. Um arquivo `.json` pode conter um ou vários temas. Importe do jeito que está um arquivo exportado do Marinara, ou escreva você mesmo um arquivo pequeno:

```json
{ "name": "My Theme", "css": "..." }
```

Os temas importados não se ativam por conta própria. Um tema com o mesmo nome e o mesmo CSS de um que já está no servidor é ignorado.

Para exportar um tema, clique no ícone de upload (dica **Export theme**) na linha dele em **Installed Themes**. Marinara baixa um arquivo `.json` que você pode importar em outro lugar.

<a id="activating-a-theme"></a>

## Ativar um tema

**Installed Themes** lista todos os temas, com um item **Default Theme** no topo.

1. Clique no nome de um tema para ativá-lo. Uma marca de seleção indica o tema ativo.
2. Clique em **Default Theme** para desligar o tema personalizado e voltar ao visual embutido.

**Reset Appearance** (restaurar a aparência), no topo de **App Style** em **Settings → Appearance** (Configurações → Aparência), também desliga o tema ativo.

Para excluir um tema, clique no ícone de lixeira (dica **Remove theme**) e confirme na janela **Delete Theme**. Isso exclui em definitivo o CSS dele do servidor.

Se não funcionou: quando o aplicativo estiver com a aparência errada, confira tanto o tema ativo quanto qualquer Card CSS no chat. Veja [Temas e Card CSS](#themes-and-card-css).

<a id="ready-made-chat-window-styles"></a>

## Estilos prontos para janelas de chat

Antes de começar: isto não precisa de CSS.

1. Abra **Settings → Appearance → App** (Configurações → Aparência → Aplicativo).
2. No fim de **App Style**, encontre **Chat widget style** (estilo dos widgets do chat).
3. Escolha um estilo.

| Estilo | Visual |
| --- | --- |
| **Default** | O visual original. |
| **Dottore** | Molduras de instrumentos em azul-gelo, bordas de metal claro e cantos recortados. |
| **Prof. Mari** | Molduras de livro de histórias com detalhes dourados, azuis de pedras preciosas e Gemas Essenciais nos títulos das janelas. Os botões usam o mesmo fundo das janelas. |

Cada estilo tem sua própria fonte, funciona nos modos claro e escuro e muda juntos os botões, as janelas e as seções expansíveis. Escolher um estilo redefine **Font**, **Shape** e as três cores. As posições das janelas continuam como estão.

Você pode mudar estes itens separadamente:

- **Font** e **Shape** seguem o estilo (**Preset font**, **Preset shape**) até você escolher outra opção.
- **Border & Buttons Color** muda os contornos e os ícones dos botões. Os ícones usam a primeira cor do gradiente.
- **Background Color** preenche botões, janelas, seções expansíveis e campos editáveis.
- **Text Color** muda o texto dos widgets. Os gradientes aparecem nos títulos e rótulos, e os campos editáveis usam a primeira cor.

Cada cor tem um seletor de cor sólida e uma opção de gradiente. **Reset color**, ao lado de um controle, volta a seguir as cores claras ou escuras do estilo. Os brasões decorativos mantêm as cores originais.

### Levar o estilo para o chat

Três botões liga/desliga abaixo dos seletores de cor estendem o estilo. Cada um começa desativado e funciona de forma independente. Desativar um deles restaura o estilo habitual do chat naquela parte, e escolher outro estilo mantém as suas escolhas nesses botões.

| Botão liga/desliga | O que ele aplica |
| --- | --- |
| **Use widget font in chat** (usar a fonte do widget no chat) | A fonte dos widgets, nas mensagens, nos campos de entrada e nos controles do chat. |
| **Use widget shape in chat** (usar a forma do widget no chat) | A forma da moldura, nas mensagens de Roleplay (clássico e visual novel), na caixa de diálogo de Game, nos campos de entrada e nos controles. As mensagens de Conversation mantêm sua própria forma. |
| **Use widget colors in chat** (usar as cores do widget no chat) | As cores de borda, fundo e texto nessas áreas, incluindo as mensagens de Conversation. Suas cores e gradientes personalizados também se aplicam. As falas entre aspas mantêm a Dialogue Highlight Color própria de cada personagem ou persona. Uma mensagem feita de HTML, como o card estilizado de um agente, mantém as cores de texto que ela mesma define. |

Os botões de histórico, **Load More** (carregar mais) e **Show older** (mostrar mais antigas), seguem esses botões liga/desliga como os outros controles do chat. No Game Mode, os botões liga/desliga também se aplicam aos comentários laterais, aos widgets do HUD, ao painel do mapa, às fichas de personagem, aos registros, ao inventário, aos painéis de combate e às janelas de diálogo. Professor Mari também pode criar temas personalizados para essas áreas.

Um tema personalizado ainda pode substituir os estilos. As variáveis de janelas e gavetas abaixo têm prioridade sobre as cores do estilo. Use `--mari-window-font-family` para as letras das janelas, `--mari-drawer-radius` para os cantos das seções e `--mari-window-ornament: none` para ocultar o ornamento do título. Para remover toda a decoração do estilo, escolha **Default** primeiro.

<a id="themes-and-card-css"></a>

## Temas e Card CSS

Marinara tem duas formas de adicionar CSS personalizado, e as duas podem ficar ativas ao mesmo tempo.

- Um tema personalizado repinta o aplicativo inteiro. Ele pode substituir as variáveis centrais do Marinara, usar `!important` e usar `position: fixed`.
- O Card CSS fica embutido em um card de personagem ou de persona e é ativado por chat. A limpeza dele é mais rígida: ele não pode substituir as variáveis centrais, o `!important` é removido e `position: fixed` vira `position: absolute`. Ele estiliza as mensagens do chat, não o aplicativo inteiro. Veja o [Guia de temas com Card CSS](card-css-theming.md).

## Limites de tamanho e de nome

O nome do tema aceita até 200 caracteres. O CSS aceita até 256 KiB, medidos em bytes UTF-8. Um tema maior é recusado quando você o salva ou importa. O CSS do tema personalizado também é limpo antes de rodar: estilos que carregam um arquivo de outro site não funcionam. Em vez disso, incorpore a imagem ou a fonte como uma URI `data:`.

## Referência das variáveis de CSS

O editor de temas tem uma seção retrátil chamada **CSS Variable Reference**. Clique nela para ver as variáveis mais úteis que podem ser substituídas. Um tema muda o aplicativo definindo essas variáveis em um bloco `:root`. A referência lista estas variáveis:

| Variável | O que ela controla |
| --- | --- |
| `--background` | Plano de fundo da página |
| `--foreground` | Texto principal |
| `--primary` | Destaque e botões |
| `--primary-foreground` | Texto sobre a cor primária |
| `--secondary` | Cards e campos |
| `--card` | Plano de fundo do card |
| `--border` | Bordas |
| `--muted-foreground` | Texto esmaecido |
| `--sidebar` | Plano de fundo da barra lateral |
| `--sidebar-border` | Borda da barra lateral |
| `--marinara-shell-edge-border` | Borda esquerda e direita da moldura |
| `--destructive` | Erro e exclusão |
| `--popover` | Alguns botões pequenos |
| `--accent` | Realce ao passar o mouse |

Um tema pode definir qualquer variável de CSS que Marinara usa, não só estas. Alguns efeitos têm variáveis próprias. Por exemplo, `--marinara-theme-accent-pulse: enabled` pede a animação de pulso do destaque.

## Qual variável pinta qual superfície

Algumas variáveis pintam mais do que o nome delas na tabela sugere, e em Settings duas delas são trocadas por outra. Se uma mudança parece não fazer nada, procure a superfície aqui.

| Superfície | Pintada por |
| --- | --- |
| A barra lateral, e um painel aberto ao lado dela ou flutuando em uma janela própria (Settings, Chats, Characters, Personas, Lorebooks, Presets, Connections, Agents) | `--sidebar` |
| Páginas de editor (editores de personagem, persona, preset, lorebook, conexão e agente) | `--sidebar` no Dark com o estilo visual **Default (Marinara)**; nos outros casos, `--background` |
| Cards, as caixas dentro dos editores e os painéis e botões dos controles do chat | `--card` |
| Menus: menus de clique direito, listas e seletores, os menus da caixa de texto do chat e da Professor Mari, pop-ups, dicas e balões de ajuda | `--mari-menu-bg`. Sem valor, ela recorre a `--mari-window-bg` e depois a `--card` (veja [Estilizar menus](#styling-menus)) |
| Os botões para atender ou recusar uma chamada recebida e alguns outros botões pequenos que ficam sobre outra coisa | `--popover` |
| Chat Settings e as outras janelas do chat | `--mari-window-bg`. Sem valor, ela recorre à cor própria do estilo dos widgets do chat (os estilos **Prof. Mari** e **Dottore** definem uma) e depois a `--card`. Com esses estilos, só `--card` não repinta as janelas; defina `--mari-window-bg` (veja [Estilizar janelas e gavetas do chat](#styling-chat-windows-and-drawers)) |
| A página atrás de tudo | `--background` |

**Dentro de Settings**, `--background` e `--secondary` são definidas como `--sidebar`, então mudar `--background` não faz nada ali. Os cards de seção de Settings são desenhados a 55% dessa cor, então um `--sidebar` translúcido transparece duas vezes: com opacidade 0.65, os cards ficam em cerca de 0.36.

**Para um tema translúcido (efeito de vidro)**, mantenha `--background` opaco e deixe translúcidas as superfícies por cima dele. Um painel que flutua sobre outro conteúdo precisa de mais opacidade para continuar legível do que um que fica ao lado. Quando os painéis estiverem difíceis de ler, aumente primeiro a opacidade de `--sidebar`, depois a de `--card` e depois a das cores `--mari-window-*`:

```css
:root {
  --background: #0b1220;
  --sidebar: rgb(16 28 46 / 0.88);
  --card: rgb(24 40 64 / 0.8);
}
```

<a id="styling-chat-windows-and-drawers"></a>

## Estilizar janelas e gavetas do chat

No computador, **Chat Settings** abre como uma janela móvel. Suas seções recolhíveis são chamadas de **drawers** (gavetas). Uma gaveta pode sair para uma janela própria e depois se minimizar em um pequeno botão móvel, chamado **bubble** (bolha).

Outras ferramentas do chat também usam essas janelas e botões, incluindo Game controls, Session, Volume, Game Assets, chats conectados e controles de pacotes. No celular, a maioria das janelas abre como painéis de largura total; Echo Chamber continua sendo uma janela compacta que você pode mover e redimensionar. As ferramentas retiradas de Chat Settings ficam no menu móvel de três pontos **Chat tools** (ferramentas do chat); os botões dos trackers continuam separados.

As classes, os atributos de dados e as variáveis abaixo permitem que um tema estilize essas partes juntas. As regras do seu tema substituem os padrões sem `!important`.

### Classes

| Parte | Classe |
| --- | --- |
| Janela | `.mari-window` |
| Barra de título | `.mari-window__header` |
| Título e seu ícone | `.mari-window__title-row` |
| Título | `.mari-window__title` |
| Botões da barra de título (Reset View, estrela de layout favorito, Tracker Panel, fixar, travar, fechar, Put back) | `.mari-window__controls` (cada botão é `.mari-window__control`) |
| Conteúdo da janela | `.mari-window__body` |
| Bordas e cantos de redimensionamento | `.mari-window__resize-handle` |
| Marca no canto exibida quando o ponteiro ou o foco está na janela | `.mari-window__resize-grip` |
| Gaveta | `.mari-drawer` |
| Cabeçalho e título da gaveta | `.mari-drawer__header`, `.mari-drawer__title` |
| Ícone, contador e **?** da gaveta | `.mari-drawer__icon`, `.mari-drawer__count`, `.mari-drawer__help` |
| Prévia de uma gaveta recolhida (widget pequeno do tracker) | `.mari-drawer__summary` |
| Botões ao lado da seta e botão para destacar a gaveta | `.mari-drawer__actions`, `.mari-drawer__popout` |
| Seta e conteúdo da gaveta | `.mari-drawer__arrow`, `.mari-drawer__body` |
| Prévia que segue o ponteiro ao arrastar uma gaveta para fora | `.mari-drawer-ghost` |
| Botão de uma janela minimizada (bolha) | `.mari-window-bubble` |
| Resumo ao vivo que uma bolha mostra no lugar do ícone (o banner de World State) | `.mari-window-bubble__banner` |
| Linha exibida quando uma bolha arrastada se alinha a outra | `.mari-window-snap-guide` |
| Ponto exibido enquanto os agentes trabalham (botão Chat Settings, janela Trackers) | `.mari-agents-running-dot` |

### Atributos de dados

- `data-window` identifica uma janela e sua bolha: `chat-settings`, `trackers`, as janelas de controles `control:game`, `control:session`, `control:volume`, `control:assets`, `control:connected-chat`, `control:package:<package>` e `control:beholder:<package>`, e `drawer:<window>:<drawer>` para uma gaveta destacada, por exemplo `drawer:chat-settings:chat-name`.
- `data-drawer` identifica uma gaveta, por exemplo `chat-name`. Alguns nomes começam com o modo do chat, como `roleplay-agents` ou `conversation-agents`. Os trackers usam `tracker-world`, `tracker-persona`, `tracker-characters`, `tracker-quests`, `tracker-inventory`, `tracker-custom` e `agent-activity`.
- `data-presentation` vale `"window"` em uma janela de computador ou `"sheet"` em um painel de celular.
- `data-pinned` e `data-locked` valem `"true"` enquanto a janela está fixada ou travada.
- `data-window-control` identifica cada botão da barra de título: `"pin"`, `"lock"`, `"close"` ou `"put-back"`. Um botão de fixar ou travar ativado também tem `aria-pressed="true"`.
- `data-chat-settings-control` identifica os botões extras da barra de título de Chat Settings: `"reset-view"`, `"favorite-layout"` e `"tracker-panel"`. A estrela favorita tem `aria-pressed="true"` e um ícone preenchido quando o layout atual corresponde ao favorito salvo.
- `data-edge` vale `"n"`, `"s"`, `"e"`, `"w"`, `"ne"`, `"nw"`, `"se"` ou `"sw"` em cada alça de redimensionamento.
- O botão de abrir e fechar de uma gaveta aberta, dentro de `.mari-drawer__header`, tem `aria-expanded="true"`.
- `data-drawer-control="pop-out"` marca o botão para destacar uma gaveta.
- `data-outside="true"` marca uma prévia de arraste longe o bastante da janela para se destacar ao soltar.
- `data-axis` vale `"x"` em uma guia de alinhamento vertical e `"y"` em uma horizontal.
- `data-detached` vale `"true"` quando uma gaveta aparece em sua própria janela, tanto na janela quanto na gaveta dentro dela. A janela de uma gaveta destacada é identificada por `data-window="drawer:<window>:<drawer>"`, por exemplo `data-window="drawer:chat-settings:chat-name"`, e `data-drawer-host` indica a janela de origem.
- `data-dragging` vale `"true"` em uma gaveta enquanto seu título é arrastado, e `data-drop-target` vale `"true"` em uma janela quando uma gaveta destacada fica sobre ela, pronta para voltar.
- Uma bolha tem o `data-window` da sua janela e `data-minimized="true"`, por exemplo `.mari-window-bubble[data-window="control:volume"]`. As janelas de controles se chamam `control:game`, `control:session`, `control:volume`, `control:assets`, `control:connected-chat`, `control:package:<package>` e `control:beholder:<package>`. `data-dragging` vale `"true"` em uma bolha durante o arraste. Uma bolha que mostra um resumo ao vivo no lugar do ícone, como um tracker World State minimizado, tem `data-banner="true"` e fica tão larga quanto o resumo.
- Uma bolha travada tem `data-locked="true"`, inclusive o botão Chat Settings. Ela continua abrindo sua janela, mas não pode ser movida até a janela ser destravada. Use `.mari-window-bubble[data-locked="true"]` para dar uma aparência diferente a esses botões.
- No celular, as janelas têm `data-presentation="sheet"`, assim como suas bolhas, que são um pouco maiores. A bolha de Tracker Panel é `.mari-window-bubble[data-tracker-panel-toggle="bubble"]`.
- O botão Chat Settings também é uma bolha: `.mari-window-bubble[data-chat-settings-button]`, com `data-open="true"` enquanto Chat Settings está aberto.
- Uma seção destacada se reduz a uma bolha com `data-drawer-host` (a janela de origem), e o botão **Put back** da sua janela é `[data-window-control="put-back"]`.

### Variáveis

Cada variável usa as cores compartilhadas dos controles do chat quando não é definida, então o tema só precisa das que você quer alterar.

| Variável | O que controla |
| --- | --- |
| `--mari-window-bg` | Fundo da janela |
| `--mari-window-text` | Texto da janela |
| `--mari-window-border`, `--mari-window-border-width` | Borda da janela |
| `--mari-window-radius` | Arredondamento dos cantos da janela |
| `--mari-window-shadow` | Sombra da janela |
| `--mari-window-backdrop-filter` | Desfoque atrás da janela |
| `--mari-window-header-bg`, `--mari-window-header-text`, `--mari-window-header-border` | Cores da barra de título |
| `--mari-window-header-padding` | Espaçamento da barra de título |
| `--mari-window-control-color`, `--mari-window-control-color-hover`, `--mari-window-control-bg-hover` | Botões da barra de título, incluindo a estrela favorita |
| `--mari-window-control-color-active`, `--mari-window-control-bg-active` | Botões da barra de título ativados, incluindo fixar, travar e a estrela favorita preenchida |
| `--mari-window-control-radius`, `--mari-window-control-gap` | Arredondamento e espaçamento dos botões |
| `--mari-window-focus-ring` | Contorno do foco do teclado e da janela para onde uma gaveta vai voltar |
| `--mari-window-resize-handle-size` | Largura das bordas de redimensionamento |
| `--mari-window-bubble-size`, `--mari-window-bubble-radius`, `--mari-window-bubble-shadow` | Tamanho, arredondamento e sombra das bolhas |
| `--mari-window-bubble-bg`, `--mari-window-bubble-bg-hover`, `--mari-window-bubble-border` | Fundo e borda das bolhas |
| `--mari-window-bubble-text`, `--mari-window-bubble-text-hover` | Cor do ícone da bolha |
| `--mari-window-snap-guide` | Cor da guia de alinhamento |
| `--mari-drawer-bg`, `--mari-drawer-border` | Fundo e separador da gaveta |
| `--mari-drawer-header-bg`, `--mari-drawer-header-bg-hover` | Cores do cabeçalho da gaveta |
| `--mari-drawer-header-padding`, `--mari-drawer-body-padding-inline`, `--mari-drawer-body-padding-bottom` | Espaçamento da gaveta |
| `--mari-drawer-title-color`, `--mari-drawer-icon-color`, `--mari-drawer-arrow-color` | Texto e ícones do cabeçalho da gaveta |
| `--mari-drawer-count-bg`, `--mari-drawer-count-text` | Contador da gaveta |

Defina uma variável em `:root` para mudar todas as janelas, ou em um seletor para mudar uma:

```css
:root {
  --mari-window-radius: 0.5rem;
  --mari-window-bubble-bg: #3b0764;
}

[data-window="chat-settings"] .mari-drawer[data-drawer="chat-name"] {
  --mari-drawer-border: transparent;
}
```

<a id="styling-menus"></a>

## Estilizar menus

Os menus de clique direito, as listas e seletores que abrem a partir de um campo, os menus da caixa de texto do chat e da Professor Mari, os pop-ups de emoji e outros, e os balões de ajuda têm todos a classe `.mari-menu`. Eles se parecem com as janelas do chat, então um tema que define as variáveis `--mari-window-*` ganha menus combinando. Para dar aos menus um visual próprio, defina estas:

| Variável | O que controla | Sem valor, usa |
| --- | --- | --- |
| `--mari-menu-bg` | Fundo do menu | `--mari-window-bg`, depois `--card` |
| `--mari-menu-text` | Texto do menu; o texto cinza é misturado a partir dele | `--mari-window-text`, depois `--foreground` |
| `--mari-menu-border` | Cor da borda do menu | `--mari-window-border` |
| `--mari-menu-radius` | Arredondamento dos cantos do menu | `--mari-window-radius` |
| `--mari-menu-shadow` | Sombra do menu | `--mari-window-shadow` |
| `--mari-menu-backdrop-filter` | Desfoque atrás do menu | `--mari-window-backdrop-filter`, depois um desfoque de 12 px |

Por exemplo, isto deixa todos os menus mais transparentes que as janelas, com um desfoque mais forte:

```css
:root {
  --mari-menu-bg: rgb(24 40 64 / 0.55);
  --mari-menu-backdrop-filter: blur(20px);
}
```

Quando **Tint menus with the accent color** (tingir os menus com a cor de destaque) está ligado em **Settings → Appearance**, uma película translúcida do destaque cobre o fundo dos seus menus. Para usar outra cor, defina `--mari-menu-tint` em `:root`, por exemplo `--mari-menu-tint: #7cc8ff;`. Ela aceita uma só cor, não um gradiente, e não faz nada enquanto a opção estiver desligada. Sua cor é usada exatamente como você a escreve; confira se o texto cinza sobre ela continua legível.

- **Model for this chat** (modelo para este chat) continua opaco, para que um fundo de chat cheio de detalhes nunca apareça através dos nomes dos modelos. Com **Use widget colors in chat** ligado, ele segue `--mari-menu-bg` e `--mari-window-bg`, como os outros menus.
- Com **Use widget colors in chat** ligado, os menus do chat usam as cores do estilo dos widgets do chat quando o tema não define nenhuma das duas variáveis. As variáveis `--mari-chat-*` pintam mensagens e campos de entrada, não menus.
- Onde os efeitos são reduzidos não há desfoque, então um fundo de menu translúcido fica sobre a cor opaca da página.
- A linha sob o ponteiro recebe um leve tom da cor do texto do menu, então combina com qualquer fundo de menu. `--accent` não a altera.
- Um fundo definido para **Menus and pop-ups** (menus e pop-ups) no **UI Editor** (editor de interface) substitui todo o fundo do menu, inclusive o dos menus opacos citados acima e o tingimento do destaque. Uma cor translúcida ali deixa **Model for this chat** translúcido também.
- No celular, muitos menus abrem como um painel que sobe da parte de baixo da tela. Eles usam as mesmas variáveis, exceto que o painel tem o próprio arredondamento no alto. No iPhone e no iPad, a maioria desses painéis não tem desfoque, então um fundo de menu translúcido fica ali também sobre a cor opaca da página.

## Estilizar painéis flutuantes

No computador, Settings, Chats, Characters, Personas, Lorebooks, Presets, Connections e Agents podem flutuar em uma janela própria (veja [Deixar um painel flutuando ao lado do seu trabalho (computador)](../settings/settings-overview.md#float-a-panel-beside-your-work-computer)). Essas janelas não são janelas de chat, então as classes acima não chegam a elas. Um tema pode usar estas:

| Parte | Classe ou atributo |
| --- | --- |
| A camada que contém um painel flutuante | `.mari-snap-float` |
| A janela do painel | `.mari-snap-float__panel` |
| A barra de título dela | `.mari-snap-float__header` |
| Onde a janela fica | `data-snap-float` em `.mari-snap-float`: `"free"` quando posicionada em qualquer lugar, `"left"` ou `"right"` quando encaixada em uma borda da tela, `"max"` quando preenche a tela |

O fundo da janela é `--sidebar`, então um tema que define `--sidebar` já a repinta. Use as classes para bordas, arredondamento, sombras ou um desfoque atrás da janela. As regras do seu tema substituem os padrões sem `!important`:

```css
.mari-snap-float__panel {
  backdrop-filter: blur(14px);
}

.mari-snap-float[data-snap-float="free"] > .mari-snap-float__panel {
  box-shadow:
    0 0 0 1px rgb(120 170 255 / 0.3),
    0 24px 48px -12px rgb(0 0 0 / 0.5);
}
```

Estilize só essas janelas. Nunca as use para esconder, cobrir ou mover um controle.

## Estilizar mensagens, campos de entrada e controles do chat

Os três botões **Use widget … in chat** também permitem que um tema personalizado use o design dos widgets no restante do chat. Um tema pode substituir cada parte com as variáveis abaixo. Peça à Professor Mari um tema de chat que combine se preferir não escrever o CSS por conta própria.

| Parte | Classe |
| --- | --- |
| Caixas de mensagem de Roleplay e Game, comentários laterais de Game, widgets do HUD, painel do mapa e fichas de personagem, e campos de entrada do chat | `.mari-chat-style-surface` |
| Registros, inventário, painéis de combate, escolhas e janelas de diálogo de Game; os painéis também têm `data-game-section` com o nome deles, como `logs`, `inventory` ou `combat-actions` | `.mari-game-section.mari-chat-style-surface` |
| Conteúdo de Game dentro de uma janela, como o Journal, que segue as cores da janela | `.mari-game-section` |
| Mensagens de Conversation (somente fonte e cores) | `.mari-chat-style-conversation` |
| Texto de mensagens de Conversation sem caixa | `.mari-chat-style-text` |
| Controles do chat, incluindo Calls e controles de grupo de Conversation | `.mari-chat-style-control` |
| Botões de histórico: **Load More**, **Show older**, **Show newer**, **Latest** e, nos registros do Game, **Older**, **All** e **Show more older logs**. Eles também têm `.mari-chat-style-control` | `.mari-chat-history-pager` |
| Uma mensagem feita de HTML, como o card estilizado de um agente. As cores de texto definidas dentro dela são mantidas quando **Use widget colors in chat** está ligado | `.mari-html-content` |

| Variável | O que controla |
| --- | --- |
| `--mari-chat-font-family` | Fonte das áreas correspondentes do chat |
| `--mari-chat-bg` | Fundo da caixa; aceita uma cor ou um gradiente |
| `--mari-chat-text` | Cor sólida e legível do texto |
| `--mari-chat-border` | Contorno da caixa; aceita uma cor ou um gradiente |
| `--mari-chat-border-color` | Cor sólida de reserva para a borda |
| `--mari-chat-radius` | Arredondamento da caixa, exceto nas mensagens de Conversation |
| `--mari-chat-control-bg`, `--mari-chat-control-bg-hover` | Fundos dos botões do chat |
| `--mari-chat-control-color`, `--mari-chat-control-radius` | Cor dos ícones e arredondamento dos botões do chat |
| `--mari-chat-input-bg` | Fundo dentro dos campos editáveis |

Por exemplo, com **Use widget font in chat** e **Use widget colors in chat** ativados:

```css
:root {
  --mari-chat-font-family: Georgia, serif;
  --mari-chat-bg: #251e29;
  --mari-chat-text: #f4e8dc;
  --mari-chat-border: linear-gradient(100deg, #d6aa66, #dda0b2);
}
```

As variáveis não definidas seguem as configurações e o preset dos widgets. O botão correspondente precisa estar ativado para essas variáveis se aplicarem pelo estilo integrado. As mensagens de Conversation mantêm sua própria forma mesmo com **Use widget shape in chat** ativado. Os temas personalizados também podem usar as classes diretamente; mantenha os contornos de foco, os menus e o conteúdo das mensagens fora de qualquer recorte decorativo.

Os balões do Conversation têm largura máxima de `32rem` por padrão. Defina `--mari-conversation-bubble-max-width` para mudar esse limite, com ou sem os controles **Use widget … in chat**, por exemplo: `:root { --mari-conversation-bubble-max-width: 100%; }`. No computador, **Custom bubble width** (largura personalizada de balões), em **Settings → Appearance → Conversation Presentation**, prevalece enquanto estiver ativada.

No celular, o menu de três pontos se expande em botões redondos. Seu acionador é `[data-chat-tools-menu-button]`, a pilha aberta é `[data-chat-tools-menu]` e cada item da lista tem `data-chat-tools-menu-item` definido com o ID de sua janela. Os botões de ferramentas usam `.mari-window-bubble.mari-chat-tools-button` e `data-chat-tools-menu-tool` com esse mesmo ID. A pilha não tem moldura de janela; seus botões seguem as cores dos widgets e o tamanho dos botões, independentemente dos três botões liga/desliga para o restante do chat, mantendo sua forma redonda.

## Estilizar fichas de personagem

A ficha de personagem de um conjunto de regras tem a mesma aparência em Roleplay e em Game. Estas classes e atributos de dados permitem que um tema a estilize.

| Parte | Classe | Atributos de dados |
| --- | --- | --- |
| A ficha inteira | `.mari-ruleset-sheet` | `data-ruleset` (o ID do conjunto de regras, como `local/my-rules`), `data-rank-display` (`value`, `label`, `dots`, `roman` ou `number`), `data-editing="true"` enquanto ela é editada |
| O título e o botão **Edit ruleset sheet** (editar a ficha do conjunto) | `.mari-ruleset-sheet__header` | |
| As abas | `.mari-ruleset-sheet__tabs` | cada aba tem `data-tab-id` e `aria-selected` |
| O título de um grupo | `.mari-ruleset-sheet__heading` | |
| Um campo no topo da ficha | `.mari-ruleset-sheet__field` (em `.mari-ruleset-sheet__fields`) | `data-field`, ou `data-derived` para um valor calculado |
| Um atributo | `.mari-ruleset-sheet__ability` (em `.mari-ruleset-sheet__abilities`); a pontuação e o valor de teste dele são `__ability-score` e `__ability-value` | `data-ability`; um grupo de atributos tem `data-section` |
| Uma reserva, como Saúde | `.mari-ruleset-sheet__pool` (em `.mari-ruleset-sheet__pools`) | `data-pool`; um grupo de reservas tem `data-pool-group` |
| Uma trilha | `.mari-ruleset-sheet__track` (em `.mari-ruleset-sheet__tracks`) | `data-track`; uma trilha de ferimentos também tem `data-wound="true"` |
| Condições | `.mari-ruleset-sheet__conditions` | |
| Uma perícia ou salvaguarda treinada | `.mari-ruleset-sheet__rank` (em `.mari-ruleset-sheet__trained`, por grupo em `.mari-ruleset-sheet__rank-group`); a graduação dela, ou o valor de teste quando o conjunto mostra as graduações como valores de teste (`data-rank-display="value"`), é `__rank-value`, o valor de teste mostrado ao lado dela no celular é `__rank-check`, e a prática dela é `__practice` | `data-skill` ou `data-save`, `data-tier` (o ID do nível), `data-rank` (`0` sem treinamento, `1` o nível seguinte, e assim por diante) |
| Uma perícia ou salvaguarda enquanto a ficha é editada | `.mari-ruleset-sheet-editor__rank` | `data-skill` ou `data-save`, `data-tier`, `data-rank` |
| Uma lista, como Equipamento | `.mari-ruleset-sheet__list`; cada linha é `.mari-ruleset-sheet__list-row` | `data-list`; uma linha marcada tem `data-marked="true"` |

Por exemplo, isto mostra a graduação 2 de um conjunto de regras como duas estrelas. Acrescente um par de regras como estas para cada graduação que você quiser mudar. Use isto só em um conjunto de regras que mostra as graduações como bolinhas, nomes, algarismos romanos ou números: quando ele mostra valores de teste, `__rank-value` contém o valor de teste, e isto o esconderia.

```css
.mari-ruleset-sheet[data-ruleset="local/my-rules"] .mari-ruleset-sheet__rank[data-rank="2"] .mari-ruleset-sheet__rank-value {
  font-size: 0;
}
.mari-ruleset-sheet[data-ruleset="local/my-rules"] .mari-ruleset-sheet__rank[data-rank="2"] .mari-ruleset-sheet__rank-value::after {
  content: "★★";
  font-size: 0.6875rem;
}
```

## Guias relacionados

- [Guia de temas com Card CSS](card-css-theming.md)
- [Configurações de aparência](appearance-settings.md)
- [Referência de configuração do servidor](../CONFIGURATION.md)
- [Acesso remoto: login e lista de IPs permitidos](../REMOTE_ACCESS.md)
