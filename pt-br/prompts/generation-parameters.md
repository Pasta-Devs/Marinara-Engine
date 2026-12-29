# Parâmetros de geração

Os parâmetros de geração são as configurações que controlam como o modelo escreve cada resposta, como **Temperature** (temperatura) e **Max output tokens** (máximo de tokens na resposta). Os presets e os modelos fornecem os valores padrão, e a seção **Advanced parameters** (parâmetros avançados) de **Chat settings** (configurações do chat) os substitui em um chat. Os valores padrão funcionam bem para chat comum e para roleplay, então só mude essas configurações para resolver um problema específico.

## Onde encontrar

| O quê | Onde |
| --- | --- |
| Valores iniciais de um preset | **Presets**, abra um preset, aba **Parameters** (parâmetros) |
| Valores salvos em um modelo | **Connections** (Conexões), abra o modelo, seção **Default chat parameters** (parâmetros padrão de chat) |
| Substituições para um chat | **Chat settings**, seção **Advanced parameters** |

Os presets não definem limites de tokens de contexto nem de saída. Defina a janela de contexto em **Connections** e os limites de saída em **Connections** ou em **Advanced parameters**. Arquivos de preset antigos continuam carregando, mas os limites de tokens salvos neles são ignorados. O **Marinara's Universal Preset** integrado não fornece nenhum parâmetro de geração.

Para substituir os parâmetros em um chat:

