# Advanced memory recall

O Advanced memory recall é um modo opcional que gerencia em conjunto a janela do histórico atual, os resumos de continuidade e os trechos antigos. Ele divide o chat em cenas, resume cada cena encerrada e recupera as cenas e as mensagens exatas que importam para cada resposta. Ele funciona sem o botão liga/desliga Agents e não precisa de nenhum agente baixado. Ele funciona em Roleplay e Game mode. Para os recursos de memória mais simples, veja [Memory recall e resumos do chat](memory.md).

## Ativar o Advanced memory recall

1. Abra **Chat settings → Memory recall** (Configurações do chat → Recuperação de memórias).
2. Ative **Advanced memory recall** (recuperação avançada de memórias). Você também pode ativar **Automatic context and memory handling** (gerenciamento automático de contexto e memória), abaixo de Agents, no assistente de configuração de Roleplay.
3. Defina **Maximum allowed context before compression (tokens)** (contexto máximo permitido antes da compressão: tokens) dentro da janela de contexto do seu modelo.
4. Defina **Summary and recall budget (tokens)** (orçamento de resumos e recuperação: tokens) dentro desse teto.
5. Opcional: escolha um **Helper model** (modelo auxiliar).

Em um chat que já tem histórico, clique primeiro em **Prepare existing history** (preparar histórico existente); veja abaixo. As configurações e o progresso aparecem no assistente e no painel lateral **Chat settings**, no computador e no celular. O visualizador do arquivo fica no painel lateral.

## Configurações

| Configuração | Padrão | O que ela faz |
| --- | --- | --- |
| **Maximum allowed context before compression (tokens)** | 65.000 | Quando o prompt de saída alcança esse tamanho, o contexto mais antigo é cortado e resumido para a recuperação. |
| **Summary and recall budget (tokens)** | 6.500 | Quanto do contexto vai para as memórias. O recomendado é pelo menos 10% do máximo. |
| **Helper model** | Conta dos agentes, depois a conta do chat | Toma as decisões de cena e escreve os resumos e a continuidade. |
| **Maximum recalled scenes** (máximo de cenas recuperadas) | 3 | Limite máximo de cenas recuperadas por resposta. 0 desativa a recuperação opcional de cenas. |
| **Moving context** (contexto móvel) | 3 a 5 mensagens | Mensagens em cada trecho recuperado. 0 nos dois dá resumos sem trechos. |
| **Standalone scene check interval (messages)** (intervalo da verificação de cena independente: mensagens) | 5 | Quantas mensagens novas passam entre uma verificação de cena e outra. |
| **Use decision model** (usar modelo de decisão) | Desativado | Deixa um modelo de decisão encontrar os finais de cena e escolher as memórias. |
| **Decide who sees new messages** (decidir quem vê as novas mensagens) | Desativado | Só em chats em grupo em que os personagens respondem um de cada vez. |
| **Character recollections** (recordações dos personagens) | Desativado | Dá a cada personagem a própria memória de uma cena. |

O orçamento padrão é 10% do máximo padrão. Mudar o máximo depois não o altera. O teto cobre todo o prompt de saída estimado: instruções, mensagens, contexto recuperado, ferramentas e anexos. Tokens de resposta e margem de segurança são contados à parte. É uma estimativa, não um tokenizador exato nem um limite de cobrança.

Todas as chamadas de resumo de memória usam **Chat summary → Maximum output size** (Resumo do chat → Tamanho máximo da saída), com pelo menos 8.196 tokens de saída para dar espaço ao raciocínio.

<a id="prepare-existing-history"></a>

## Preparar o histórico existente

1. Clique em **Prepare existing history**. Os modelos resolvidos aparecem antes de começar.
2. Espere. Ele percorre o histórico antigo em lotes e mostra a etapa atual.
3. Use **Pause processing** (pausar o processamento) para parar. O trabalho concluído é mantido. Use **Resume processing** (retomar o processamento) para continuar, mesmo depois de fechar o painel lateral, reiniciar o servidor ou atualizar o aplicativo.

Uma chamada ao modelo que falha mantém a memória válida anterior e mostra um erro para tentar de novo. Não redefina a memória depois de uma falha: **Resume processing** reutiliza os resumos concluídos. A última cena em andamento continua aberta e é resumida quando termina.

Se o histórico recuperado mudar uma cena coberta por uma correção manual, desative essa memória para manter o texto dela como referência, ou exclua-a, e depois prepare de novo. **Fix** (corrigir) pula essa cena e a coloca na lista, em vez de parar.

