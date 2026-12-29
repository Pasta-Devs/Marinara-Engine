# Planos de fundo do Roleplay

Um chat de Roleplay mostra uma imagem da cena inteira atrás das mensagens. Você pode deixar o agente **Background** (plano de fundo) escolher a imagem depois de cada resposta, criar uma nova na mão ou escolher uma imagem para um chat específico. Quando a imagem muda, Marinara faz uma transição suave da antiga para a nova.

A geração de imagens não é obrigatória. Sem uma conta de geração de imagens, o plano de fundo é uma cor sólida e o chat funciona como texto.

Os lugares fixados e os planos de fundo da galeria com locais associados só mudam a imagem automaticamente quando Marinara sabe onde a história está: pela localização do agente **World State** ou por **World Maps**. Sem nenhum dos dois, o agente Background ainda vê os fundos da galeria pelos lugares associados a eles.

## Definir um plano de fundo para um chat só

Use isto para manter uma imagem atrás do chat aberto, em vez de deixar o agente escolher. A mudança vale só para esse chat.

1. Abra o chat, depois abra **Chat settings** (configurações do chat) pelo botão de controles deslizantes no chat e expanda **Background** (plano de fundo).
2. Clique em **Choose from library** (navegar pela biblioteca) e escolha uma imagem enviada por você ou um dos planos de fundo dos recursos de jogo.

Você vê a imagem atrás das mensagens. Para voltar ao padrão, clique em **Reset to default** (voltar ao padrão) na prévia. **Settings → Appearance → Backgrounds** (Configurações → Aparência → Planos de fundo) tem o mesmo seletor. Para saber sobre envio, pastas, tags e o plano de fundo padrão para novos chats de Roleplay, veja [Planos de fundo do chat](../appearance/chat-backgrounds.md).

## Deixar o agente Background escolher o plano de fundo

O agente **Background** é um ajudante que roda junto com as respostas. Depois de cada resposta, ele lê a cena atual e escolhe, entre todos os seus planos de fundo, a imagem mais adequada. Ele só escolhe imagens que já existem. O agente **Illustrator** cria imagens novas automaticamente.

Antes de começar: instale **Background** em **Agents → Agent organizer** (agentes → Organizador de agentes).

1. Abra o chat de Roleplay.
2. Abra **Chat settings** (configurações do chat) pelo botão de controles deslizantes no chat.
3. Abra **Agents** e ative a opção **Enable agents**.
4. Adicione o agente **Background**.

A partir daí, o plano de fundo muda sozinho conforme a história passa de um lugar para outro.

O agente lê texto, não imagens, então escolhe uma imagem por estes nomes e identificações:

- **Imagens da biblioteca**, pelo nome de arquivo e tags, inclusive em pastas.
- **Fundos de galeria** dos personagens e da persona do chat, pelos lugares marcados (como `dorm kitchen`) e pela descrição.
- **Lugares fixados** neste chat. O agente trata os nomes dos lugares como nomes da imagem fixada.

Uma imagem da biblioteca cujo nome só contém letras e números aleatórios (como `70c60b32-6b8c-….jpg`) e que não tem tags fica de fora, pois nada diz qual lugar mostra. Dê a ela uma tag de lugar ou um nome claro para permitir a escolha. Se nada na lista mostrar o lugar da cena, o agente mantém a imagem atual em vez de adivinhar.

**Configurações do chat → Plano de fundo** mostra o motivo da escolha abaixo da prévia da imagem atual. A linha desaparece quando você escolhe uma imagem.

Se não funcionou: com apenas um ou dois fundos, o agente continua escolhendo esses. Adicione mais à biblioteca. Se estiver lento, confira a conexão do agente: se ela processa uma requisição por vez, o agente Background espera que outros agentes, como Lorebook Keeper, terminem.

## Reutilizar imagens que você já tem

