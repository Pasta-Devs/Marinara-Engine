# Configurações de aparência

A aba **Appearance** (aparência) muda o visual do Marinara: cores, tamanho do texto, layout do chat e estilo das mensagens em cada modo de chat.

Procurando outra coisa?

- Outra fonte: [Fontes personalizadas e Google Fonts](fonts.md).
- Uma imagem de plano de fundo para o chat: [Planos de fundo do chat](chat-backgrounds.md).
- Um tema personalizado (**Settings → Appearance → Theme library**): [Temas de CSS personalizados](custom-css-themes.md).
- A aparência própria de um personagem no chat: [Guia de temas com Card CSS](card-css-theming.md).

## Como abrir as configurações de aparência

1. Abra **Settings** (Configurações).
2. Escolha a aba **Appearance**.
3. Escolha um tópico ou selecione **All settings** (todas as configurações).

Os tópicos são **App style**, **Theme library**, **Text & scale**, **Tracker panel**, **Conversation presentation**, **Roleplay presentation**, **Game presentation**, **Atmosphere** e **Backgrounds**.

Para recomeçar do zero, clique em **Reset appearance** (restaurar a aparência) no topo de **App style**. O botão devolve a aba inteira aos padrões do Marinara, limpa o plano de fundo do chat atual e desativa qualquer tema ativo da Theme library.

## Botão App

### Color scheme e Visual style

Em **App style**, o menu suspenso **Color scheme** (esquema de cores) tem **Dark** (o padrão) e **Light**. O aplicativo muda na hora. As cores com padrões separados para o escuro e o claro acompanham o esquema até você definir as suas.

**Visual style** (estilo visual) tem dois cartões. **Default (Marinara)** é um visual retrô Y2K, com efeitos de brilho. **SillyTavern** é um visual limpo e minimalista. Ele só muda o visual e não tem relação com a importação a partir do SillyTavern.

### Plano de fundo do aplicativo e Accent color

A **Accent color** aceita uma cor sólida ou um gradiente, uma transição suave entre duas ou mais cores. Limpe o campo com **Reset to default** (voltar ao padrão) para voltar ao padrão.

| Configuração | O que ela colore | Padrão |
| --- | --- | --- |
| **Accent color** (cor de destaque) | Botões, ícones ativos, contornos de foco, realces, bordas dos painéis e os controles ao redor do chat. | **Marinara gradient**, uma mistura de rosa, laranja e ciano |

Para mudar o plano de fundo da estrutura principal do aplicativo, use o **UI editor** (editor de interface) em **App style**:

1. Abra o menu suspenso que mostra **Choose what to change…** (escolher o que mudar) e selecione **Whole app** (aplicativo inteiro).
2. Clique em **Background** (plano de fundo) e escolha uma cor ou um gradiente.
3. Clique em **Save** (salvar).

Sem um plano de fundo salvo, o aplicativo usa `#121114` no Dark e `#faf8ff` no Light. Para voltar ao padrão, abra **Whole app** de novo e clique em **Reset to default**.

Um valor como `#121114` é um código de cor hexadecimal, uma forma curta de escrever uma cor.

Dois botões liga/desliga mudam o comportamento da cor de destaque. Só um pode ficar ativado por vez.

- **Pulse accent colors** anima a cor de destaque. Cores sólidas clareiam e escurecem, e os gradientes alternam entre as próprias cores. Vem desativado por padrão.
- **RGB mode** faz a cor de destaque percorrer um arco-íris. A **Accent color** salva continua igual. Vem desativado por padrão.

Se o dispositivo pedir movimento reduzido, as duas animações são puladas.

**Tint menus with the accent color** (tingir os menus com a cor de destaque; desligado por padrão) adiciona um tom translúcido da cor de destaque a todos os menus, listas e pop-ups, também no celular. O tom é mais forte no canto superior esquerdo e vai sumindo em direção ao canto inferior direito. Ele muda de cor junto com **Pulse accent colors** e **RGB mode**. Se nenhum dos dois estiver ligado e o destaque for um gradiente, o tom usa a cor principal do gradiente. Destaques muito claros são suavizados no Dark, e os muito escuros no Light, para o texto continuar legível. As janelas flutuantes mantêm a própria cor.