Uma ramificação criada a partir de um chat preparado, por exemplo com **Branch from here** (ramificar a partir daqui), mantém o Advanced memory. Se você criar uma ramificação dentro de uma cena, a ramificação reabre essa cena. O resumo antigo é removido, e um novo é escrito quando a cena termina. Um chat de Roleplay importado de um arquivo **JSONL** do Marinara com o chat inteiro também mantém o Advanced memory. Os outros chats importados são preparados normalmente. Veja [Exportar e importar chats](../chats/export-import.md).

Excluir mensagens em um chat de Roleplay atualiza o Advanced memory do mesmo jeito, sem chamada ao modelo, quer as mensagens vão para a aba **Trash** (lixeira) ou não:

- Uma cena cujas mensagens são todas excluídas perde o resumo e qualquer outra memória ligada a ela.
- Excluir as últimas mensagens do chat dentro de uma cena encerrada reabre essa cena, mesmo que ela já tenha perdido mensagens em uma exclusão anterior. O resumo antigo dela é descartado, e um novo é escrito quando ela termina. Cenas anteriores mantêm os seus resumos.
- Uma cena que perde parte das suas mensagens enquanto mensagens posteriores permanecem mantém o resumo e aparece como um problema de memória. Veja [Corrigir problemas de memória](#fixing-memory-problems).

Restaurar mensagens da aba **Trash** não traz de volta as memórias que a exclusão removeu. Mensagens restauradas no fim do chat entram na cena em andamento e são processadas como mensagens novas. Uma mensagem restaurada antes no chat não é verificada de novo para mudança de cena. Se uma cena manteve memórias enquanto algumas das suas mensagens estavam excluídas, essas memórias podem ser usadas de novo assim que todas essas mensagens forem restauradas.

<a id="fixing-memory-problems"></a>

## Corrigir problemas de memória

Quando algo na memória de um chat está quebrado, um pontinho fixo na sua cor de destaque aparece no botão **Chat settings**, e um aviso informa quantas cenas têm problemas. Cada conjunto de problemas é anunciado uma vez, e o pontinho continua lá até que eles sejam resolvidos. Em **Chat settings → Memory recall**, os problemas aparecem listados acima das configurações. **Access memories for this chat** (acessar memórias deste chat) mostra o mesmo pontinho.

Pressione **Fix**, no aviso ou na lista, para consertar todas as cenas sinalizadas de uma só vez. Ele usa o **Helper model**. **Pause processing** (pausar o processamento) o interrompe e **Resume processing** (retomar o processamento) continua. Fix:

- pergunta de novo ao auxiliar quem estava nas cenas marcadas com **Check who was there** (conferir quem estava lá). Se ele ainda não souber dizer, nenhum personagem ganha acesso, e Fix lista a cena para você;
- verifica quem estava nas cenas antigas salvas antes de existir a verificação de participantes;
- escreve novos resumos para cenas cujas mensagens, mensagens ocultas, nomes de personagens ou resumos de apoio mudaram, e para cenas encerradas sem resumo. Resumos que você excluiu continuam excluídos;
- retoma o trabalho de memória que parou com um erro.

Fix nunca reescreve um resumo que você editou à mão. Ele coloca esses resumos em **need your review** (precisam da sua revisão) e continua. Ele não pode mudar configurações por você, como o intervalo de conhecimento de um personagem ou uma conexão de decisão que funcione.

Quando termina, Fix mostra "Advanced memory fixed N scenes" e os números das cenas que precisam de revisão. Selecione um número para abrir essa cena em **Access memories for this chat**. Se o painel Chat settings estava fechado, um aviso com **Show** (mostrar) leva você até lá. O próximo Fix não volta a perguntar sobre uma cena que ele não conseguiu decidir, então salve você mesmo o acesso dos personagens a ela.

## Reanalisar as cenas

Se alguma mudança de cena passou despercebida, por exemplo quando uma cena nunca terminou, use **Re-scan scenes** (reanalisar as cenas) em **Chat settings → Memory recall**.

1. Informe o número da primeira e da última mensagem a verificar. Os campos começam preenchidos com os números das mensagens da cena em andamento.
2. Pressione **Re-scan** (reanalisar).

Advanced memory volta a procurar as mudanças de cena nessas mensagens e resume as cenas que mudaram. Ele usa o modelo de decisão quando **Use decision model** está ativado e, caso contrário, o modelo auxiliar. As cenas fora do intervalo mantêm os limites e os resumos. Se um resumo que você editou fosse mudar, a reanálise é interrompida e indica essa cena.

<a id="optional-decision-model"></a>

## Modelo de decisão opcional

Um modelo de decisão é um modelo pequeno que responde a perguntas de sim ou não. Ele vem desativado por padrão e é salvo para cada chat.

1. Ative **Use decision model** no Advanced memory.
2. Escolha um modelo em **Memory decision model** (modelo de decisão para memória). A lista traz os modelos de decisão embutidos que podem responder e as suas contas de decisão salvas. Um modelo embutido parado é iniciado quando necessário. Veja [Modelos de decisão](../connections/decision-models.md).

Essa escolha é independente do padrão global de decisão.

O modelo encontra os limites de cena durante a preparação do histórico e a verificação das cenas em andamento. Antes de uma nova resposta, ele escolhe as memórias em duas etapas. Veja [Como funciona a recuperação por decisão](#how-decision-recall-works) para os detalhes.

As contas hospedadas recebem o texto recente da conversa e os resumos ou mensagens pré-selecionados que estão sendo avaliados, e podem cobrar por várias requisições por resposta. A recuperação filtra o acesso dos personagens antes de enviar os candidatos.

<a id="deciding-who-sees-new-messages"></a>

## Decidir quem vê as novas mensagens

Em um chat em grupo de Roleplay em que os personagens respondem um de cada vez, Advanced memory pode decidir quais personagens veem cada nova mensagem. Assim você não precisa ocultar cada fala de um personagem que saiu da cena. Chats em grupo mesclados e chats com um só personagem não oferecem essa opção.

1. Ative **Decide who sees new messages** no Advanced memory.

Cada nova mensagem, sua ou de um personagem, fica oculta para os personagens que não estão na cena. Ela usa o mesmo **Hide from AI** (ocultar da IA) por personagem do botão da própria mensagem, então o marcador de olho riscado mostra quem não pode vê-la. A sua mensagem é decidida assim que você a envia. As mensagens anteriores são decididas antes de o próximo personagem responder.

- O **Narrator** (narrador) escolhido aqui e o **Narrator character** (personagem narrador) escolhido nas configurações de comandos de Roleplay veem todas as mensagens. O autor de uma mensagem sempre vê a própria mensagem. O destinatário de um sussurro que não está na cena ainda recebe o sussurro.
- Com **Use decision model** ativado, pergunta-se a esse modelo, para cada personagem, se ele claramente não pode ver nem ouvir a mensagem. Um personagem que nunca aparece na cena é tratado como estando em outro lugar. Caso contrário, quem decide é o **Helper model**. Uma mensagem só é ocultada quando o modelo tem certeza.
- O modelo lê as mensagens da cena atual até o momento e pelo menos as últimas mensagens anteriores a ela. Ele também recebe uma lista dos personagens que falaram desde o início da cena. Essa lista é só uma dica: um personagem que ouve em silêncio continua contando como presente.
- Se você mesmo mudar o **Hide from AI** de uma mensagem, ou usar `/hide` ou `/unhide`, a sua escolha permanece e Advanced memory nunca mais altera essa mensagem.
- Cada mensagem é decidida uma única vez. Se o modelo falhar ou esgotar o tempo limite, nada é ocultado e o erro vai para o log do servidor.

No Roleplay, com Advanced memory ativado, uma nova resposta de personagem pode mudar de cena ou de ponto de vista com uma linha de quebra, como `***`, `---` ou `* * *`. A resposta é então salva como mensagens separadas do mesmo personagem, uma para cada parte.

- Cada parte tem o próprio público. **Decide who sees new messages**, **Hide from AI** e os sussurros valem para cada parte.
- O autor continua vendo todas as partes. Se ele não deve ver uma parte, oculte-a dele você mesmo.
- A linha de quebra fica no topo da parte que vem depois dela. Uma quebra dentro de um bloco de código ou de um bloco HTML, como `<details>`, não conta.
- O raciocínio da resposta aparece na primeira parte. Ele não é enviado de volta ao modelo, mesmo com **Exclude past reasoning** (excluir o raciocínio anterior) desativado.
- As informações da mensagem, os trackers e os resultados dos agentes são anexados à última parte.
- Agentes de reescrita, como o Prose Guardian, reescrevem cada parte separadamente. Com **Hold message until rewrite** (segurar a mensagem até a reescrita) ativado, cada parte espera a própria reescrita. Se uma reescrita falhar, essa parte fica como foi escrita.
- A leitura automática em voz alta lê todas as partes, em ordem.
- Dar swipe ou regenerar uma parte gera uma nova versão só daquela mensagem. Em uma parte anterior, a nova versão mantém o texto antes da primeira quebra. Se você desativou Advanced memory ou apagou a parte seguinte, ela mantém a resposta inteira.
- Continue, Impersonate e os turnos do Game mode nunca dividem a resposta.

## Recordações dos personagens

Ative **Character recollections** para dar a cada personagem a própria memória de uma cena. A opção vem desativada por padrão.

- Cada personagem que estava em uma cena encerrada ganha uma memória curta, com cerca de 50 a 100 palavras, em primeira pessoa e com a voz dele. O card de cada personagem determina o que esse personagem percebe. O **Narrator**, a sua persona e os personagens que estavam em outro lugar não ganham nenhuma.
- O modelo só pode usar o que cada personagem poderia saber. Uma recordação que copia quatro palavras seguidas de algo que o personagem dela não poderia saber fica de fora. Se o modelo reformular um fato desse tipo, só as instruções do prompt protegem contra isso.

Como elas continuam corretas:

- Uma recordação só vale enquanto o personagem dela puder ler exatamente o que podia quando ela foi escrita. Se depois uma mensagem da cena for ocultada dele ou mostrada a ele, uma recordação gerada é escrita de novo. Uma que você editou fica fora dos prompts até você conferi-la e salvá-la de novo.
- As recordações de uma cena nova vêm da mesma requisição do resumo dela. Se um card de personagem for grande demais para isso, as recordações são solicitadas separadamente depois. Se um card de personagem ocupa mais da metade do espaço que o modelo auxiliar tem para a cena, esse personagem não ganha nenhuma recordação.
- Ativar a opção em um chat com cenas já resumidas acrescenta recordações uma cena de cada vez, e o progresso aparece como **Writing character recollections** (escrevendo recordações dos personagens). Os resumos das cenas nunca mudam. **Resume processing** tenta de novo as cenas que falharam.
- Se o modelo não escrever nada aproveitável, a cena guarda uma recordação vazia até que mude o resumo dela ou o texto que pode ser lido. Você pode escrever uma em **Access memories for this chat**.

Onde elas aparecem e quanto custam:

- As recordações só aparecem com cenas recuperadas, abaixo do resumo da cena e antes do trecho dela, uma linha por personagem. Em um chat em grupo em que os personagens respondem um de cada vez, cada personagem vê apenas a própria. Em uma resposta mesclada, aparece a recordação de cada personagem presente que se lembra da cena, com o nome dele.
- Elas entram na conta de **Summary and recall budget**. Primeiro vêm os resumos, depois as recordações e, por fim, os trechos. Quando o espaço acaba, os trechos são encurtados primeiro, depois recordações inteiras ficam de fora. Uma recordação nunca é encurtada.
- As recordações nunca vão para os **Chat summaries** e nunca decidem quais cenas são recuperadas.
- Depois que o resumo de uma cena muda, as recordações geradas dela são escritas de novo, para até três cenas depois de cada resposta, começando pelas mais recentes. **Prepare existing history**, **Re-scan scenes** e **Resume processing** refazem todas.

Editar e desativar:

- Em **Access memories for this chat**, abra uma cena para ler e editar cada recordação. Uma recordação editada recebe a marca **Manually edited** (editada manualmente) e nunca é substituída. **Delete** (excluir) a tira dos prompts para sempre, mas você pode digitar uma nova.
- Desativar a opção mantém as recordações salvas e as deixa fora dos prompts. Exportação, importação e ramificações incluem as recordações.

<a id="in-game-mode"></a>

## No Game mode

Os chats de Game mode ativam o Advanced memory recall em **Chat settings → Memory recall**, da mesma forma. Sem ele, uma sessão de Game envia todo o histórico a cada turno até o limite de contexto, então uma sessão longa custa muito mais tokens de entrada por turno. Com ele, o prompt fica abaixo de **Maximum allowed context before compression**. A cena atual é enviada como mensagens do histórico atual, e as cenas anteriores são enviadas como recapitulações e os momentos que a recuperação escolhe.

- **O Game Master lê todas as memórias.** Não há escolha de Narrator, intervalos de conhecimento, visibilidade automática de mensagens nem recordações dos personagens.
- **Posição.** As recapitulações e as cenas recuperadas entram depois do histórico, logo antes das instruções de turno do GM. As instruções e o histórico que vêm antes ficam iguais de um turno para o outro, então uma conexão com cache de prompt pode reutilizá-los. Quando uma cena termina, uma requisição não aproveita o cache.
- **Fonte.** As recapitulações se baseiam na história como você a vê: as suas edições de segmentos são aplicadas e as tags de comando do GM ficam de fora.
- **Sessões.** Uma sessão nova mantém as suas configurações, mas começa o próprio arquivo. O GM continua recebendo as recapitulações das sessões anteriores.
- **Modelo de decisão.** Opcional e desativado por padrão. Veja [Modelo de decisão opcional](#optional-decision-model). Ele acrescenta pequenas requisições a cada turno.
- **Custo.** O modelo auxiliar escreve uma recapitulação por cena e verifica se a cena mudou a cada poucos turnos. Essas requisições são pequenas em comparação com reenviar uma sessão longa.
- A prévia do prompt de um chat de Game ainda não mostra o Advanced memory. Use o inspetor do prompt final.

## Solução de problemas

| Problema | Solução |
| --- | --- |
| Uma cena está marcada com **Check who was there** | Pressione **Fix**, ou abra a cena em **Access memories for this chat** e use **Edit character access** (editar acesso dos personagens). |

Para problemas com o Memory recall e os resumos, veja [Memory recall e resumos do chat](memory.md#troubleshooting).

<a id="advanced-memory-reference"></a>

## Referência do Advanced memory

Detalhes de que a maioria dos leitores não precisa. As configurações acima funcionam sem que você leia isto.

### Como as cenas são detectadas e resumidas

- A detecção de cenas roda depois que a resposta principal de Roleplay é salva. Quando chega o número de mensagens novas do intervalo, o verificador recebe todas as mensagens desde a última verificação (até o dobro do intervalo), a mensagem em que a última verificação terminou, as instruções de cena e o formato de saída. Ele retorna a mensagem exata que encerra cada cena, ou nenhuma quando a cena continua. Contam as mensagens de personas e de personagens.
- Com o modo de decisão desativado, quando chega a hora de verificar uma cena, a verificação é incluída em uma chamada elegível de tracker de pós-processamento se a visibilidade e o orçamento de contexto permitirem. Caso contrário, o auxiliar faz uma chamada própria. Transições incertas deixam a cena aberta.
- Só um final detectado dispara a preparação, em segundo plano, do resumo e do índice de mensagens daquela cena. **Chat settings → Agent activity** (Configurações do chat → Atividade dos agentes) mostra o progresso como **Advanced recall** (recuperação avançada), mesmo com os agentes comuns desativados.
- Cada requisição de resumo de cena leva as instruções de resumo, as mensagens elegíveis da cena, as correções por intervalo aplicáveis e o formato de saída JSON. Cenas grandes demais para uma requisição são processadas em lotes salvos e depois combinadas. As recapitulações usam o prompt escolhido em **Summaries**, inclusive o padrão. Cada requisição de recapitulação também pede uma recapitulação histórica, sem seção de situação atual.
- A detecção inicial no histórico pode usar o modelo principal ou o auxiliar. Os resumos sempre usam o auxiliar.
- Cada resumo também registra quem participou. Um nome de participante diferente do card, como "Kaito" para **Kaito Nakamura**, é aceito quando corresponde a exatamente um personagem e não é o nome da sua persona. Nomes compartilhados, descrições como "Kaito's sister" e nomes com observações como "(mentioned)" não dão acesso. Quando o auxiliar não diz quem participou, a cena vai para todos os personagens e, em um chat em grupo, é marcada com **Check who was there**. Uma cena que lista só você continua restrita ao narrador. Cenas salvas antes de existir a verificação de participantes continuam restritas ao narrador até que **Fix** ou **Prepare existing history** as verifiquem. Cada resposta que encerra uma cena também verifica até três.
- Em um chat em grupo antigo em que os personagens respondem um de cada vez, confirme uma vez os intervalos de conhecimento que faltam. A primeira fala de um personagem não prova que ele sabia de tudo o que aconteceu antes. Escolha um personagem real como **Narrator** apenas se ele precisar ignorar os limites de participação. O **Hide from AI** global só remove um turno da transcrição atual. Advanced memory continua analisando, resumindo e indexando esse turno. Os marcadores de início também encurtam a transcrição atual.

### A janela atual e o orçamento

- A prioridade no prompt é: constantes (resumos sempre ativos), depois os resumos das cenas selecionadas, depois as recordações dos personagens, depois os trechos de mensagens. As constantes têm como meta no máximo 70% do orçamento. A memória total pode usar até 2.000 tokens extras quando necessário, dentro do teto de contexto. As mensagens atuais não contam para a parcela das constantes.
- Quando o prompt de saída alcança o teto, a janela atual recomeça no início da cena mais recente para todos os personagens e depois volta a crescer. As requisições que vêm depois de uma chamada de função ou de uma rolagem não contam. O corte aparece em **Mark as new start** (marcar como novo início) com **All** (todos) selecionado. Desmarque All para desfazê-lo. As marcas de início pessoais continuam valendo. Se uma cena não encerrada ou uma constante grande demais não couber, a requisição usa trechos de origem marcados e mantém as mensagens mais recentes. Resumos e mensagens salvos nunca são sobrescritos.
- A geração principal lê a memória salva imediatamente. Ela nunca espera uma tarefa de continuidade.
- Depois da resposta principal, Advanced memory acrescenta **Chat summaries** para as mensagens arquivadas que nenhum resumo cobre ainda. Em um chat em grupo em que os personagens respondem um de cada vez, todos que leram uma cena compartilham um único resumo dela.
- Quando os resumos ativos que um personagem lê passam de 70% do orçamento, **Updating continuity** (atualizando a continuidade) os combina em um único resumo com cerca da metade do tamanho deles, depois da resposta, usando o auxiliar. A resposta nunca espera. Um resumo que ainda cobre mensagens atuais espera até que elas saiam da janela atual. Se o resumo combinado ainda passar da parcela, a próxima atualização o reduz à metade outra vez.
- Cada requisição contém apenas o seu **Combine prompt** (prompt de combinação), uma linha que pede cerca da metade do tamanho, e o texto do resumo. Quando o texto tem macros como `{{user}}`, essa linha também pede que elas sejam mantidas como foram escritas. Um texto longo demais para uma única requisição é enviado em partes, e cada parte é reduzida à metade. A resposta do auxiliar pode ter o tamanho do texto mais 1.024 tokens, até 8.196 tokens ou até **Chat summary → Maximum output size**, se esse valor for maior.
- Resumos que personagens diferentes leem são combinados em um só, inclusive os que você escreveu. As partes privadas continuam nas seções `{{#if char == "Name"}}…{{/if}}`, para exatamente os personagens que as conheciam. O texto que cada grupo de personagens lê é encurtado em uma requisição própria, sem a condição dele, e volta para dentro dessa mesma condição. Os grupos seguem a ordem em que cada um aparece pela primeira vez. Uma parte com menos de 64 tokens fica como está, sem nenhuma requisição. Resumos que usam outras macros ficam como estão. Se só eles já preenchem a parcela de um personagem, encurte-os à mão ou aumente o orçamento. As entradas substituídas ficam inativas, então você pode reativá-las.
- Se a resposta do auxiliar for cortada ao atingir o limite, vier vazia, não for mais curta ou acrescentar uma macro, ou se o resultado mudar quem pode ler uma parte, os resumos ficam como estão e a atualização termina mesmo assim. Os mesmos resumos não são enviados de novo até que um deles mude, ou até que você mude o modelo auxiliar ou o **Combine prompt**. **Resume processing** tenta de novo uma atualização que parou com um erro.
- O prompt de um personagem só mostra o intervalo de mensagens e as datas de um resumo a partir das mensagens que esse personagem pode ver. O Narrator, quando responde sozinho, lê todas as partes uma única vez.

### O que a recuperação retorna

- Uma única seção **Recalled scenes** (cenas recuperadas) contém cada resumo seguido do trecho dele, se houver, sob um único cabeçalho de intervalo. O bloco informa o intervalo atual do histórico e o número da última mensagem do usuário, para que os acontecimentos passados não sejam confundidos com o turno atual.
- Uma cena só é recuperada quando todas as mensagens de origem dela estão fora do histórico atual enviado. **Chat summaries** por intervalo são omitidos enquanto qualquer mensagem coberta estiver no histórico atual. Eles continuam salvos e ativos. Constantes elegíveis têm prioridade sobre a recuperação opcional. Todos os resumos selecionados reservam espaço antes de qualquer trecho.
- Anexos de ilustração e legendas de imagens são omitidos do texto recuperado e das novas entradas de resumo. Anexos de texto legíveis permanecem.
- Com o modo de decisão desativado, a recuperação lê as memórias preparadas. O embedding da consulta tem um tempo limite curto, com a correspondência de texto como alternativa. A correspondência de texto dá mais peso aos termos distintos das suas mensagens desde a última vez que o personagem que responde falou. Um nome que elas mencionam conta mais. Os nomes dos personagens que respondem e o da sua persona não contam, nem um nome que aparece na maioria das memórias. Ela não acrescenta nenhuma chamada ao modelo.
- A recuperação só roda na geração principal de Roleplay. Chamadas de agentes, reexecuções manuais de agentes e execuções de teste não a acionam nem a recebem.
- Os swipes reutilizam a primeira memória compatível salva daquela resposta. Um swipe faz uma nova recuperação quando uma cena anterior que o personagem dele podia recuperar foi salva, editada, ativada ou desativada desde então. Continuar uma resposta recupera as memórias de novo, a partir das mesmas mensagens às quais a resposta respondeu. Mudanças no histórico, nas configurações de acesso, nos resumos ou nas memórias invalidam os instantâneos salvos.
- Editar, dar swipe, ocultar ou excluir mensagens de origem faz a memória afetada ser verificada de novo antes do uso. A regeneração histórica só usa fontes anteriores à mensagem alvo.
- O recibo de memória mostra o tamanho estimado do contexto, o limite escolhido e as fontes recuperadas. Quando nada foi recuperado, ele informa se não havia cenas anteriores, se não sobrou espaço ou se nada era relevante. A prévia do prompt usa a memória preparada e não inicia chamadas ao modelo. O inspetor do prompt final mostra o que foi para o modelo.
- Quando uma cena recuperada não tem trecho, o recibo diz o motivo: não sobrou espaço depois dos resumos ou nenhuma das mensagens dela pode ser citada.

### Access memories for this chat

Abra essa janela para buscar resumos de cena numerados, ver os períodos e os públicos deles, editar **Summary text** (texto do resumo) ou ler as mensagens originais com **Inspect source messages** (inspecionar mensagens de origem). Você pode desativar registros, usar **Reindex** (reindexar), exportar e importar, ou usar **Delete all memories** (excluir todas as memórias) para reiniciar a preparação mantendo o chat e as configurações. As correções de resumos manuais são mantidas e invalidam a continuidade que depende deles. **Delete summary** (excluir resumo), no final de um resumo, o remove depois que você confirma o resumo e o público. Também funciona para entradas antigas de **Continuity** (continuidade) e **Ongoing scene** (cena em andamento). A preparação de rotina não recria as recapitulações excluídas.

Para manter uma cena fora da recuperação, desative o registro de memória dela. A ocultação específica por personagem continua controlando quem pode acessá-la. A ocultação global não a remove do arquivo.

### Quem pode ler uma cena

- Um personagem presente em parte de uma cena compartilha o acesso à memória dela, mesmo quando algumas mensagens estão ocultas para ele. Uma cena sem mensagens de origem acessíveis fica indisponível. Mencionar um personagem ausente não o torna participante.
- As novas recapitulações marcam a visibilidade das mensagens, descrevem os eventos compartilhados em texto simples e usam `{{#if character == "Name"}}…{{/if}}` para as partes privadas. Se a visibilidade ou o personagem para quem uma recapitulação foi escrita mudar, a recapitulação antiga fica indisponível para leitores com acesso parcial até você preparar essa cena de novo (**Fix** faz isso em todas essas cenas) ou revisar e salvar as condições privadas dela. Um personagem que entra depois não conta, a menos que só parte da cena esteja visível para ele. Recapitulações antigas precisam de um **Fix** depois que um personagem entra. Leitores com acesso a todas as mensagens de origem ainda podem recuperá-la. O texto corrigido manualmente nunca é reescrito silenciosamente.
- As datas da cena são compartilhadas por todos os participantes atribuídos. Os trechos originais nunca incluem mensagens ocultas para o personagem nem sussurros. Um resumo com partes só para alguns personagens ainda recebe um trecho, que cita apenas o que aquele personagem viu. Para manter uma mensagem fora da memória de um personagem, oculte-a dele.
- Em um chat em grupo mesclado, a recuperação inclui o que pelo menos um personagem lembra. Uma cena ou parte privada que nem todos os personagens conhecem é marcada, por exemplo "known only to Kaito". Um trecho cita apenas as mensagens que todos os personagens que lembram a cena viram. Memórias que nenhum personagem lembra, como cenas restritas ao narrador, ficam de fora. Em chats em grupo em que os personagens respondem um de cada vez, cada personagem recupera apenas as próprias.

<a id="how-decision-recall-works"></a>

### Como funciona a recuperação por decisão

- A recuperação normal primeiro pré-seleciona até 24 recapitulações de cena, ou o valor de **Maximum recalled scenes**, se for maior. A pré-seleção combina a correspondência de texto e os embeddings. Os embeddings comparam cada cena com até seis das suas mensagens desde a última vez que o personagem que responde falou. A primeira resposta usa a sua mensagem mais recente. Até que quase todas as cenas tenham embeddings, a pré-seleção usa a classificação da recuperação normal. A cena logo depois de cada uma das três melhores também é acrescentada à pré-seleção.
- Cada recapitulação que o modelo avalia começa com uma linha: o intervalo de mensagens, a data na história e quem falou. O modelo escolhe as cenas relevantes e depois avalia até 12 das mensagens originais de melhor correspondência de cada cena escolhida, para escolher o trecho dela. O trecho fica centrado na melhor correspondência, e as outras correspondências o estendem até **Maximum messages per excerpt** (máximo de mensagens por trecho).
- A cada nova mensagem, o modelo também verifica se a história passa para outro lugar ou outro momento, muda para personagens que estão em outro lugar ou vem depois de uma linha de quebra de cena. Ele vê as três mensagens anteriores e quem as escreveu. Limites incertos deixam a cena aberta. Uma decisão válida pode não selecionar nada.
- Limites de tempo: cada etapa recebe mais ou menos o que o modelo precisa por pergunta, vezes o número de perguntas, mais a metade disso, no mínimo 10 e no máximo 25 segundos. As duas etapas juntas recebem no máximo 40 segundos por resposta. Se um modelo não consegue responder a todas as perguntas dentro do limite, ele avalia menos cenas, começando pelas melhores correspondências. Cada requisição é curta, então as respostas que chegam antes do tempo limite ainda são usadas. Enquanto isso, a resposta mostra o texto provisório de sempre, **Thinking…** (pensando).
- Quando uma requisição falha, esgota o tempo limite ou é grande demais, só essas memórias recorrem à recuperação normal, depois das cenas que o modelo escolheu, e o recibo informa isso. Uma conexão ausente ou uma etapa sem nenhuma resposta recorre por completo à classificação da pré-seleção e à correspondência de texto. Decisões de cena indisponíveis recorrem à verificação de cena padrão.
- Os embeddings também são criados neste modo. Uma cena recém-resumida os recebe na hora. As cenas mais antigas e as criadas com outro modelo de embeddings os recebem depois das respostas, algumas de cada vez. **Reindex** cria todos de uma vez.
- **Peek prompt → Decision diagnostics → Advanced memory activity** (Peek prompt → diagnóstico de decisões → atividade do Advanced memory) mostra os resultados salvos da última recuperação e da última verificação de cena: modelo, tempo, pontuações, memórias ou inícios de cena selecionados, estado do mecanismo alternativo e o motivo de uma cena não ter trecho. Ele guarda até 128 resultados. Eles representam atividade passada, não previsões. Abrir o painel não executa as decisões de novo. Os swipes compatíveis reutilizam as seleções salvas. Uma continuação escolhe as memórias de novo.
- As contas de decisão hospedadas recebem lotes limitados pelo orçamento de contexto delas. Os modelos Open-Jev gerenciados usam o tempo medido por pergunta, e uma conta de decisão responde às perguntas de uma requisição todas juntas, então o tempo é contado uma vez por requisição.

<a id="preset-placement"></a>

### Posicionamento no preset

Os autores de presets podem posicionar estes marcadores de conteúdo com os controles de sempre de ordem das seções, nome, papel e grupo:

| Marcador | Conteúdo |
| --- | --- |
| `chat_summary` | Entradas constantes elegíveis dos Chat summaries. |
| `current_scene_summary` | Trechos de origem da parte mais antiga de uma cena em andamento. |
| `recalled_scenes` | Todos os resumos de cenas selecionados, cada um seguido do trecho dele. |

Cada um segue o formato **XML**, **Markdown** ou **None** do preset. Componentes vazios não emitem nada. O primeiro marcador ativado determina a posição. Componentes sem um marcador ativado aparecem uma vez antes do histórico, então presets antigos continuam funcionando. O seletor de presets oferece só **Recalled scenes**. Um marcador antigo `recalled_messages` é um alias, e um marcador `recalled_scenes` ativado tem prioridade. Esses marcadores ficam vazios com o Advanced memory desativado.

### Limites

A recuperação é seletiva, e os resumos podem perder nuances. Guarde as correções importantes na transcrição de origem ou no editor de resumos. Se os embeddings falharem, a recuperação limitada por texto e a continuidade válida continuam disponíveis. O arquivo nunca é inserido inteiro. Se as instruções ou um anexo não couberem no teto, reduza-os ou aumente o teto. Se a reserva de resposta não couber no contexto total do modelo, reduza o tamanho da saída ou escolha um modelo com contexto maior. Advanced memory para em vez de excluir instruções silenciosamente.

Enquanto o modo avançado está ativado, ele cuida de toda a recuperação, então o Standard Recall não insere uma segunda cópia. Ele também substitui, nesse chat, a programação normal de resumos automáticos de Roleplay. Desativá-lo restaura as configurações normais. Lorebooks existentes e agentes baixáveis mantêm as próprias regras de escopo.

## Guias relacionados

- [Memory recall e resumos do chat](memory.md)
- [Modelos de decisão](../connections/decision-models.md)
- [Editor de presets e gerenciador de prompts](../prompts/presets.md)
- [Roleplay mode: primeiros passos](../roleplay/getting-started.md)
- [Game mode: primeiros passos](../game/getting-started.md)
- [Solução de problemas do Marinara Engine](../TROUBLESHOOTING.md)
