# Visão geral das configurações

Descubra qual parte de **Settings** (Configurações) guarda cada controle, configure a aba **General** e saiba como as suas configurações são sincronizadas entre dispositivos.

## O painel Settings e as suas seis abas

Abra **Settings** pelo ícone de engrenagem na barra superior. O campo **Search all settings** (pesquisar em todas as configurações) no topo encontra uma configuração pelo nome. Digite uma palavra como `delete`, `streaming` ou `quotes` e escolha um resultado para abrir o tópico. A busca reconhece nomes no idioma da interface e em inglês.

O painel tem seis abas. Escolha um tópico na aba ou selecione **All settings** (todas as configurações) para ver todas as seções.

### O que você quer fazer

| O que você quer fazer | Vá para |
| --- | --- |
| Mudar o idioma | **Settings → General → App Behavior → Language** |
| Deixar o texto maior | **Settings → Appearance → Text & Scale** |
| Mudar o tema ou as cores | **Settings → Appearance → App Style** |
| Definir um som de notificação | **Settings → General → Notifications** |
| Adicionar respostas rápidas | **Settings → General → Input & Editing** |
| Fazer um backup | **Settings → Data → Backup & Restore** |
| Excluir os meus dados | **Settings → Advanced → Danger Zone** |
| Atualizar o Marinara | **Settings → Advanced → Server & Updates** |

### O que cada aba guarda