Quando Illustrator cria fundos por conta própria e a história chega a um lugar novo, ele primeiro procura um fundo que você fixou nesse lugar (veja [Fixar um fundo em um lugar](#pin-a-background-to-a-place)). Em um lugar fixado, Illustrator não pinta um plano de fundo novo. Ele pinta apenas versões da imagem fixada para o clima e a hora do dia, quando essas configurações estão ativadas. Caso contrário, procura na biblioteca de fundos. Uma imagem serve para um lugar quando o nome do arquivo ou uma das tags de duas ou mais palavras aparece na localização de World State. Por exemplo, `john-bedroom.png` serve para "Smith House, John's bedroom". Maiúsculas, acentos e "'s" não importam, e o nome mais específico tem prioridade sobre um simples `bedroom.png`.

Sem um local do World State, o nome do lugar que Illustrator escreve para o novo plano de fundo é comparado da mesma forma. Se uma imagem corresponder, Marinara a mostra e não pinta uma nova. Só um lugar sem correspondência recebe uma imagem nova.

Para garantir que um lugar mantenha sua imagem, dê ao arquivo o nome do lugar (`kitchen.png` para "Kitchen"). Uma tag também funciona quando tem duas ou mais palavras, como `smith house kitchen`; tags de uma palavra, como `kitchen` ou `night`, são ignoradas, porque geralmente descrevem a aparência da imagem.

<a id="weather-versions-of-backgrounds"></a>

## Versões dos planos de fundo para cada clima

Com essa opção ativada, o plano de fundo acompanha o clima da história. Quando começa a chover na estalagem, o Illustrator repinta o plano de fundo dela com chuva nas janelas. Em ambientes internos, a chuva em movimento cai apenas atrás dos vidros das janelas, nunca pelo cômodo.

1. Abra **Configurações do chat → Agentes → Illustrator**.
2. Ative **Versões climáticas dos planos de fundo**.

É preciso um modelo de imagem que possa partir de uma imagem. A maioria pode, incluindo OpenAI, Gemini, NovelAI e ComfyUI com uma entrada de imagem. Com um modelo que não pode, a imagem fica como está.

O que acontece:

- Cada combinação de imagem e clima é pintada **uma vez**. Quando o mesmo clima volta no mesmo lugar, por exemplo quando a história retorna à estalagem na chuva, Marinara mostra a versão salva de novo sem custo.
- A versão é salva ao lado da original como `name--wx-rain.png`. Os outros tipos são `storm`, `snow`, `blizzard`, `hail`, `fog`, `sand`, `ash`, `embers`, `blossom` e `aurora`, além de `clear` para uma cópia sem precipitação de uma imagem criada originalmente com mau tempo. Um clima incomum recebe uma versão com as palavras da própria história: uma chuva de meteoros vira `name--wx-meteor-shower.png`.
- Tempo limpo, ensolarado, nublado, com vento e outras condições leves mantêm a imagem comum.
- Illustrator lê o clima do agente **World State** ou de uma verificação do modelo de decisão (abaixo).
- As versões de clima funcionam com todos os planos de fundo da sua biblioteca, sejam escolhidos por você ou pelo agente Background, ou pintados pelo Illustrator. Também funcionam com os lugares fixados e os planos de fundo da galeria que acompanham um personagem. O agente **Background** escolhe entre as imagens comuns, e a versão com o clima correspondente é mostrada quando existe.

### Janelas: onde o clima em movimento aparece

Na primeira vez que uma imagem de ambiente interno recebe uma versão de clima, o Illustrator também pergunta ao modelo de imagem onde estão as janelas da imagem. Marinara salva a resposta como uma pequena máscara em preto e branco que marca o vidro, e todas as versões de clima daquele cômodo a usam. O clima em movimento (riscos de chuva, flocos de neve, pétalas) é então desenhado só no vidro.

- Um cômodo sem janelas não recebe clima em movimento, apenas a cor do clima e os clarões dos relâmpagos.
- Uma aurora, uma chuva de meteoros e outros climas sem nada caindo ficam estáticos: a imagem os mostra e nada se move sobre ela.
- As máscaras ficam em `backgrounds/weather-masks` na sua pasta de dados.

### Refazer uma imagem de clima ou suas janelas

Enquanto o chat mostra uma versão de clima, **Configurações do chat → Agentes → Illustrator** tem uma linha abaixo de **Versões climáticas dos planos de fundo** com o nome do clima, como **Esta imagem de rain**:

- **Refazer imagem** pinta essa versão de clima de novo a partir da imagem comum.
- **Refazer janelas** pede de novo ao modelo de imagem a máscara das janelas. Use quando a chuva cair nas almofadas ou deixar uma janela de fora.
- **Sem efeitos climáticos em movimento** desativa a máscara para esse cômodo. As versões de clima dele mostram apenas a cor do clima e os relâmpagos. **Refazer janelas** reativa o clima em movimento.

Se não funcionou: confira se o World State do chat mostra um **Clima** (ou se a verificação de clima abaixo está ativada) e se o **Illustrator** está adicionado ao chat com um modelo de imagem.

## Versões dos fundos por hora do dia

Com a opção ativada, o fundo acompanha o relógio da história. Quando anoitece na estalagem, Illustrator repinta o fundo à noite: céu escuro lá fora, lampiões e velas acesos. O lugar, a disposição e o ângulo da câmera ficam iguais. Só muda a luz.

1. Abra **Configurações do chat → Agentes → Illustrator**.
2. Ative **Versões de fundos por hora do dia**.

Como as versões de clima, precisa de um modelo que possa partir de uma imagem.

O que acontece:

- Há quatro horários: **Amanhecer**, **Dia**, **Pôr do sol** e **Noite**. A hora de World State determina qual é usado. Marinara lê primeiro um horário numérico (`7:40 PM`, `21:15`). Na falta dele, lê palavras como "crepúsculo", "meia-noite" ou "de manhã cedo". Antes das 5h e a partir das 20h é noite; das 5h às 7h, amanhecer; das 7h às 17h, dia; das 17h às 20h, pôr do sol.
- Marinara considera que uma imagem mostra a hora do dia para a qual foi pintada. Illustrator registra esse horário nas imagens que pinta. Nas outras imagens, Marinara usa uma palavra de horário no nome do arquivo ou em uma tag (`tavern-night.png`, `#sunset`). Uma imagem sem essa indicação conta como dia. Assim uma imagem diurna recebe versão noturna, e uma pintada à noite recebe versão diurna, nunca outra noturna.
- Cada combinação de imagem e horário é pintada **uma vez** e depois mostrada de novo sem custo. As versões ficam junto da original como `name--tod-night.png` (também `--tod-dawn`, `--tod-day` e `--tod-sunset`).
- Com versões de clima também ativadas, uma imagem cobre os dois: chuva à noite é `name--wx-rain--tod-night.png`, pintada uma vez a partir da imagem simples. Quando só o clima muda, a hora do dia continua a mesma, e vice-versa.
- O horário é verificado após cada resposta, não só no intervalo do Illustrator. A imagem noturna aparece assim que o relógio de World State chega à noite. Só uma mudança de horário funciona assim. Um lugar novo ainda espera a próxima execução do Illustrator ou a verificação de lugar abaixo.
- Marinara não desenha a tonalidade do céu, o sol, a lua nem as estrelas sobre uma versão de horário, porque a imagem já tem seu próprio céu.
- Sem hora de World State, uma verificação do modelo de decisão pode identificá-la (abaixo).

Enquanto o chat mostra uma versão de horário, aparece a mesma linha das imagens de clima, como **Esta imagem de Noite**, com **Refazer imagem**.

No seletor **Planos de fundo**, as versões ficam agrupadas sob a imagem original, e o cartão da imagem mostra quantas versões existem. Pressione **Versões** ao lado da contagem de fundos para mostrar cada versão em seu próprio cartão.

## Verificar cada resposta com um modelo de decisão

O Illustrator normalmente só examina a cena no intervalo de execução dele, então um novo lugar pode esperar algumas respostas pelo plano de fundo. Um [modelo de decisão](../connections/decision-models.md), um modelo pequeno de sim ou não, pode verificar cada resposta.

Antes de começar: escolha um modelo de decisão em **Conexões** e ative **Gerar planos de fundo de cena**, **Versões climáticas dos planos de fundo**, **Versões de fundos por hora do dia** ou qualquer combinação.

1. Abra **Configurações do chat → Agentes → Illustrator**.
2. Em **Verificações do modelo de decisão**, escolha uma verificação, como **A cena mudou para um novo lugar**, **O clima mudou** ou **A hora do dia mudou**, ou todas as ativadas, como **Novo local, mudanças de clima e horário**. Só aparecem verificações de configurações ativadas. O padrão é **Desativado**.

Depois de cada resposta:

- A verificação de novo lugar pergunta se a última mensagem move a cena para um novo lugar. Com um sim, Marinara define um plano de fundo para o novo lugar e reutiliza um que você já tem quando possível. O modelo de prompt só escreve um prompt para um novo plano de fundo depois de um sim.
- A verificação de clima pergunta se o clima muda na última mensagem. Um sim mostra ou pinta a versão de clima do plano de fundo atual. Sem um clima no World State, o modelo de decisão também escolhe o tipo de clima.
- A verificação de hora pergunta se a hora do dia muda na última mensagem. Um sim mostra ou pinta a versão de horário do fundo atual. Sem hora de World State, o modelo de decisão também escolhe amanhecer, dia, pôr do sol ou noite.
- As verificações apenas acrescentam momentos em que Marinara age. A execução programada do Illustrator e as mudanças de local do World State continuam funcionando como antes.
- Sem resposta (sem modelo, por tempo limite esgotado ou por erro), a verificação é ignorada.

Se não funcionou: sem um modelo de decisão escolhido, a lista fica desativada e indica onde escolher um.

## Gerar um plano de fundo na mão

Clique em **Background** na seção **Gallery** de **Chat settings** para criar um plano de fundo a partir da cena atual. É preciso ter o agente **Illustrator** instalado (sem precisar adicioná-lo ao chat) e uma conta de imagem. A nova imagem é adicionada à biblioteca de planos de fundo e aplicada à cena. Para os passos e o que fazer se falhar, veja [Gerar e aplicar um plano de fundo pela galeria](../media/scene-backgrounds.md#generating-and-applying-a-background-from-the-gallery).

## Criar você mesmo uma versão de clima ou hora do dia

Sua imagem mostra o quarto de dia, mas a história começa ali à noite e na chuva. Não precisa esperar pelo Illustrator:

1. Abra **Configurações do chat** pelo botão de controles deslizantes do chat e expanda **Plano de fundo**. O chat precisa ter um fundo selecionado.
2. Em **Criar uma versão deste fundo**, escolha **Clima** e **Hora do dia**. **Como foi pintado** mantém essa parte como está na imagem.
3. Clique em **Criar versão**.

A conta de imagens do Illustrator repinta a imagem a partir da original, inclusive uma imagem da galeria, e o chat mostra a nova versão. Ela é salva na biblioteca de fundos para a história usá-la depois sem criá-la de novo. Se essa versão já existir, ela aparece imediatamente. A conta de imagens precisa conseguir partir de uma imagem.

<a id="pin-a-background-to-a-place"></a>

## Fixar um plano de fundo para um local

Use isto quando um lugar da história deve ter sempre a mesma aparência: o quarto de John sempre mostra `john-bedroom`, e o seu próprio quarto sempre mostra `my-bedroom`. Quando a história chega a um lugar fixado, Marinara mostra a imagem desse lugar, mesmo que o agente Background tivesse escolhido outra.

1. Abra **Configurações do chat** pelo botão de controles deslizantes no chat e abra **Plano de fundo**.
2. Em **Lugares fixados**, clique em **Adicionar lugar**.
3. Clique na imagem vazia e escolha o plano de fundo. Digite o local do jeito que a história o escreve, como `John's bedroom`.
4. Opcional: abaixo dele, adicione outros nomes que a história pode usar, separados por vírgulas, como `John's room, the master bedroom`.

Mais rápido: enquanto a história está em um local e a imagem certa está aparecendo, clique em **Fixar esta imagem em "John's bedroom"**.

Como os lugares são diferenciados:

- O nome mais específico tem prioridade. `John's bedroom` e `{{user}}'s bedroom` nunca se misturam, e uma fixação simples de `bedroom` só vale para quartos que ninguém fixou.
- Um nome ainda corresponde com uma ou duas palavras entre os termos: "John's guest bedroom" corresponde a `John's bedroom`, a menos que outro lugar fixado tenha exatamente aquele nome.
- `{{user}}` é o nome da sua persona e `{{char}}` é qualquer personagem no chat, então `{{user}}'s bedroom` corresponde a "Alyssa's bedroom".
- "My" e "our" se referem a quem escreveu a mensagem. Quando a resposta de John diz que a história está em "my bedroom", esse é o quarto de John; "your bedroom" na resposta dele é o seu. Na sua própria mensagem, "your bedroom" é o quarto do personagem quando o chat tem só um personagem.
- Maiúsculas, minúsculas, acentos e apóstrofos não importam. Os nomes correspondem a palavras inteiras: `John` nunca corresponde a "Johnson".
- Com **World Maps**, escolha o local na lista **Lugar do World Maps**. Um prédio fixado também abrange os cômodos dele que não têm uma fixação própria.

O que acontece:

- Marinara troca para a imagem fixada uma vez, quando a história chega ao lugar. Se você escolher outro plano de fundo na mão depois disso, a sua escolha permanece até a história seguir para outro lugar.
- Em um lugar fixado, o agente Background não pode trocar a imagem, e Illustrator não pinta um plano de fundo novo para ele.
- É preciso ter o local do agente **World State** (ou do World Maps). O fim da lista mostra onde a história está agora, e **Aqui** marca o lugar fixado em uso. Os lugares fixados funcionam em chats de Roleplay.

Se não funcionar: confira se **A história está em** abaixo da lista mostra o lugar e se um dos nomes do lugar fixado aparece ali.

### Planos de fundo que acompanham um personagem

Uma imagem na **Galeria** de um personagem (ou de uma persona) marcada como plano de fundo aparece em todos os chats em que esse personagem está, sem precisar fixar lugares em cada chat.

1. Abra a **Galeria** do personagem, clique no botão de tags de uma imagem e escolha **Usar como plano de fundo**.
2. Digite os locais que ela mostra, separados por vírgulas, como `{{char}}'s bedroom, {{char}}'s room`. Na galeria de um personagem, `{{char}}` é esse personagem; na de uma persona, `{{user}}` é essa persona. Deixe o campo vazio se a imagem não representar um local específico.

Os planos de fundo da galeria que indicam lugares funcionam como lugares fixados em todos os chats com aquele personagem e aparecem em **Lugares fixados**, em **Configurações do chat → Plano de fundo**. Se um lugar fixado no chat e uma imagem da galeria usam o mesmo nome de lugar, a fixação do chat tem prioridade.

## A biblioteca e o desfoque

O agente Background escolhe imagens da biblioteca de planos de fundo. Para importar, marcar, renomear ou excluir imagens, ajustar o controle deslizante **Background blur** ou escolher o plano de fundo padrão para novos chats de Roleplay, veja [Planos de fundo do chat](../appearance/chat-backgrounds.md).

## Guias relacionados

- [Planos de fundo do chat](../appearance/chat-backgrounds.md): a biblioteca de imagens enviadas e os controles de aparência.
- [Planos de fundo de cena](../media/scene-backgrounds.md): arte de cena feita por IA a partir da galeria.
- [Roleplay mode: primeiros passos](getting-started.md): o palco do Roleplay, os sprites e o HUD.
