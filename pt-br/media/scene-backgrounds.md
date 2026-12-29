# Planos de fundo de cena e a galeria

Os planos de fundo de cena gerados por IA são imagens de fundo que Marinara Engine cria a partir da **Gallery** (galeria) para a cena em que você está. Crie um quando o chat não tiver uma imagem para um lugar novo. A galeria também permite redesenhar ou revisar qualquer imagem do chat. Para a biblioteca de imagens enviadas e escolhidas à mão, veja [Planos de fundo do chat](../appearance/chat-backgrounds.md). Para o agente que escolhe um plano de fundo a cada turno, veja [Planos de fundo do Roleplay](../roleplay/backgrounds.md).

## Onde os planos de fundo de cena funcionam

Os planos de fundo de cena funcionam nos modos Roleplay e Game. Eles não estão disponíveis no modo Conversation, por isso a galeria dele não tem o botão **Background**.

Antes de começar: você precisa de um modelo de imagem. Configure um antes, caso ainda não tenha. Veja [Provedores de geração de imagens e configuração](image-providers.md).

<a id="generating-and-applying-a-background-from-the-gallery"></a>

## Gerar e aplicar um plano de fundo pela galeria

A **Gallery** guarda as imagens e os vídeos de um chat. Ela é uma seção de **Chat settings** (configurações do chat). No computador, você pode destacá-la em uma janela própria (veja [Destacar uma seção em uma janela própria](../chats/windows-and-layouts.md#pop-a-section-out-into-its-own-window)). O botão **Background** (plano de fundo) dela cria a arte de fundo da cena atual.

No Roleplay, o botão **Background** aparece assim que o agente **Illustrator** é instalado. Não é preciso adicioná-lo ao chat nem ativar os agentes. Assim como **Illustrate**, o botão **Background** executa o Illustrator uma vez e não inicia execuções automáticas.

Para gerar um plano de fundo:

1. Abra a seção **Gallery** em **Chat settings**.
2. Clique no botão **Background**.
3. O texto do botão muda para **Generating...** enquanto a imagem é criada.
4. Uma mensagem de status diz "Illustrator is generating a background image for this scene."
5. Ao terminar, a nova imagem é adicionada à sua biblioteca de planos de fundo e aplicada à cena atual na hora.

O plano de fundo é montado a partir da cena atual. Em um jogo, isso inclui o gênero, a ambientação, o local, o clima e a hora do dia. Os planos de fundo gerados usam o tamanho de tela **Backgrounds**, que é de 1280 por 720 pixels por padrão. Você pode mudar esse tamanho em **Settings** (Configurações), depois **Images & video** (Imagens e vídeo), depois **Canvases** (Telas).

Se não funcionou: se Marinara não encontra nenhum modelo de imagem para usar, a etapa falha no Roleplay com esta mensagem:

```
No image model is set for Illustrator or as the Images default in the Connections sidebar.
```

Marinara usa primeiro o **Image model** (modelo de imagem) do próprio chat, depois o do agente **Illustrator** e por fim a tarefa **Images**. Para resolver, defina a tarefa **Images** na aba **Jobs** (tarefas) do painel **Connections** (conexões), ou dê ao agente **Illustrator** um modelo de imagem próprio. Um jogo não usa a tarefa **Images** aqui: ative **Game Illustrator** e escolha o **Image model** dele no **Chat settings** do jogo.

<a id="the-gallery-section"></a>

## A seção Gallery

A **Gallery** tem duas abas, **Images** e **Videos**. Cada aba mostra a quantidade de itens que guarda. A aba **Videos** guarda os vídeos de cena nos chats de Roleplay e de Game, e as mensagens de vídeo nos chats de Conversation.

Esta galeria do chat é diferente da galeria de um card de personagem ou persona, que mantém arte duradoura junto ao card. Veja [Galerias de personagens e personas](../characters/galleries.md).

No topo da seção, os botões de ação aparecem apenas quando o recurso correspondente se aplica ao chat:

- **Illustrate**: executa o agente Illustrator para uma imagem avulsa da cena. Veja [Agente Illustrator](illustrator-agent.md).
- **Selfie**: gera uma selfie do personagem no modo Conversation.
- **Background**: gera e aplica um plano de fundo de cena, como descrito acima.
- **Video**: cria um vídeo de cena a partir da última ilustração. No modo Conversation, ele envia uma mensagem de vídeo de um personagem; veja [Mensagens de vídeo](../conversation/selfies.md#video-messages).
- **Create storyboard**: gera os quadros-chave do último turno do Game mode ou de um episódio de Roleplay concluído, quando o Storyboard está ativo.
- **View storyboard**: abre o storyboard mais recente do Game mode.

Abaixo dos botões há uma caixa de busca para imagens de chat, de personagem, de persona e de sprite. Clique em um resultado para adicioná-lo à sua mensagem. A aba **Images** tem a área **Upload images** (enviar imagens). Arraste imagens até ela para acrescentar as suas próprias imagens à galeria deste chat.

### Ações de cada imagem

Passe o ponteiro sobre uma imagem da aba **Images**, ou toque nela no celular, para ver as ações:

- Abrir a imagem em tamanho real (**Open gallery image**).
- **Pin to chat**: fixa a imagem no chat como uma imagem flutuante. Arraste-a para movê-la e use a alça do canto para redimensioná-la. A imagem fixada mantém a posição e o tamanho quando você recarrega a página neste navegador. O botão de trava ao lado do botão de dispensar impede que ela seja movida ou redimensionada até você destravá-la.
- **Download image**: salva a imagem no dispositivo.
- **Animate illustration**: transforma essa imagem em um vídeo de cena.
- **Copy prompt**: copia o prompt salvo da imagem. Se a imagem não tiver um prompt salvo, aparece **No prompt saved** e o botão fica desativado.
- **Delete gallery image**: exclui a imagem depois da sua confirmação.

<a id="regenerating-an-image"></a>

### Gerar uma imagem de novo

Você pode gerar de novo uma imagem sem gerar de novo a resposta a que ela pertence. Isso funciona com as imagens da galeria do chat que têm um prompt salvo, como ilustrações, selfies e quadros de storyboard.

1. Abra a imagem em tamanho real, pela galeria ou pela mensagem em que ela está.
2. Clique em **Regenerate image** (gerar a imagem de novo), o botão de seta circular no canto superior direito da imagem.
3. Mude o que quiser nas caixas abaixo da imagem: **Prompt**, **Negative prompt** (prompt negativo), uma caixa para cada personagem em **Character prompts** (prompts de personagem), quando a imagem os tinha, e o modelo de imagem.
4. Clique em **Generate image** (gerar imagem), ou em **Cancel** (cancelar) para deixar a imagem como está.

A imagem nova passa a ser a versão selecionada na mensagem. Os resultados anteriores ficam juntos em um único bloco da galeria com uma contagem de versões. Cada versão mantém o prompt, o prompt negativo e os outros detalhes de geração salvos. As imagens de referência são enviadas de novo a partir dos avatares atuais dos personagens, seguidas das imagens das entradas de lorebook com que a imagem foi desenhada da primeira vez. Stability AI, Arli AI, SD Web UI e Draw Things não recebem imagens de entradas. Algumas imagens mais antigas não salvaram o prompt negativo e os prompts de personagem; o editor avisa quando é o caso.

### Versões de imagens

Abra uma imagem com versões empilhadas para escolher uma versão. Em uma galeria, as setas para a esquerda e a direita, as teclas de seta e os gestos de deslizar na horizontal alternam entre os blocos. Uma imagem aberta a partir de uma mensagem do chat fica dentro da pilha dessa imagem. Os controles para cima e para baixo, as teclas de seta e os gestos de deslizar na vertical sobre a imagem alternam entre as versões da pilha atual. Reduza o zoom antes de navegar. Rolar o prompt não muda a versão.

Clique na imagem, no cabeçalho do prompt ou no botão de recolher para usar as teclas de seta para cima e para baixo para alternar entre versões. Clique no texto do prompt ou em um botão de copiar para usar essas teclas para rolar o texto. Os controles de versão também continuam visíveis durante a geração de uma nova imagem ou a edição. Aplique ou limpe uma máscara pintada antes de trocar de versão; os controles ficam pausados enquanto a geração está em andamento.

A versão que você escolhe é salva e exibida no chat, inclusive depois de recarregar a página. Gerar de novo ou editar uma versão mais antiga acrescenta um novo resultado à mesma pilha e também mantém as versões posteriores. Um chat ramificado tem sua própria seleção.

Com **Save generated images to character galleries** (salvar imagens geradas nas galerias dos personagens) ativado, as novas gerações e as edições mantêm as galerias de personagem e de persona em que a imagem original foi salva. Essas galerias também agrupam as versões. Cada galeria salva a própria versão selecionada, então navegar nela não muda a imagem selecionada no chat. As entradas da galeria compartilham os arquivos de imagem salvos; elas não fazem cópias extras. Abrir uma galeria também recupera as versões que faltam de pilhas de chat mais antigas, quando a entrada original da galeria ainda aponta para o chat de origem. As versões excluídas de uma galeria que já está agrupada continuam excluídas.

Na **Gallery** do chat, use **Excluir a imagem da galeria** no bloco, ou o botão de excluir no visualizador, para escolher o que remover:

- **Excluir esta versão** remove a versão exibida. Se ela estava selecionada, a versão mais recente entre as restantes é exibida.
- **Excluir as outras versões** mantém a versão exibida e remove as demais.
- **Excluir a pilha inteira** remove todas as versões e seus anexos de imagem do chat.

Essas opções excluem permanentemente as versões salvas. **Cancelar** mantém todas elas.

## Revisar o prompt antes do envio

Você pode conferir e editar o prompt antes que Marinara envie o pedido de plano de fundo ao seu serviço de imagens.

1. Abra **Settings**, depois **Images & video**, depois **Overall generations** (gerações em geral).
2. Ative a opção **Review image and video prompts** (revisar os prompts de imagem e vídeo).

Com essa configuração ativada, a janela **Review image prompt** abre antes de cada pedido ser enviado. O texto de ajuda dela diz: "Edit the prompt below before Marinara sends the image request to your provider."

Nessa janela, você pode:

- Editar o texto do prompt e o prompt negativo.
- Ver o tipo e o tamanho da imagem, além da contagem de caracteres em tempo real.
- Clicar em **Cancel** para desistir, ou em **Generate** para enviar.

Se alguma caixa de prompt estiver vazia, o botão **Generate** fica desativado e aparece este aviso: "Every image request needs a prompt." O texto que você digitar é enviado exatamente como está.

## Gerenciar os planos de fundo salvos

Todo plano de fundo de cena que você gera é salvo na sua biblioteca de planos de fundo. Você também pode acrescentar imagens próprias a essa mesma biblioteca. Os planos de fundo enviados aceitam arquivos JPG, PNG, GIF, WebP e AVIF, com até 20 MB cada.

Os planos de fundo que você acrescentou podem receber tags, ser renomeados e excluídos. As tags ficam em minúsculas e aceitam letras, números, espaços, hifens e sublinhados, até 40 caracteres cada. Os planos de fundo internos, que vêm com os recursos de jogo, aparecem junto com os seus, mas não podem ser renomeados, marcados com tags nem excluídos.

Você gerencia essa biblioteca e define um plano de fundo por chat ou padrão nas configurações de aparência. Para conhecer a biblioteca completa, o seletor e a opção **Background blur**, veja [Planos de fundo do chat](../appearance/chat-backgrounds.md).

## Guias relacionados

- [Planos de fundo do chat](../appearance/chat-backgrounds.md): a biblioteca de imagens enviadas, escolhidas à mão.
- [Planos de fundo do Roleplay](../roleplay/backgrounds.md): o agente que escolhe um plano de fundo sozinho a cada turno.
- [Agente Illustrator](illustrator-agent.md): ilustrações de cena para os modos Roleplay e Game.
- [Provedores de geração de imagens e configuração](image-providers.md): configure um modelo de imagem.
- [Geração de vídeo de cena](scene-video.md): transforme uma imagem da galeria em vídeo.