- A aba **General** contém **App Behavior** (comportamento do aplicativo), **Search and Professor Mari** (busca e Professor Mari), **Notifications** (notificações), **Responses** (respostas) e **Input & Editing** (entrada e edição).
- A aba **Appearance** (aparência) tem nove tópicos que cobrem o estilo do aplicativo, os temas, o texto, cada modo de chat e os planos de fundo. Veja [Configurações de aparência](../appearance/appearance-settings.md).
- **Images & Video** (Imagens e vídeo) contém **Overall Generations** (Gerações em geral), **Style Profiles** (Perfis de estilo), **Canvases** (Telas), **Video Generation** (Geração de vídeos) e **Prompt Overrides** (Substituições de prompt). Você pode usar esses controles sem instalar o Illustrator.
- **Addons** (Complementos) contém **Revision history** (Histórico de revisões de extensões) e **Personal Extensions** (Extensões pessoais). Quando você libera as **External Extensions** (Extensões externas), elas também aparecem nessa aba. Veja [Extensões pessoais](../extending/personal-extensions.md).
- **Data** (Dados) contém **Backup & Restore** (Backup e restauração), **Game Assets** (Recursos do jogo), **SillyTavern Import** (Importação do SillyTavern) e **Storage Optimization** (Otimização do armazenamento). Veja [Fazer backup e restaurar o Marinara](../data/backup-and-restore.md).
- **Advanced**: acesso, multijogador, botões liga/desliga de recursos, atualizações, diagnósticos, tempos limite, parâmetros, ferramentas de mensagem e exclusão de dados. Veja [A aba Advanced](#the-advanced-tab).

### Deixar um painel flutuando ao lado do seu trabalho (computador)

<a id="float-an-editor-over-the-chat-computer"></a>

No computador, clique em **Float Settings** (deixar Configurações flutuando) no cabeçalho de Settings (o botão de picture-in-picture) para abrir Settings em uma janela própria que você pode mover, redimensionar ou encaixar em uma borda da tela. Os outros painéis e os editores flutuam do mesmo jeito: veja [Deixar um painel flutuando ao lado do seu trabalho](../chats/windows-and-layouts.md#float-a-panel-beside-your-work-computer) e [Deixar um editor flutuando sobre o chat](../chats/windows-and-layouts.md#float-an-editor-over-the-chat-computer).

## A aba General

Cada seção da aba **General** fica em **Settings → General**.

| Seção | O que ela controla |
| --- | --- |
| **App Behavior** | Idioma, o botão **Help** do chat, as conquistas e o **Music Player**. Veja [App Behavior](#app-behavior). |
| **Notifications** | Sons de notificação, notificações do navegador e do Android e notificações push pelo ntfy. Veja [Notifications](#notifications). |
| **Responses** | Streaming, corte de texto e **Messages per page**. Veja [Enviar mensagens e streaming](../chats/sending-and-streaming.md). |
| **Input & Editing** | **Send on Enter**, **Quick replies** e atalhos de swipe e de edição. Veja [Input & Editing](#input-and-editing). |
| **Search and Professor Mari** | Configurações da busca, das respostas rápidas e da Mari. Você também pode acessá-las pela busca e pela Mari. |

### App Behavior

| Configuração | O que ela faz |
| --- | --- |
| **Language** | Define o idioma da interface. Ela não muda os prompts do modelo nem o conteúdo do chat. O texto ainda não traduzido aparece em inglês. O árabe usa um layout da direita para a esquerda. Uma instalação nova pergunta primeiro o idioma. Padrão: inglês. |
| **Documentation Language** | Define o idioma dos guias internos. Veja abaixo. Padrão: inglês. |
| **Chat Help button** | Mostra o botão **Help** nos chats de Conversation, Roleplay e Game. Padrão: ativado. |
| **Show Android status bar** | Mantém a hora, a bateria e os ícones de notificação visíveis acima do Marinara. Funciona só no aplicativo Android. Padrão: desativado. |
| **Achievements** | Acompanha as conquistas, mostra os avisos de desbloqueio e o favorito e o widget da tela inicial. Veja [Conquistas](../home/achievements.md). Padrão: ativado. |
| **Music Player** | Mostra o Music Player compacto. Ele precisa do agente **Music DJ** ou **Procedural Music**, de **Agents → Agent Organizer**, e fica esmaecido até você instalar um deles. Veja [Música](../media/music.md). Padrão: ativado. |

Abra **General → Search and Professor Mari** para ajustar essas opções no próprio painel. Os botões de configurações da busca e da Mari abrem os mesmos controles em janelas próprias. Veja [Professor Mari](../home/professor-mari.md).

Os idiomas da interface são árabe, chinês simplificado, inglês, francês, alemão, hindi, japonês, coreano, polonês, português do Brasil, russo e espanhol. Para melhorar uma tradução ou adicionar um idioma, veja [Localização da interface](https://github.com/Pasta-Devs/Marinara-Engine/blob/main/docs/development/localization.md) no GitHub.

Em **Documentation Language**, o inglês é embutido. Escolha outro idioma e clique em **Download & Replace**. O Marinara baixa esse pacote de idioma uma vez e remove o anterior, então guarda um só idioma baixado. Os guias ainda não traduzidos abrem em inglês, com um pequeno selo `EN`. A busca da documentação funciona no idioma ativo. A sua escolha continua valendo depois das atualizações, e o pacote se renova depois de uma atualização quando as traduções dele mudaram. Se os guias baixados sumirem ou ficarem danificados, aparece o botão **Fix documentation**. Ele baixa o pacote de novo, ou devolve os guias ao inglês se a fonte do download não puder ser acessada.

### Notifications

O Marinara toca um som embutido nas notificações. Para usar o seu próprio som:

1. Abra **Settings → General → Notifications**.
2. Em **Reply sound** (som da resposta), envie um arquivo MP3, WAV, OGG, M4A, MP4 ou WebM de até 10 MB.

O som toca em todos os dispositivos conectados a este servidor. Você pode ouvir, trocar ou remover o som. Se o arquivo não puder ser lido, o Marinara toca o som embutido. O arquivo faz parte dos backups e das exportações de perfil.

Em **System Notifications** (notificações do sistema), escolha **Browser** (navegador) ou **Android** para **Automatic Conversation replies** (respostas automáticas da Conversation) e **Generation completions** (conclusões de geração). Ative **Show notifications when Marinara is focused** (mostrar notificações quando Marinara está em foco) para receber esses avisos enquanto usa o aplicativo. Os avisos do navegador e do Android não incluem o texto das mensagens.

No aplicativo Marinara Engine do seu celular, os dois tipos ficam em **This app** (este aplicativo). Eles só aparecem enquanto o aplicativo não está na tela. Na primeira vez que você ativa um deles, o celular pergunta se o aplicativo pode enviar notificações para você.

<a id="get-notifications-on-your-phone-while-marinara-is-closed"></a>

#### Receba notificações no celular com o Marinara fechado

**Push notifications (ntfy)** (notificações push) chegam ao seu celular mesmo quando todas as abas do Marinara e o aplicativo Android estão fechados. O seu servidor do Marinara as envia pelo ntfy, um serviço gratuito de notificações com aplicativo para Android e iPhone.

Antes de começar, instale o aplicativo ntfy no seu celular. Você precisa abrir o Marinara no computador em que ele roda ou ter o segredo de administrador salvo neste dispositivo. Veja [Acesso remoto](../REMOTE_ACCESS.md).

1. Abra **Settings → General → Notifications** e ative a opção **Send push notifications** (enviar notificações push). O Marinara cria um **Topic** (tópico) aleatório, o canal privado para onde vão as suas notificações.
2. No celular, clique em **Open in ntfy** (abrir no ntfy) ou clique em **Copy** (copiar) e inscreva-se no tópico pelo aplicativo ntfy.
3. Clique em **Send test notification** (enviar notificação de teste). O celular mostra a notificação "Marinara test notification".

Dois botões liga/desliga escolhem o que gera uma notificação:

- **Messages characters send on their own** (mensagens que os personagens enviam por conta própria): mensagens de Conversation que os personagens escrevem sem você. O servidor também as escreve enquanto nenhum dispositivo está com o Marinara aberto.
- **Replies that finish after I close Marinara** (respostas que terminam depois de fechar o Marinara): uma resposta só gera uma notificação se você fechar o Marinara ou sair da página antes de ela ser salva. Enquanto o Marinara está aberto, as notificações do próprio Marinara cobrem esse caso.

A notificação diz quem escreveu e "Open Marinara to read it." Ative **Show a message preview** (mostrar uma prévia da mensagem) para enviar o começo da resposta no lugar dessa frase, com até 200 caracteres. Tocar em uma notificação abre o chat no endereço do campo **Marinara address** (endereço do Marinara), que é o endereço que você usou ao ativar as notificações. Mude-o se o seu celular acessa o Marinara por outro endereço.

> **Observação:** Com o `ntfy.sh`, os títulos e as prévias das notificações passam por um servidor público, e qualquer pessoa que conheça o tópico pode lê-los. Clique em **New topic** (novo tópico) se outra pessoa descobriu o tópico. Para manter tudo nas suas próprias máquinas, rode o seu próprio servidor ntfy e digite o endereço dele em **ntfy server** (servidor ntfy). Um servidor na sua rede local também funciona.

Se o teste falhar, o Marinara mostra uma mensagem com o motivo. A causa mais comum é um endereço em **ntfy server** que o seu servidor do Marinara não consegue acessar.

<a id="input-and-editing"></a>

### Input & Editing

Configurações em **Settings → General → Input & Editing**:

| Configuração | O que ela faz |
| --- | --- |
| **Send on Enter** | Escolhe em quais modos a tecla Enter envia a mensagem. |
| **Use drafts to guide replies** (usar rascunhos para orientar respostas) | Usa o seu rascunho como orientação quando você gera uma resposta de novo ou pede uma resposta a um personagem. |
| **Keep guidance after regenerating** | Deixa a sua direção na caixa de mensagem depois de uma regeneração guiada. Ativado por padrão. |
| **Add CYOA choices to draft** | Coloca uma escolha clicada na sua caixa de mensagem, para você poder editá-la antes. |
| **Quick replies** | Adiciona ações de rascunho ao lado do botão Send. Veja [Geração guiada e Impersonate](../chats/guided-and-impersonate.md). |
| **Speech-to-text** | Mostra um botão de microfone nos campos de mensagem. |
| **Intuitive swipe navigation** | Alterna entre os swipes (várias respostas guardadas em uma mensagem) com as setas do teclado ou com um toque deslizante. |
| **Reroll past the newest swipe** | Gera uma resposta nova quando você passa do swipe mais recente. |
| **Up arrow edits last message** | Pressione Up Arrow em um campo vazio para editar a mensagem mais recente, sua ou do personagem. |
| **Double-click edits messages in Roleplay** (clique duplo edita as mensagens) | Dê um clique duplo em uma mensagem de Roleplay para editá-la. |

A seção **Responses** tem **Stream responses**, **Streaming speed**, **Trim incomplete sentences from the response**, **Add a new line before /continue text** (ativado por padrão) e **Messages per page**. Veja [Enviar mensagens e streaming](../chats/sending-and-streaming.md). Para as ações de mensagem, veja [Ações de mensagem](../chats/messages.md).

### Text Rules

<a id="bold-dialogue-in-quotes"></a>
<a id="convert-latex-symbols"></a>

**Bold dialogue in quotes** (diálogo entre aspas em negrito), **Quote style** (estilo das aspas) e **Convert LaTeX symbols** (converter símbolos LaTeX) ficam em **Settings → Appearance → Text & Scale**. Veja [Tamanho da interface e da fonte do chat](../appearance/appearance-settings.md#display-size-and-chat-font-size).

### Automatically load external images

Este botão fica em **Settings → General → App Behavior**. Com esta opção desativada, uma imagem de outro site em uma mensagem, em uma saudação ou na prévia de um card mostra o nome do site e um botão **Load image**. Isso impede que uma mensagem contate outros sites automaticamente. Selecione **Load image** para mostrar essa imagem. O Marinara se lembra da sua escolha em todos os seus dispositivos. Ative a configuração para mostrar todas as imagens imediatamente. As imagens guardadas no Marinara, como as fotos da galeria, os avatares e os sprites, sempre aparecem.

<a id="the-advanced-tab"></a>

## A aba Advanced

As seções aparecem nesta ordem. Algumas só aparecem em um aplicativo ou só no computador.

| Seção | O que contém | Saiba mais |
| --- | --- | --- |
| **Engine in This App** (Engine neste aplicativo) | Qual Engine o aplicativo do celular abre: o do celular ou o de outro dispositivo. Só nos aplicativos para celular. | [Aplicativo Android](../installation/android-app.md#switch-between-your-phone-and-another-device), [aplicativo para iPhone e iPad](../installation/iphone-app.md#switch-between-your-iphone-and-another-device) |
| **Access** (acesso) | O login que permite a outros dispositivos abrir Marinara. Não aparece enquanto Marinara roda no próprio celular. | [Acesso remoto](../REMOTE_ACCESS.md) |
| **Multiplayer** (multijogador) | Hospedar sessões compartilhadas e entrar nelas. Não aparece enquanto Marinara roda no próprio celular. | [Multijogador](multiplayer.md) |
| **Features** (recursos) | Comportamentos opcionais do servidor, todos desligados por padrão. | [Botões liga/desliga de recursos](features.md) |
| **Server & Updates** (servidor e atualizações) | Acesso de administrador, reinicialização do servidor, atualizações e **Refresh App** (atualizar o aplicativo). Enquanto Marinara roda no próprio celular, esta seção é **App Version**. | [Atualizando Marinara Engine](../UPGRADING.md) e [Acesso de administrador](../REMOTE_ACCESS.md#admin-access-and-privileged-actions) |
| **Source mode** (Modo de código-fonte) | Executa o aplicativo para computador a partir de uma cópia do código-fonte. Só na janela do aplicativo para computador. | [Aplicativo para computador](../installation/desktop-app.md#turn-on-source-mode) |
| **Debug & Support** (depuração e suporte) | Diagnósticos de suporte, registros de depuração e o console do servidor. | [Depuração e suporte](#debug-and-support) |
| **Background Requests** (Requisições em segundo plano) | Desliga os avisos e a atualização das listas de modelos em segundo plano quando Marinara roda no próprio celular. | [Avisos do Marinara](../CONFIGURATION.md#marinara-notices) |
| **Custom Script Tools** (ferramentas de script personalizadas) | Permite que ferramentas personalizadas executem um script quando Marinara roda no próprio celular. | [APIs privilegiadas](../CONFIGURATION.md#privileged-apis-admin_secret) |
| **Request timeouts** (tempos limite das requisições) | Quanto tempo texto, agentes e mídia esperam por um backend lento. | [Tempos limite](../CONFIGURATION.md#timeouts) |
| **Model Request Parameters** (parâmetros de requisição do modelo) | Campos extras de requisição que você pode reutilizar, como Top A ou uma semente. | [Parâmetros de geração](../prompts/generation-parameters.md) |
| **Message Tools** (ferramentas de mensagem) | Botões liga/desliga de exibição e exportação de mensagens. | [Ferramentas de mensagem](#message-tools) |
| **Danger Zone** (Zona de perigo) | Exclusão de dados e os botões liga/desliga que liberam importações de agentes personalizados e extensões. | [Limpar ou redefinir os seus dados](../data/clearing-data.md) |

### Message Tools

Estes botões ficam em **Settings → Advanced → Message Tools**. Todos vêm desativados por padrão, exceto **Show context usage** e **Show when older messages were left out** (mostrar o aviso de mensagens antigas não enviadas).

| Botão | O que ele faz |
| --- | --- |
| **Show message timestamps** | Mostra os horários das mensagens em Conversation e Classic Roleplay. As mensagens agrupadas compartilham um horário. |
| **Show characters in Persona pickers** | Lista os seus personagens nos seletores de persona, para você poder jogar como um deles. |
| **Show model name on messages** | Mostra qual modelo escreveu cada resposta. |
| **Show token usage on messages** | Mostra a contagem de tokens de prompt e de resposta por mensagem. |
| **Show context usage** | Mostra o quanto a janela de contexto estava cheia na última requisição medida, nos seletores de conexão e nas configurações do chat de Game. |
| **Show message numbers** | Mostra um número em cada mensagem. |
| **Show when older messages were left out** | Mostra um aviso abaixo da resposta mais recente quando as mensagens mais antigas não couberam no prompt. Uma resposta cortada ou vazia continua mostrando o próprio aviso. |
| **Include reasoning in exports** | Inclui o raciocínio oculto do modelo nas exportações de chat. |
| **Include private notes in exports** | Inclui as suas notas privadas de mensagem nas exportações em JSONL e em texto. Mantenha desativado quando for compartilhar uma transcrição. |

Para saber mais, veja [Ações de mensagem](../chats/messages.md), [Personas](../characters/personas.md), [Como escolher um modelo para um chat](../connections/connecting-to-a-provider.md#choosing-a-model-for-one-chat), [Peek Prompt](../chats/peek-prompt.md), [Geração guiada e Impersonate](../chats/guided-and-impersonate.md), [Exportando e importando chats](../chats/export-import.md) e [Solução de problemas](../TROUBLESHOOTING.md).

<a id="debug-and-support"></a>

### Depuração e suporte

Abra **Settings → Advanced → Debug & Support** (Configurações → Avançado → Depuração e suporte). **Copy Support Diagnostics** (copiar dados de diagnóstico para o suporte) copia as informações para um pedido de suporte. **Debug mode** (modo de depuração) registra as requisições ao modelo e as respostas. **Show tap timings** (mostrar tempos de resposta ao toque) mede quanto tempo o dispositivo leva para responder a toques e cliques.

**Open Console** (abrir console) mostra os registros recentes do servidor em uma janela móvel somente para leitura. Use o console no computador que roda o servidor ou salve o segredo de administrador em **Server & Updates → Admin Access** (Servidor e atualizações → Acesso de administrador). No computador, use o botão de destacar para abrir o console em uma janela separada.

<a id="how-settings-sync-across-devices"></a>

## Como as configurações são sincronizadas entre dispositivos

O Marinara guarda a maior parte das configurações no servidor, então as mesmas configurações valem em todos os navegadores e dispositivos que você usa.

1. Você muda uma configuração em **Settings**.
2. Cerca de um segundo depois, o Marinara a salva no servidor.
3. Outro navegador que abre o mesmo servidor carrega essas configurações.

A mudança mais recente vence. Se você abrir o Marinara em um segundo dispositivo logo depois de uma mudança, a cópia mais antiga dele pode substituir a sua mudança. Espere um momento antes de trocar de dispositivo.

Algumas configurações nunca são sincronizadas. Defina-as de novo em cada dispositivo:

- **Display Size** e **Chat Font Size**, em **Settings → Appearance → Text & Scale**
- **Pulse accent colors**, **RGB Mode**, **Tint menus with the accent color** e **Marinara mouse pointer**, em **Settings → Appearance → App Style**
- **Roleplay Avatars**, **Message avatar scale** e **Simplify Roleplay effects**, em **Settings → Appearance → Roleplay Presentation**
- **Send on Enter**, em **Settings → General → Input & Editing**
- **Debug mode**, em **Settings → Advanced → Debug & Support**

Veja [Configurações de aparência](../appearance/appearance-settings.md). Se o servidor não puder ser acessado, o aplicativo continua funcionando com as suas configurações locais e tenta de novo na próxima mudança.

## Guias relacionados

- [Configurações de aparência](../appearance/appearance-settings.md)
- [Ações de mensagem](../chats/messages.md)
- [Onde o Marinara guarda os seus dados](../data/where-data-is-stored.md)
- [Solução de problemas](../TROUBLESHOOTING.md)