<a id="other-app-style-controls"></a>

### Outros controles de App style

- **Marinara mouse pointer** (ponteiro do mouse do Marinara, ativado por padrão) usa o cursor do Marinara na cor de destaque. Desative para usar o cursor do sistema, ou para deixar um tema personalizado controlar o cursor.
- **Reduce motion and effects** (reduzir animações e efeitos de ambiente) interrompe as animações decorativas, as partículas de ambiente, as prévias giratórias e a revelação gradual do texto. Marinara também faz isso quando o dispositivo pede movimento reduzido. O aplicativo para computador ativa essa configuração quando você desativa **Hardware acceleration** (aceleração de hardware) no [menu do ícone da bandeja](../installation/desktop-app.md#use-the-tray-icon). Você pode desativá-la de novo.
- **Show dice rolls as text** (mostrar as rolagens de dados como texto, desativado por padrão) mostra cada rolagem de dados como uma linha curta de texto com os dados, os resultados deles e o total, em vez de dados animados. As rolagens continuam acontecendo, e o modelo e o jogo continuam recebendo os resultados. Vale em todos os modos de chat, inclusive para os dados dentro dos testes de perícia.
- **Largura da barra lateral no computador** define a largura da barra lateral no computador, de 280 a 480 px. **Chats** e os painéis, como **Personagens** e **Configurações**, abrem todos nessa única barra lateral. **Redefinir a largura** restaura o valor de 320 px. Você também pode arrastar a borda interna da barra lateral. Celulares e tablets mantêm os painéis em tela cheia.
- **Lado da barra lateral** posiciona a barra lateral à **Direita** (o padrão) ou à **Esquerda** da janela. Com **Esquerda**, a barra superior se inverte: **Chats** e os botões dos painéis vão para a esquerda, e **Início** vai para a direita. Em celulares e tablets, a barra superior também se inverte: em um celular na vertical, o botão **Mais** vai para a esquerda e o menu dele abre a partir desse lado. Os painéis continuam abrindo em tela cheia.
- **Compact app header** (cabeçalho compacto do aplicativo) coloca a barra superior e as abas de **Home** na mesma linha. Aplicativos fixados têm prioridade quando falta espaço.
- **Full-width top bar** (barra superior de largura total) coloca a barra lateral do computador e as janelas encaixadas abaixo da barra superior, para que os botões dela fiquem no lugar.
- **Seasonal themes** (temas sazonais, ativado por padrão) coloca decorações e troca de Mari nos feriados. As Maris de feriados são desbloqueadas nos mesmos dias, mesmo quando ele está desativado.
- **Chat settings in the top bar** (configurações do chat na barra superior, desativado por padrão) move o botão **Chat settings** para a barra superior, ao lado de **More** (mais), em celulares e janelas com menos de 768 pixels de largura. Funciona em todos os modos de chat. Em janelas mais largas, o botão continua flutuando sobre o chat.

### App icon

O aplicativo para computador e os aplicativos para celular podem mostrar outro ícone. Navegadores não têm essa configuração, e o APK do Termux também não.

1. Abra **Settings → Appearance → App style** (Configurações → Aparência → Estilo do aplicativo).
2. Em **App icon** (ícone do aplicativo), escolha um dos sete ícones.

Para voltar ao ícone de sempre, escolha **Default** (padrão).

| Aplicativo | Onde o seu ícone aparece |
| --- | --- |
| Android | Na tela inicial e na lista de aplicativos, alguns segundos depois que você sai do aplicativo. |
| iPhone e iPad | Na Tela de Início, na hora. O sistema mostra uma mensagem sobre a troca. |
| Windows | Na janela, na barra de tarefas e na área de notificação. Os atalhos mantêm o ícone padrão. |
| macOS | No Dock, enquanto o aplicativo está aberto. |
| Linux | Na janela e na bandeja do sistema. O dock e o menu de aplicativos podem manter o ícone padrão. |

O aplicativo guarda essa escolha no dispositivo em que você a fez. Ela não vai para os seus backups nem para o seu perfil, e os seus outros dispositivos mantêm o próprio ícone. Uma atualização do aplicativo não muda isso.

### Chat widget style

**Chat widget style** (estilo dos widgets do chat) muda o visual dos botões, das janelas e das seções móveis do chat. Não precisa de CSS.

1. Abra **Settings → Appearance → App style** (Configurações → Aparência → Estilo do aplicativo).
2. No fim de **App style**, encontre **Chat widget style**.
3. Escolha um estilo.

| Estilo | Visual |
| --- | --- |
| **Default** (padrão) | O visual original. |
| **Dottore** | Molduras de instrumentos azul-gelo, bordas de metal claro e cantos cortados. |
| **Prof. Mari** | Molduras de livro de histórias com detalhes dourados, azuis de pedras preciosas e Primogems nos títulos das janelas. Os botões usam o mesmo fundo das janelas. |

Quando o aplicativo do celular roda Marinara no próprio celular, ele não tem o estilo **Dottore**.

Cada estilo tem a própria fonte, funciona nos modos claro e escuro e estiliza botões, janelas e seções expansíveis em conjunto. Escolher um estilo redefine **Font** (fonte), **Shape** (forma) e as três cores. As posições das janelas continuam iguais.

Você pode mudar estas opções separadamente:

- **Font** e **Shape** seguem o estilo (**Preset font**, fonte do preset, e **Preset shape**, forma do preset) até você escolher outra opção. A lista **Font** inclui fontes que você instalou no Marinara.
- **Border and button color** (cor das bordas e dos botões) muda os contornos e os ícones dos botões. Os ícones usam a primeira cor de um gradiente.
- **Background color** (cor de fundo) preenche botões, janelas, seções expansíveis e campos editáveis.
- **Text color** (cor do texto) muda o texto dos widgets. Os gradientes aparecem nos títulos e rótulos, e os campos editáveis usam a primeira cor.

Cada cor tem um seletor de cor sólida e uma opção de gradiente. **Reset color** (redefinir a cor), ao lado de um controle, volta a seguir as cores claras ou escuras do estilo. Os brasões decorativos mantêm as cores originais.

**Button size (px)** (tamanho do botão em pixels) redimensiona os botões móveis do chat e os ícones deles sem mudar o **Display size** (tamanho da exibição). Digite de 32 a 96, ou deixe vazio para usar o padrão.

Essas escolhas sincronizam com todos os navegadores que usam o mesmo servidor do Marinara. No celular, o menu **Chat tools** (ferramentas do chat) também segue o estilo dos widgets.

<a id="use-the-widget-style-in-the-chat"></a>

<a id="carry-the-style-into-the-chat"></a>
#### Usar o estilo dos widgets no chat

Três botões liga/desliga abaixo dos seletores de cor aplicam o estilo ao chat. Cada um começa desativado e funciona por conta própria. Desativar um restaura o estilo habitual do chat para aquela parte, e escolher outro estilo mantém as suas escolhas dos botões liga/desliga.

| Botão liga/desliga | O que aplica |
| --- | --- |
| **Use widget font in chat** (aplicar a fonte do preset) | A fonte do widget, para mensagens, campos de entrada e controles do chat. |
| **Use widget shape in chat** (aplicar a forma do preset) | A forma da moldura, para mensagens de Roleplay (clássicas e Visual novel), a caixa de diálogo do Game, campos de entrada e controles. As mensagens de Conversation mantêm a própria forma. |
| **Use widget colors in chat** (aplicar as cores do preset) | As cores de borda, fundo e texto nessas áreas, incluindo mensagens de Conversation. Suas cores e gradientes personalizados também se aplicam. As falas entre aspas mantêm a Dialogue highlight color de cada personagem ou persona. Uma mensagem feita de HTML, como um cartão estilizado de agente, mantém as cores de texto que ela mesma define. |

Os botões de histórico (**Load more**, carregar mais, e **Show newer**, mostrar mais recentes) seguem os botões liga/desliga como os outros controles do chat. No Game mode, eles também abrangem comentários laterais, widgets do HUD, o painel de mapa, fichas de personagem, registros, o inventário, painéis de combate e caixas de diálogo. A Professor Mari também pode criar temas personalizados para essas áreas.

Um tema personalizado pode substituir esses estilos. Veja [Estilos prontos de janelas do chat](custom-css-themes.md#ready-made-chat-window-styles).

<a id="display-size-and-chat-font-size"></a>

### Display size e Chat font size

Em **Text & scale**:

- **Display size** define o tamanho base do texto no aplicativo inteiro, neste dispositivo. A mudança vale na hora. Escolha uma destas opções:

| Opção | Tamanho |
| --- | --- |
| **Tiny** | 12 px |
| **Small** | 14 px |
| **Medium** | 16 px |
| **Default** | 17 px |
| **Large** | 19 px |
| **Huge** | 22 px |
| **Extra large** | 26 px |
| **Extra extra large** | 30 px |
| **Maximum** | 34 px |

- **Chat font size** (tamanho da fonte do chat) é um controle deslizante para o texto das mensagens do chat, de 12 px a 72 px. O padrão é 16 px.
- **Chat picture size** (tamanho das imagens do chat) define o tamanho das imagens nas mensagens de Conversation e Roleplay: **Small**, **Medium**, **Large** (o padrão) ou **Full**, que preenche a largura da mensagem sem limite de altura. Um chat ou uma imagem que você ajusta separadamente mantém esse tamanho. Veja [Mudar o tamanho das imagens de um chat](#change-the-size-of-pictures-in-one-chat). Em **Full**, só as imagens no texto da mensagem preenchem a largura; as anexadas não são ampliadas.
- **Bold dialogue in quotes** (diálogo entre aspas em negrito, ativado por padrão) coloca em negrito as falas entre aspas nas mensagens do chat, como as palavras dentro das aspas em `"I missed you," she said.` As cores de destaque do diálogo continuam valendo. Desative para manter a cor do diálogo sem o negrito.
- **Quote style** (estilo das aspas) escolhe como as aspas retas e curvas são unificadas na caixa de mensagens e nas respostas da IA. **Straight** (retas, o padrão) mantém as aspas simples. **Typographic** as reescreve como aspas curvas e apóstrofos. Diferentemente dos dois botões liga/desliga de exibição, esta opção muda o texto que você digita e salva.
- **Convert LaTeX symbols** (converter símbolos LaTeX, ativado por padrão) mostra os comandos LaTeX que os modelos escrevem como símbolos normais: `\rightarrow`, `\neq`, `\times` e `\alpha` aparecem como `→`, `≠`, `×` e `α`. O código fica como está, e as mensagens salvas mantêm o texto original.
- **Use solid colors for inline names** (forçar cores sólidas nos nomes no texto) usa a cor mais brilhante do gradiente de cada nome. Precisa das cores de nomes no texto ativadas em **Chat settings → Card theming** (Configurações do chat → Temas de card).

O menu suspenso **Font** fica na mesma seção. Veja [Fontes personalizadas e Google Fonts](fonts.md).

<a id="change-the-size-of-pictures-in-one-chat"></a>

#### Mudar o tamanho das imagens de um chat

1. Clique com o botão direito em uma imagem de uma mensagem. No celular ou tablet, mantenha a imagem pressionada.
2. Para ajustar só esta imagem, selecione **Only this picture** (só esta imagem). Desmarque a opção depois para que a imagem volte ao tamanho do chat.
3. Arraste o controle deslizante **Picture size** (tamanho da imagem). No fim do controle, o tamanho é **Full width** (largura total).

O mesmo menu abre pelo botão **Picture options** (opções da imagem). Aponte para uma imagem para ver o botão ou, no celular, toque na mensagem. O menu também abre e baixa a imagem. No celular ou tablet, ele pode compartilhá-la, se o navegador permitir. No computador, ele também pode copiá-la, se você abrir o Marinara Engine no mesmo computador ou por HTTPS.

Para tirar uma imagem anexada da mensagem, selecione **Remove from message** (remover da mensagem) no menu. O Marinara Engine pede uma confirmação. Uma imagem gerada pelo Marinara Engine continua na galeria. Uma imagem que você mesmo anexou fica salva só na mensagem, então não dá para recuperá-la.

Uma imagem que o card estiliza por conta própria mantém o tamanho do card. Para voltar a usar o menu de imagens do navegador, desative **Chat messages & avatars** em **Settings → General → Input & editing → Right-click context menus**. No computador, você também pode segurar `Shift` enquanto clica com o botão direito.

### Cores e contorno do texto do chat

Também em **Text & scale**:

- **Chat text color** (cor do texto do chat) é a cor principal do texto das mensagens. O padrão é `#d4d4d4` no Dark e `#1a1025` no Light.
- **Default dialogue color** (cor padrão do diálogo) colore as falas entre aspas quando um personagem ou uma persona não tem uma Dialogue highlight color própria. A cor do personagem ou da persona tem prioridade. Com **Use widget colors in chat** (usar as cores do widget no chat) ativado, as falas usam a cor de texto do estilo do chat.
- **Chat interface text color** define o texto dos controles ao redor do chat: widgets de tracker, nomes das pastas e descrições das configurações. Tem os mesmos padrões da **Chat text color**.
- **Text outline / stroke** (contorno do texto) acrescenta um contorno para o texto continuar legível sobre planos de fundo carregados. Defina a cor e a espessura em **Width**, de 0 a 5 px. O padrão é 0.5 px, e 0 desativa o contorno.

Ao limpar um campo de cor, ele volta ao padrão do esquema.

### Atmosphere

**Weather effects** (efeitos de clima) vem ativado por padrão. Ele mostra partículas de clima de acordo com o clima e a hora do dia na história. Com o agente **World State** ativado no chat, o agente lê o clima na história e o efeito muda sozinho. Veja [Agentes: ajudantes de IA para os seus chats](../agents/agents-overview.md). No Roleplay, você também pode escolher o efeito por conta própria no menu suspenso **Weather effect** (efeito de clima), em **Chat settings → Background** (configurações do chat → plano de fundo). O agente World State substitui a sua escolha quando o clima da história muda.

### Backgrounds

Use **Backgrounds** para escolher uma imagem e ajustar o **Background blur** (desfoque do plano de fundo). **Chat list backgrounds** (planos de fundo na lista de chats) mostra a imagem de cada chat como um banner esmaecido atrás da linha dele. Escolha **Active & hovered**, **Every row** ou **Off**. Veja [Planos de fundo do chat](chat-backgrounds.md).

## Botão Conversation

- **Chat layout** (layout do chat), em **Conversation presentation**, muda a aparência das mensagens do Conversation mode, com uma prévia ao vivo. **Linear** (o padrão) mostra linhas em estilo de chat. **Bubbles** mostra balões em estilo de mensageiro.
- **Custom bubble width** (largura personalizada de balões, desativada por padrão) limita até onde os balões podem crescer no layout **Bubbles** em telas largas. Com a opção desativada, o limite deixa cerca de 65 a 75 caracteres por linha para facilitar a leitura. Ative para mostrar o controle **Bubble width** (largura dos balões), de 40% a 100% da área do chat, começando em 75%. Em 100%, eles ocupam a linha ao lado do avatar. Vale para os seus balões, os dos personagens e respostas em que vários personagens falam. As linhas de **Linear** já usam toda a largura.
- **Custom message box width** (largura personalizada da caixa de mensagens, desativada por padrão) estreita e centraliza a caixa de mensagens na parte de baixo do chat. Ative para mostrar o controle **Message box width** (largura da caixa de mensagens), de 40% a 100% da área do chat, começando em 75%.
- Celulares e janelas com menos de 768 pixels de largura mantêm as larguras padrão das duas opções.
- **Avatar shape** (formato do avatar) é **Circular** ou **Square**. O tamanho do avatar não muda.
- **Always show swipe controls** (sempre mostrar os controles de swipe) mostra as setas de swipe e o contador desde a primeira resposta. Desative para mostrá-los só depois de regenerar.
- **Conversation gradient** (gradiente do Conversation) define um fundo de duas cores para todos os chats do Conversation mode, com cores separadas para **Dark** e **Light**. **Conversation background image opacity** (opacidade da imagem de fundo no Conversation) define com que intensidade a imagem aparece através dessa cor.

## Botão Roleplay

**Tracker panel** define o estilo do painel lateral de trackers do Roleplay. Veja [HUD e trackers do Roleplay](../roleplay/hud-and-trackers.md).

**World State in the top bar** (estado do mundo na barra superior, desativado por padrão no card **Tracker panel**) move o botão **World State** para a barra superior em celulares e janelas com menos de 768 pixels de largura. O botão fica centralizado no espaço disponível. Toque nele para abrir World State e toque de novo para fechar. Janelas mais largas continuam como estavam.

**Roleplay presentation** (apresentação do Roleplay) define o estilo das mensagens do Roleplay.

| Configuração | O que faz | Padrão |
| --- | --- | --- |
| **Chat position** (posição do chat) | Onde as mensagens e a caixa de entrada ficam em telas largas: **Left**, **Center** ou **Right**. Uma barra lateral aberta ou um Tracker panel do mesmo lado as empurra para o lado (veja **Lado da barra lateral**). No celular, o chat continua com a largura toda. | **Center** |
| **Visual novel display** (exibição Visual novel) | Mostra um parágrafo terminado por vez, com um retrato de diálogo e os seus sprites. Muda o Roleplay atual e o padrão dos chats sem estilo salvo. | Desativado |
| **Roleplay messages background opacity** | Um controle deslizante de 0% a 100%. Diminua para deixar o plano de fundo aparecer através dos balões de mensagem. | 90% |
| **Roleplay avatars** | O estilo do avatar ao lado de cada mensagem: **None**, **Small circles**, **Small rectangles** ou **Glued side panel**. Salvo apenas neste dispositivo. | **Small circles** |
| **Keep avatars in view** | Mantém os avatares à vista enquanto você rola uma mensagem longa. | Desativado |
| **Message avatar scale** | Um controle deslizante de 75% a 250%. Salvo apenas neste dispositivo. | 100% |
| **Default sprite scale** | Um controle deslizante de 50% a 175%. O tamanho de sprite definido no próprio chat continua prevalecendo. | 100% |

Esta seção também tem **Custom chat width**, **Always show swipe controls**, **Simplify Roleplay effects** (remove transparências e sombras que deixam a renderização lenta, para manter a navegação fluida), **Show reasoning in messages**, **Keep reasoning expanded**, **Cycle narrator avatars** e **Color narrator avatar borders** (usa a cor do nome de cada personagem, ou a primeira cor de um gradiente). **Auto-play paragraphs** com um **Paragraph delay**, **Dialogue portrait scale** e **Full-body sprite scale** só funcionam com **Visual novel display** ativado.

## Botão Game

Em **Game presentation**, **Portraits and sprites** (retratos e sprites) tem dois controles deslizantes: **Dialogue portrait scale** (de 75% a 175%, padrão 100%) e **Full-body sprite scale** (de 75% a 275%, padrão 135%).

**Dialogue display** (exibição do diálogo) define o comportamento da caixa de diálogo.

- **Classic dialogue box** (o padrão) mostra um trecho ativo. As falas anteriores ficam no botão **Logs** (registros).
- **History above dialogue box** mostra os trechos anteriores acima da caixa, e a sessão inteira continua rolável ali.

**Game text effects** (efeitos de texto do Game, ativado por padrão) anima palavras dramáticas, ênfases em LETRAS MAIÚSCULAS, comentários entre parênteses e tags de efeito de texto. Desative para ver texto simples.

## Configurações que ficam só neste dispositivo

A maior parte das configurações de Appearance sincroniza com os seus outros dispositivos. **Display size**, **Chat font size**, **Roleplay avatars**, **Message avatar scale**, **Pulse accent colors**, **RGB mode**, **Tint menus with the accent color**, **Marinara mouse pointer** e **Simplify Roleplay effects** não. Elas ficam salvas no navegador que você usa. Veja em [Visão geral das configurações](../settings/settings-overview.md) o que sincroniza.

## Guias relacionados

- [Fontes personalizadas e Google Fonts](fonts.md)
- [Planos de fundo do chat](chat-backgrounds.md)
- [Temas de CSS personalizados (Theme library)](custom-css-themes.md)
- [Guia de temas com Card CSS](card-css-theming.md)
- [Visão geral das configurações](../settings/settings-overview.md)