1. Abra o chat.
2. Abra **Chat settings**.
3. Encontre **Advanced parameters** e clique para expandir.
4. Encontre o parâmetro, por exemplo **Temperature**, e digite um novo valor.
5. Confira o pequeno botão liga/desliga ao lado do nome dele. Se estiver desligado, ligue-o. Um parâmetro com o botão desligado não é enviado, então a sua mudança não faz nada. **Temperature** começa com o botão desligado (veja [O botão de envio](#the-send-switch)).

Você vê um aviso: "Change generation settings for this chat only. Leave these alone unless you know what they do." **Advanced parameters** está disponível nos chats de Conversation, Roleplay e Game.

## Cada parâmetro em linguagem simples

Cada parâmetro numérico tem uma caixa de valor e, exceto **Min P**, um botão de envio (veja abaixo).

| Parâmetro | O que faz | Faixa |
| --- | --- | --- |
| **Temperature** | Aleatoriedade. Mais baixo é mais focado e previsível. Mais alto é mais criativo. Perto de 1 é um meio-termo comum. | 0 a 2 |
| **Max output tokens** | A resposta mais longa que o modelo pode escrever em um turno. Tokens são pedacinhos de texto. Aumente se as respostas forem cortadas. | Sem limite máximo fixo |
| **Top P** | O modelo escolhe só entre as palavras mais prováveis cuja chance somada alcança esse valor. 1 considera tudo. | 0 a 1 |
| **Top K** | Limita o modelo às poucas palavras mais prováveis em cada etapa. 0 desliga esse limite. Muitos serviços ignoram essa configuração. | 0 a 500 |
| **Min P** | Deixa de fora palavras com probabilidade menor que esta proporção da probabilidade da palavra mais provável. 0 desativa. Enviado só ao modelo embutido e a servidores personalizados compatíveis com OpenAI, como llama.cpp e KoboldCpp. | 0 a 1 |
| **Frequency** | Penaliza mais as palavras quanto mais vezes elas já apareceram. Valores positivos reduzem palavras repetidas. | -2 a 2 |
| **Presence** | Penaliza as palavras que já apareceram, não importa quantas vezes. Valores positivos empurram para assuntos novos. | -2 a 2 |

**Frequency** e **Presence** são as penalidades de repetição.

**Reasoning effort** (esforço de raciocínio) informa a um modelo com raciocínio, que primeiro resolve o problema em etapas ocultas, quanto ele deve raciocinar antes de responder. As opções são **Off** (desativado), **Low**, **Medium**, **High**, **Extra high** e **Maximum**. O Gemini Helium também tem **Minimal**. Se o modelo não aceitar o seu nível, Marinara envia o mais próximo que ele aceita. Depois que você escolhe um modelo, os botões recebem o nome do nível que aquele modelo recebe, então **Maximum** pode aparecer como **Max**, **Extra high** ou **High**. OpenRouter, NanoGPT e Mistral informam os níveis de cada modelo na própria lista de modelos, e os botões seguem essa lista.

- Com o botão de envio ligado, **Off** pede ao serviço que desligue o raciocínio, quando se sabe que o modelo aceita isso. Alguns modelos não conseguem desligar o raciocínio e ainda podem devolver raciocínio. Escolha um modelo sem raciocínio quando o raciocínio não puder aparecer.
- Com o botão de envio desligado, nenhuma preferência de raciocínio é enviada, e o serviço usa o próprio padrão.

Alguns modelos sempre raciocinam, como Mistral 5, Kimi K3 e MiniMax M4. Eles não têm o botão **Off**, e Marinara envia **Low** se o valor salvo anteriormente era **Off**. Os valores de **Temperature** e **Top P** deles são fixos, então o painel não mostra nenhum dos dois. O MiniMax M4 raciocina em **Max** quando não recebe um nível.

**Verbosity** (verbosidade) define o tamanho e o nível de detalhe das respostas: **None**, **Low**, **Medium** ou **High**. Só alguns modelos usam essa configuração.

## Dicas de ajuste

Mude uma configuração de cada vez, para saber o que ajudou. São regras práticas, e os modelos variam.

| Problema | Tente |
| --- | --- |
| Respostas duras ou repetitivas | Aumente um pouco **Temperature**, para um valor entre 1,1 e 1,3. |
| Respostas caóticas ou fora do assunto | Reduza **Temperature**, para um valor entre 0,7 e 0,9. |
| Respostas cortadas | Aumente **Max output tokens**. |
| Um personagem repete sempre as mesmas construções | Aumente um pouco **Frequency** ou **Presence**, para um valor entre 0,3 e 0,6. |

Para ver quais parâmetros foram enviados em uma mensagem, use **Peek prompt**. Ele mostra o prompt montado, além do modelo, da temperatura, do máximo de tokens, do esforço de raciocínio e de outras informações.

<a id="the-send-switch"></a>

## O botão de envio

Todo parâmetro numérico, exceto **Min P**, além de **Reasoning effort** e **Verbosity**, tem um pequeno botão liga/desliga ao lado do nome. Ele não tem rótulo de texto. Passe o mouse sobre ele para ver "This parameter is sent to the model" ou "This parameter is not sent to the model."

- Ligado: Marinara inclui o parâmetro na requisição.
- Desligado: Marinara deixa o parâmetro de fora, e o serviço usa o próprio padrão. Isso é diferente de um valor como 0 ou 1, que ainda diz ao serviço o que usar. **Min P** não tem botão: 0 não envia nada, e qualquer valor maior é enviado aos serviços que o aceitam (veja a tabela acima).

Use o botão quando um serviço disser que duas configurações não podem ser usadas juntas (desligue uma delas), ou quando um erro disser que um parâmetro não é aceito (desligue-o) ou é obrigatório (ligue-o).

Na seção **Advanced parameters** de um chat, só **Max output tokens** e **Reasoning effort** são enviados por padrão.

## Valores padrão

Estes são os valores que o editor mostra, nem sempre o que é enviado. Sem um preset, a geração começa com 4096 tokens de saída antes das substituições do modelo e do chat. A linha **Effective** (valor efetivo) mostra o valor resolvido.

| Parâmetro | Valor inicial | Enviado por padrão |
| --- | --- | --- |
| Temperature | 1 | Não |
| Max output tokens | 4096 em Conversation, 8192 em Roleplay; sem substituição por Game | Sim |
| Top P | 1 | Não |
| Top K | 0 (desligado) | Não |
| Min P | 0 (desligado) | Não; um valor acima de 0 é enviado onde há suporte a Min P |
| Frequency | 0 | Não |
| Presence | 0 | Não |
| Reasoning effort | Maximum | Sim |
| Verbosity | High | Não |

Um valor continua aparecendo na caixa quando o botão de envio dele está desligado. Ele só é enviado depois que você liga o botão.

## Prefills e marcações de raciocínio

**Assistant prefill** (preenchimento inicial do assistente) é um texto opcional acrescentado no começo da resposta da IA. Deixe vazio, a menos que o modelo aceite esse recurso.

- Ele é a última coisa enviada, depois da sua mensagem e de todas as instruções que vêm depois dela.
- Se o chat terminar em uma resposta da IA e **Post-processing messages** (pós-processamento de mensagens) estiver em **Apply** (aplicar), o prefill é acrescentado ao fim dessa resposta.
- Alguns modelos recusam um prompt que termina nas palavras da própria IA, incluindo **Claude (Subscription)** com qualquer modelo. Para eles, Marinara acrescenta o prefill ao começo da última resposta da IA, então a nova resposta não começa com ele.
- Em um chat que ainda não tem resposta da IA, o prefill é enviado como a sua mensagem, no fim.

**Assistant reasoning prefill** (preenchimento inicial do raciocínio do assistente) é um texto oculto opcional acrescentado no começo do raciocínio da IA, antes da resposta visível. Use só com modelos que aceitam um prefill de raciocínio separado, como o Kimi K3. Ele pode ser usado junto com **Assistant prefill**.

**Thinking tags** (marcações de raciocínio) informam a Marinara como um modelo marca o raciocínio oculto em texto comum, para que ele possa esconder esse raciocínio atrás de **View model thoughts** (ver o raciocínio do modelo). Escreva um invólucro por linha, com um espaço no meio para o texto oculto. Invólucros comuns, como think, thinking, thought, barra vertical, channel e pares de colchetes, já são reconhecidos. Você só precisa disso para um invólucro fora do comum.

## Custom parameters

**Custom parameters** (parâmetros personalizados) permite acrescentar configurações brutas para as quais Marinara não tem campo. Digite um objeto JSON, e Marinara o mescla na requisição.

- Quando salvos como padrões de um modelo, eles são enviados em toda geração de texto que usa o modelo: Conversation, Roleplay, Game, Noodle, resumos, agentes e pacotes de agentes instalados. Isso inclui endpoints personalizados na sua própria máquina.
- Os Custom parameters por chat são acrescentados àquele chat e substituem as chaves iguais salvas no modelo.
- Uma chave errada pode fazer o serviço rejeitar a requisição. Use `true`, `false` e `null` em minúsculas. Deixe vazio, a não ser que o guia de um serviço peça para acrescentar uma chave.

## Service tier

**Service tier** (nível de serviço) só aparece quando a conta do chat usa OpenRouter ou NanoGPT. Ele escolhe como o serviço encaminha a sua requisição. **Default** (padrão) não envia nível nenhum. **Flex** pode sair mais barato e mais lento. **Priority** pode ser mais rápido e custar mais.

## Save as connection default

No fim de **Advanced parameters**, **Save as connection default** (salvar como padrão da conexão) salva os seus valores atuais no modelo. Os chats novos que usam aquele modelo começam com esses valores. O botão só aparece para um modelo normal e salvo. Ele fica escondido para o conjunto aleatório e para o modelo embutido.

**Reset to defaults** (restaurar os padrões) desfaz toda mudança feita neste chat e devolve o chat às configurações herdadas. Os botões de envio herdados seguem o modelo selecionado. Um botão de envio que você mesmo mudou continua como substituição do chat até você redefini-lo.

## Como os padrões se sobrepõem e se substituem

Marinara resolve cada parâmetro por esta lista. Os itens posteriores substituem os anteriores.

1. Os **Parameters** do preset, ou os padrões integrados quando nenhum preset é usado. A saída começa em 4096 tokens, porque os presets não podem definir limites de saída. Em Roleplay, o **Prompt preset override** (substituição do preset de prompt) de um modelo tem prioridade sobre o preset selecionado no chat.
2. Os **Default chat parameters** do modelo.
3. Os **Advanced parameters** deste chat.
4. Limites de saída. Game aplica o limite de saída conhecido do modelo, e **Max output tokens override** (substituição do máximo de tokens de saída) salvo no modelo limita as requisições em todos os modos. O contexto disponível pode reduzir ainda mais o orçamento.

A linha **Effective** ao lado de um parâmetro mostra o valor usado e de qual camada ele veio, por exemplo **Effective: 16384 · this chat**, ou **Effective: 4096 · output token cap** quando o limite salvo no modelo se aplica. Um botão de envio desligado mostra **not sent**. Os serviços ainda podem exigir parâmetros ou ajustar valores não aceitos. Custom parameters e o ajuste ao contexto podem mudar a requisição final. Redefinir os parâmetros do chat remove só a substituição deste chat (item 3). O valor passa então a vir dos **Default chat parameters** do modelo, se estiverem definidos, ou do preset. Os limites de saída (item 4) continuam valendo depois disso.

Nenhum modo acrescenta valores próprios por cima. Uma [cena](../roleplay/scenes.md) segue essas camadas como qualquer chat de Roleplay. Game usa os parâmetros salvos do modelo e do chat sem impor amostragem, raciocínio nem tamanho mínimo de saída.

## Alguns modelos ignoram alguns parâmetros

Nem todo modelo aceita todo parâmetro. Quando Marinara sabe que um modelo ignora ou rejeita uma configuração, ele a deixa fora da requisição e oculta seu controle. Isso é comum em modelos de raciocínio, que recusam configurações de amostragem como a temperatura. Por exemplo, os modelos Gemini 3 e Gemini 4 não aceitam **Temperature**, **Top P**, **Top K**, **Frequency** nem **Presence**.

Alguns serviços também bloqueiam uma configuração mesmo que o próprio modelo a aceite. O OpenRouter informa o que cada modelo aceita, e Marinara oculta o restante. Outros serviços só avisam ao recusar uma requisição. Quando a recusa menciona uma dessas configurações, Marinara envia a mensagem de novo sem ela para que a resposta chegue mesmo assim, e passa a omitir essa configuração para aquele serviço e modelo. Seu controle fica oculto como os demais. Marinara se lembra disso por 30 dias. Uma configuração que você adiciona em Custom parameters é sempre enviada exatamente como foi escrita.

Com um modelo de roteamento automático, que muda qual modelo responde a cada vez, os parâmetros podem se comportar de forma diferente de um turno para outro. Fixe um modelo para manter o comportamento estável.

<a id="parameters-for-agents"></a>

## Parâmetros para agentes

As chamadas dos agentes usam os **Default chat parameters** salvos no modelo em que eles rodam: o modelo do próprio agente, depois o modelo com a tarefa **Agents** (agentes) e depois o modelo do chat. Os seletores de envio dos parâmetros e os limites dos modelos valem como em uma resposta do chat. As regras abaixo explicam quando os agentes usam os **Advanced parameters** do chat.

No Roleplay, o **Reasoning effort** do chat e o seletor de envio desse parâmetro também se aplicam ao **Prompt model** do Illustrator. Ilustrações automáticas, comandos do narrador e ilustrações manuais usam a configuração do chat quando você a define. O modelo alternativo usa o próprio nível salvo, se tiver um.

- **Enviados aos agentes:** Temperature, Top P, Top K, Frequency, Presence, Reasoning effort, Verbosity, Service tier, Custom parameters, cabeçalhos personalizados e os parâmetros extras que você acrescenta em **Settings** (Configurações), depois **Advanced** (avançado), depois **Parameters** (como Top A ou uma seed). Um parâmetro com o botão de envio desligado não é enviado.
- **Não enviados aos agentes:** Max output tokens, sequências de parada, prefills, Thinking tags e outras configurações de formato do prompt. Cada agente mantém o próprio **Max output tokens**.
- **Temperature:** um agente usa a temperatura salva no modelo, ou 0,7 quando nenhuma está salva. Beholder sempre usa 0, e o escritor de prompts do Illustrator usa o próprio valor. Durante uma resposta do chat, os agentes no modelo do chat recebem a temperatura e os botões de envio que o chat resolveu. As novas tentativas usam os valores salvos do modelo.
- **Reasoning effort:** um nível que você escolhe, ou **Off**, vale para todo agente daquele modelo, se o modelo aceitar a configuração. **Use custom defaults for this model** (usar padrões personalizados para este modelo) faz Reasoning effort começar em **Maximum** na maioria dos serviços (**Default** no Codex), então os agentes pensam no nível mais alto, o que é mais lento e custa mais. Escolha um nível menor, ou desligue o botão de envio, para que eles pensem menos. Sem um nível salvo, os agentes que respondem em JSON pedem que o raciocínio seja desligado, e os outros mantêm o padrão do modelo. Gemini 4 Argon e Carbon não conseguem desligar o raciocínio, então no Google AI Studio e no Vertex os agentes deles enviam **Medium** no lugar, e os do Gemini 4 Hydrogen, do Gemini 4 Neon e do Gemini Helium enviam **High**.
- **Espaço extra para raciocínio:** quando o modelo tem um Reasoning effort salvo, ou é Gemini 4 Argon, Carbon, Hydrogen ou Neon, ou Gemini Helium, Marinara acrescenta espaço para raciocínio além do **Max output tokens** do agente, dentro do limite de saída salvo no modelo, do próprio limite dele e do contexto livre. Um endpoint personalizado recebe esse espaço mesmo quando não envia o nível.

Os pacotes de agentes instalados seguem os mesmos valores salvos. Um valor que o modelo salva e envia substitui o que o pacote pede, e o que fica sem definição mantém a configuração do próprio pacote. **Reasoning effort** ou **Max output tokens** desligados no modelo não são enviados, mesmo que o pacote peça. Temperature e Verbosity começam desligados, então o valor do próprio pacote se mantém.

O planejamento de uma cena e o resumo que **Encerrar a cena** escreve seguem os valores salvos do modelo do mesmo jeito. O planejamento mantém o próprio limite de 16384 tokens de saída, a menos que o modelo salve um maior, então um valor pequeno de **Máximo de tokens de saída** salvo no modelo não corta o plano no meio.

## Limites do histórico do chat

Estas configurações de **Advanced parameters** decidem quanto do histórico do chat cada prompt leva. Elas não são enviadas ao modelo como parâmetros.

### Limite de mensagens de contexto

**Limitar as mensagens de contexto** (também aparece como **Limite de mensagens de contexto**) envia só as últimas N mensagens em vez do chat inteiro. Vem desligado por padrão. Ao ligar, a contagem começa em 50, e você pode definir de 1 a 9999. Ao ativar essa opção, você também ativa **Remover mensagens antigas em blocos** com o valor 10, a menos que já tenha definido um tamanho de bloco, porque um limite que remove uma mensagem por resposta impede o cache de prompt de reutilizar o histórico. Um número menor reduz o custo e acelera as coisas, e a IA lembra menos.

Em um chat de Roleplay com **Advanced memory recall** (recuperação avançada de memória) ativado, esse limite não é usado. Advanced memory recall define quanto histórico é enviado com **Maximum allowed context before compression (tokens)** (contexto máximo permitido antes da compressão, em tokens). Para enviar menos, diminua essa configuração em **Chat settings → Memory recall**. Veja [Advanced memory recall](../agents/advanced-memory.md).

<a id="drop-old-messages-in-steps"></a>

### Remover mensagens antigas em blocos

**Remover mensagens antigas em blocos** vem desligado por padrão. Quando está ligado, Marinara remove mensagens antigas do prompt em grupos desse tamanho, em vez de uma por resposta. A contagem começa em 10, e você pode definir de 2 a 100.

Sem essa opção, um chat longo remove a mensagem mais antiga a cada resposta depois de atingir um limite. O início do histórico muda a cada turno, então o cache de prompt não consegue reutilizá-lo. Com um bloco de 10, o histórico mantém o mesmo início por cerca de dez mensagens novas e depois remove dez de uma vez. A maioria das respostas reutiliza o histórico em cache, e cerca de uma em cada dez respostas grava um novo cache. Para o restante do prompt, veja [Ordenar seções para o cache de prompt](presets.md#order-sections-for-prompt-caching).

Isso se aplica a todos os pontos em que mensagens antigas são cortadas:

- **Limitar as mensagens de contexto**.
- O tamanho do contexto da conexão, quando o prompt é longo demais para caber.
- **Max messages** no Chat history do preset.
- Mensagens resumidas, quando **Ocultar as mensagens resumidas** está ativado. Aqui, o bloco é o próprio resumo: as mensagens resumidas são removidas do Chat history apenas no turno em que um novo resumo é salvo, quando Past Events já muda de qualquer forma. Entre os resumos, o histórico mantém o mesmo ponto de início.

O custo: logo após a remoção de um bloco, a IA vê até essa quantidade a menos de mensagens antigas do que caberia. Um bloco maior que a metade de **Limitar as mensagens de contexto** conta como metade do limite, para que um bloco nunca deixe apenas poucas mensagens. A Recuperação avançada de memórias dimensiona o histórico por cenas, então essa configuração fica oculta enquanto ela está ativada.

Com resumos automáticos ocultando as mensagens resumidas, mantenha **Limitar as mensagens de contexto** igual ou acima desta soma: a **Cauda de mensagens recentes**, a contagem de **A cada** do resumo, duas mensagens para cada resposta em **Ler mensagens anteriores**, uma para a mensagem que está sendo respondida e o tamanho do bloco. Com uma cauda de 10, A cada 5, Ler mensagens anteriores 1 e um bloco de 10, o total é 28. Um limite menor remove mensagens entre os resumos, e cada remoção causa outra regravação do cache. Parâmetros avançados mostra esse número quando o limite fica abaixo dele.

Com **Recuperação de memórias** ativada, as mensagens são armazenadas para recuperação quando saem do limite. Com os blocos ativados, isso começa um bloco antes, para que uma mensagem removida antecipadamente por um bloco ainda possa ser recuperada.

### Exclude past reasoning

**Exclude past reasoning** (excluir o raciocínio anterior) vem ligado por padrão. Ele mantém o raciocínio salvo de turnos anteriores fora dos novos prompts. Deixe ligado, a não ser que você tenha um motivo claro para devolver o raciocínio antigo ao modelo.

Desligar essa opção mostra **Past reasoning blocks** (blocos de raciocínio anteriores). O padrão é 1, que mantém o bloco de raciocínio disponível mais recente. Um valor de 0 inclui todos os blocos disponíveis. Isso não exclui os pensamentos armazenados, e só o raciocínio que o modelo atual aceita pode ser reenviado.

## Image captioning

**Image captioning** (descrição automática de imagens) faz Marinara descrever em palavras cada imagem anexada, usando outro modelo, em vez de enviar a imagem. Use com modelos que não enxergam imagens. Vem desligado por padrão.

1. Em **Advanced parameters**, ligue **Image captioning**.
2. Escolha um modelo no menu suspenso **Captioning model** (modelo de descrição).
3. Se quiser, edite o **Prompt de descrição**, as instruções enviadas com cada imagem. O botão de redefinir, ou esvaziar a caixa, restaura o prompt de Leitura de imagens usado em todo o motor. O prompt fica salvo só neste chat, e **Salvar como padrão da conexão** não o copia.

A caixa também aparece quando o botão liga/desliga está desativado, mas há um modelo de **Leitura de imagens** definido na aba **Jobs** (tarefas) do painel **Conexões**: esse modelo então descreve as imagens deste chat sempre que o modelo do próprio chat não consegue vê-las.

<a id="what-the-reading-model-is-asked"></a>

### O que é perguntado ao modelo de leitura

No painel **Conexões**, abra a aba **Jobs** (tarefas) e depois clique no ícone de controles deslizantes ao lado de **Leitura de imagens** (ou escolha **Configurações de leitura de imagens** abaixo da lista de modelos em **Modelo para Leitura de imagens**). Estas configurações valem para todos os chats:

- **Instruções**: o prompt de sistema enviado com cada imagem. O **Prompt de descrição** do próprio chat o substitui.
- **Requisição**: a mensagem enviada com cada imagem. `{{filename}}` vira o nome do arquivo da imagem.
- **Tamanho da resposta (tokens)**: 700 por padrão. Um modelo de raciocínio gasta parte disso pensando, então dê mais espaço a ele (ou desative o raciocínio) se as descrições voltarem vazias ou cortadas. Um limite de **Máximo de tokens de saída** no modelo continua valendo.
- **Temperatura**: 0,2 por padrão.

**Instruções** e **Requisição** têm um botão de redefinir que restaura o texto integrado. Esvazie **Tamanho da resposta** ou **Temperatura** para voltar a usar o valor integrado. Se um modelo local descreve bem uma imagem quando você pergunta diretamente, mas não pelo Marinara, copie o prompt de sistema e a pergunta que você usa diretamente para **Instruções** e **Requisição**. O raciocínio do modelo dentro do texto (`<think>…</think>`) é removido da descrição.

Se não funcionou: quando a descrição falha, porque o modelo usado nas descrições está com defeito, foi excluído ou não devolve nada, a resposta é interrompida com o erro **Image captioning failed** (falha na descrição da imagem). Marinara não envia a imagem no lugar. Corrija ou troque o modelo de descrição, ou desligue **Image captioning**.

## Guias relacionados

- [Editor de presets e gerenciador de prompts](presets.md)
- [Peek prompt: veja o que a IA recebeu](../chats/peek-prompt.md)
- [Conectando a um provedor de IA](../connections/connecting-to-a-provider.md)
