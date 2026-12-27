# Agendas de personagens e mensagens autônomas

Mensagens autônomas são mensagens que um personagem envia primeiro, depois que você fica um tempo em silêncio. Uma agenda é o plano semanal de um personagem, que o faz parecer acordado, ocupado ou dormindo em horários diferentes. Os dois funcionam só no Conversation Mode.

As agendas são opcionais. Com as agendas desativadas, os personagens ainda entram em contato conforme a sua loquacidade (a frequência com que um personagem começa uma conversa) e a sua presença.

Se você só quer uma agenda, vá para [Ative as agendas](#turn-on-schedules).

## Ative as mensagens autônomas

Antes de começar: abra um chat de Conversation. Os chats novos começam com isso ativado (veja [Conversation Mode: primeiros passos](getting-started.md)).

1. Abra **Chat Settings** no chat.
2. Encontre a seção **Autonomous Messaging**.
3. Ative **Autonomous Messages**.

Se não funcionou: os personagens ficam em silêncio enquanto a sua presença é **Do Not Disturb** (veja [O seu status de presença](getting-started.md#your-presence-status)).

### Defina o limite de check-ins

Em **Chat Settings → Autonomous Messaging**, **Chat Check-In Cap** limita quantos check-ins os personagens podem enviar por dia neste chat.

- **Default chat ceiling (talkativeness-based)** define o limite a partir da loquacidade de cada personagem (tabela abaixo).
- **Numeric value** mostra um campo numérico. Digite qualquer número inteiro igual ou maior que 1. Números altos podem significar muitas requisições ao modelo e muitas notificações.

Um personagem também pode ter o seu próprio **Daily safety limit** (definido na agenda dele). O limite de um personagem funciona assim:

- Limite do chat em **Numeric value** e um **Daily safety limit** definido: vale o número menor.
- Só um dos dois definido: vale esse número, mesmo que seja maior que o número da loquacidade abaixo.
- Nenhum dos dois definido: o número vem da loquacidade do personagem.

| Loquacidade do personagem | Check-ins por dia |
| --- | --- |
| 80 ou mais | 8 |
| 60 a 79 | 6 |
| 40 a 59 | 5 |
| 20 a 39 | 3 |
| abaixo de 20 | 2 |

<a id="turn-on-schedules"></a>

## Ative as agendas

Antes de começar: ative **Autonomous Messages**.

1. Em **Chat Settings → Autonomous Messaging**, ative **Schedules**. (No assistente de novo chat, a mesma opção se chama **Generate Schedules**.) As agendas que já existem aparecem na hora.
2. Escolha o seu fuso horário no campo abaixo dela.
3. Clique em **Generate** para criar agendas para os personagens que não têm nenhuma. O botão passa a mostrar **Regenerate** quando já existem agendas.
4. Espere terminar. Uma lista **Edit schedules** aparece então, com uma linha por personagem. Uma linha diz quantos dias estão preenchidos (por exemplo **3 days scheduled**) ou **Create schedule**. A lista só aparece quando já existem agendas.
5. Clique na linha de um personagem para abrir o editor de agenda dele (próxima seção).

Uma agenda pertence ao personagem e é reutilizada em todo chat de Conversation. Desativar **Schedules** em um chat mantém a opção desativada ali e mantém a agenda.

Toda requisição de agenda usa o modelo da tarefa **Schedules** em **Connections → Jobs**. Enquanto essa tarefa não tiver modelo, ela usa o modelo do chat, ou o Main quando nenhum chat está aberto. O modelo **If it fails** da tarefa responde uma vez quando o primeiro retorna um erro. O **Character Schedule Manager** (gerenciador de agendas de personagens) e o editor de agenda têm, cada um, uma lista **Generation model** que substitui a tarefa só para aquela janela; essa escolha não é salva. As renovações e os outros lugares que geram agendas usam a tarefa.

A renovação semanal automática fica desativada, a menos que você ative **Renew weekly** (renovar toda semana) para esse personagem no **Character Schedule Manager**. Abra-o com o botão de calendário no rodapé de **Chats**, na aba **CONVO**, ao lado da caixa de status.

O Marinara tenta uma renovação uma vez por chat a cada vez que a página do aplicativo carrega. Se ela falhar, ele não tenta de novo até você recarregar a página. Clique em **Generate** para tentar de novo.

**Schedule generation preferences**, abaixo do fuso horário em **Chat Settings → Autonomous Messaging**, guarda uma orientação em texto livre sobre como as agendas são escritas. Ela vale para todo chat de Conversation na próxima vez que as agendas forem geradas. Exemplo:

```text
Make everyone go to sleep before midnight. I work 9-5 on weekdays.
```

## O editor de Schedules

O título do editor mostra **Edit**, o nome do personagem e **Schedule**.

No topo, **Routine profile** mostra um resumo da semana em linguagem simples. Clique em **Generate summary** para criá-lo, ou em **Refresh summary** para atualizá-lo. Depois que você muda a agenda, aparece **Summary may be stale**. **Generation model** escolhe o modelo que escreve as agendas. Ele começa em **Schedules job (→ model)**, o modelo da tarefa **Schedules** em **Connections → Jobs**; escolha outro modelo ali para usá-lo só neste editor.

### Tuning

Abra **Tuning** para os controles principais.

- **Chat talkativeness**: um controle deslizante com **Rare**, **Quiet**, **Balanced**, **Social** e **Very frequent**. O padrão é **Balanced**. Ele define a frequência com que o personagem começa mensagens e entra na conversa de grupo, e o limite diário padrão dele.
- **Wait before checking in**: minutos de silêncio antes de o personagem poder fazer um check-in. O padrão é 120. Você pode usar de 15 a 360.
- **Check-in moments**: chips para **Morning**, **Goodnight**, **Meal breaks**, **After busy** e **Long absence**. Todos ficam ativados. Clique em um para desativá-lo.

Abra **Advanced timing** dentro de **Tuning** para mais três controles.

- **Daily safety limit**: o máximo de check-ins por dia para este personagem. Deixe em **Default**, ou digite um número inteiro igual ou maior que 1. Se o chat também tem um limite numérico, vale o número menor. Caso contrário, este número substitui o número da loquacidade.
- **Delay while you're away**: minutos extras antes de o personagem responder enquanto o status dele é **Away**. Deixe em branco para um tempo aleatório de 1 a 3 minutos. Você pode usar de 0 a 120.
- **Delay while you're busy**: o mesmo enquanto o status dele é **Busy**. Deixe em branco para um tempo aleatório de 2 a 5 minutos. Você pode usar de 0 a 120.

Uma resposta a `@mention` também respeita esses atrasos, então com 0 o personagem responde na hora. Com o campo em branco, uma resposta a `@mention` chega mais cedo: de 5 a 15 segundos enquanto o status é **Away**, e de 30 a 90 segundos enquanto é **Busy**.

### Tempo em comum: vincule as agendas dos personagens

Vincule personagens que passam parte do dia juntos, como colegas de casa, membros de uma equipe ou um casal. Assim, **Schedule AI** planeja a semana deste personagem em torno da agenda dos outros. Um vínculo não altera a agenda do outro personagem.

1. Abra **Shared time** (tempo em comum) no editor de agendas.
2. Clique em **Link characters** (vincular personagens) e escolha um ou mais personagens. Cada um ganha uma linha. Os personagens do chat aberto aparecem primeiro, em **In this chat** (Neste chat).
3. Escolha um **Link type** (tipo de vínculo) para cada linha, conforme a tabela abaixo.
4. Opcional: descreva o que fazem juntos em **What they share** (o que fazem juntos), por exemplo, `roommates; breakfast together at 7`.
5. Clique em **Save schedule**. Os vínculos são salvos junto com a agenda.

| Tipo de vínculo | Resultado |
| --- | --- |
| **Together** (juntos) | Os dois personagens se levam em conta ao planejar. |
| **Follows** (segue) | Este personagem adapta a própria agenda à do outro. |
| **Leads** (lidera) | O outro personagem adapta a agenda à deste. |

Cada par de personagens tem um vínculo. O editor de cada personagem mostra o vínculo do próprio ponto de vista (**Follows** de um lado é **Leads** do outro). Você pode alterá-lo ou removê-lo de qualquer lado. Se vínculos **Follows** formarem um ciclo com três ou mais personagens (A segue B, B segue C e C segue A), cada par ligado diretamente se leva em conta ao planejar, como em **Together**.

Quando você gera agendas para vários personagens de uma vez com **Generate** em **Chat Settings** ou no **Character Schedule Manager**, os personagens vinculados são planejados em grupo:

1. **Schedule AI** primeiro decide o que cada grupo vinculado faz junto, como o treino da equipe ou um jantar, em um mesmo horário para todos. Nesse meio-tempo, o **Character Schedule Manager** mostra **Planning shared time** (planejando o tempo em comum) nas linhas.
2. Em seguida, a semana de cada personagem é montada em torno desses planos. Os personagens que os outros seguem vão primeiro. Quem os segue planeja a semana em torno das novas agendas.

Os planos de que uma agenda participa aparecem no editor, em **Shared time**, depois de **Planned with the group** (planejado com o grupo). São somente leitura. Gere as agendas do grupo novamente para mudá-los.

O card **Weekly schedule** no **Character Editor** (seção **Conversation**) lista os personagens vinculados abaixo do resumo, depois de **Shared time with** (tempo em comum com). As linhas de **Edit schedules** em **Chat Settings** e no **Character Schedule Manager** também mostram esses nomes.

#### Agendas desatualizadas

A agenda se lembra das outras agendas vinculadas em que se baseou. Se uma delas mudar depois, a agenda fica marcada como **Out of date** (desatualizada), com o nome do personagem cuja agenda mudou:

- um selo na linha da agenda no **Character Schedule Manager**, onde **Select out of date** (selecionar desatualizadas) permite regenerá-las juntas,
- uma indicação na linha daquele personagem em **Shared time** no editor,
- uma indicação no card **Weekly schedule** no **Character Editor**.

Um vínculo criado após a elaboração da agenda, ou um personagem vinculado que ainda não tem agenda, não deixa nenhuma agenda desatualizada.

#### Refaça agendas vinculadas

Quando você salva uma agenda alterada que outros personagens usam para se planejar, o editor oferece **Redraft N linked schedules** (refazer N agendas vinculadas) antes de fechar. Ele refaz as semanas dos personagens em torno da agenda salva e já as salva, como faz **Generate**, mostrando o andamento de cada personagem. Clique em **Done** para pular. Também dá para refazer só a agenda de um personagem vinculado que ficou desatualizada por causa desta: clique em **Redraft** (refazer) na linha dele em **Shared time**.

> **Observação:** Cada vínculo **Together** ou **Follows** adiciona a agenda do outro personagem à requisição de Schedule AI, então mais vínculos usam mais tokens. Um vínculo **Leads** não adiciona nada à requisição deste personagem, exceto quando os vínculos formam um ciclo. Nesse caso, o ciclo vale como **Together**. Quando um personagem vinculado ainda não tem agenda, Schedule AI usa **What they share** e o resumo do card dele ou o início da descrição. Gerar de uma vez as agendas de vários personagens vinculados acrescenta uma requisição de Schedule AI por grupo, para os planos em comum.

### Schedule AI: refaça a semana

Abra **Schedule AI** para fazer o modelo reescrever a agenda. Escolha uma **Week action**:

| Ação | Resultado |
| --- | --- |
| **Rewrite** | Um rascunho novo da semana inteira. |
| **Adjust** | Mantém a maior parte da agenda e aplica a sua orientação. |
| **Vary** | Uma semana claramente diferente, mas ainda verossímil. |
| **Repair** | Corrige lacunas e problemas óbvios com mudanças pequenas. |

1. Escolha uma **Week action**.
2. Em **Weekly generation**, escolha **Entire week in one request** ou **One request per day**. Uma requisição por dia faz sete requisições menores e pode usar mais tokens (os pedaços pequenos de texto que os modelos contam).
3. Digite dicas opcionais em **Week guidance**, por exemplo `make weekdays more nocturnal, keep weekends social`.
4. Clique no botão que tem o nome da sua ação, como **Rewrite week**.
5. Clique em **Save schedule** para manter o resultado. Até lá, ele é só um rascunho (**Unsaved draft**).

Se não funcionou: o seu rascunho é mantido. Se a chamada continuar falhando depois do modelo **If it fails**, clique no botão de novo. Uma resposta que o modelo escreveu no formato errado não é enviada ao modelo **If it fails**. Clique em **Stop** ou feche o editor para cancelar uma requisição em andamento. Se o editor mostrar **Edit generated schedule JSON**, o modelo devolveu um texto que não pôde ser lido. Corrija o texto ali e clique em **Apply to draft**.

### Blocos diários

Cada dia, de segunda a domingo, tem a sua própria linha. Um dia vazio mostra **No blocks scheduled for this day**. Cada bloco tem um status, um intervalo de tempo como `09:00-11:30` e uma atividade curta como `at work`.

1. Clique em **Add block** embaixo de um dia.
2. Escolha um status: **Online**, **Away**, **Busy** ou **Offline**.
3. Digite o intervalo de tempo e a atividade.
4. Clique em **Save schedule**. **Cancel** fecha o editor sem salvar.

Use o ícone de lixeira para remover um bloco. Para refazer um dia, digite uma dica em **Guide Monday** (ou no dia que você quer) e clique em **Regenerate Monday**.

Durante um bloco **Offline**, o personagem nunca envia mensagem primeiro e deixa as suas mensagens sem resposta. Durante um bloco **Busy**, ele espera três vezes mais que o normal.

### Mova uma agenda entre personagens

Clique em **Export schedule** para baixar o rascunho como um arquivo JSON (blocos semanais, resumo, loquacidade, momentos de check-in e tempos). No editor de outro personagem, clique em **Import schedule** para carregá-lo. O Marinara confere o arquivo e move a agenda para a semana atual. Nada é salvo até você clicar em **Save schedule**.

## Receber uma resposta quando um personagem está offline

Quando um personagem está **Offline**, a sua mensagem fica sem resposta. Um card embaixo diz quem está offline, o que está fazendo e quando a agenda o traz de volta, por exemplo "Mira is offline" e, logo abaixo, "sleeping · back around 7:00 AM". O card fica até chegar uma resposta, também depois de recarregar o chat.

Clique em **Get reply now** (obter resposta agora) para o personagem responder mesmo assim. Ele responde como se tivesse olhado o celular.

Com as mensagens autônomas ativadas, o card acrescenta "they'll reply when they're back": o personagem então responde por conta própria assim que a agenda o traz de volta. Com as mensagens autônomas desativadas, ninguém responde até você clicar em **Get reply now** ou enviar outra mensagem quando o personagem já tiver voltado.

Quando um personagem está **Busy** ou **Away**, o mesmo card diz que ele responde quando voltar, e **Get reply now** encerra a espera. Escolher um personagem no seletor **Trigger Response** (acionar resposta) funciona do mesmo jeito: ele responde na hora, mesmo estando **Offline**.

Um personagem que está dentro de uma cena em andamento não pode responder, nem com **Get reply now**.

## Defina um status com /status

`/status` define ou limpa um status temporário de um personagem sem mudar a agenda salva dele. Funciona só no Conversation Mode. O status pertence ao personagem, então vale em todo chat em que esse personagem está.

Digite um destes na caixa de mensagem:

```text
/status dnd Mira
/status clear Mira
```

O primeiro deixa a Mira ocupada. O segundo a devolve à agenda dela. Com um só personagem no chat, você pode deixar o nome de fora. `/status` sozinho lista os personagens e o modo de uso.

A forma completa está abaixo. `idle` significa **Away** e `dnd` significa **Busy**. Os colchetes indicam que o nome é opcional.

```text
/status online|idle|dnd|offline|clear [character name]
```

Um status que você define fica até você limpá-lo, e um personagem não pode substituí-lo.

## Deixe os personagens mudarem o próprio status

Com **Schedule Updates** ativado em **Chat Settings → Agents → Commands**, um personagem pode definir o próprio status temporário e a própria atividade. Por exemplo, se você pede que ele se concentre por uma hora, ele pode mudar para **Busy** com a atividade "Studying".

- A mudança dura o tempo que o personagem disser, ou uma hora se ele não disser. O máximo é sete dias.
- Quando o tempo acaba, o personagem volta à agenda dele, ou a **Online** se ele não tem agenda.
- Ele nunca edita a agenda salva.

## Como os check-ins são espaçados

| Regra | Detalhe |
| --- | --- |
| Primeiro check-in | O personagem espera até você ficar em silêncio pelo tempo de **Wait before checking in** dele (120 minutos por padrão). |
| Reação | Se você reagir sem enviar uma nova mensagem, a espera antes de um check-in é mais curta. |
| Status **Offline** | Nenhum check-in. |
| Status **Busy** | A espera é três vezes mais longa. |
| Acompanhamentos | Até dois a mais enquanto você fica em silêncio, três no total. O primeiro acompanhamento vem depois de duas vezes a espera, o segundo depois de quatro vezes a espera. |
| A sua resposta | A contagem reinicia. |
| Vários personagens prontos | Vai primeiro o que tem a maior loquacidade e o melhor momento. Um personagem que está **Online** tem prioridade maior. |

Em um chat em grupo em que cada personagem responde na própria resposta (veja [Chats em grupo](../chats/group-chats.md)), os personagens compartilham um limite diário e um ritmo. Depois que qualquer personagem faz um check-in, o próximo check-in de qualquer um espera como um acompanhamento. Qualquer personagem cuja própria espera já passou pode enviá-lo, e vai primeiro o que tem menos check-ins no dia. Depois de uma longa ausência, só um personagem faz check-in.

<a id="let-group-characters-talk-to-each-other"></a>

## Deixar os personagens do grupo conversarem entre si

Ative **Character Exchanges** (trocas entre personagens) em **Chat Settings → Autonomous Messaging** para deixar os personagens conversarem entre si, não só com você. Vem desativado por padrão e aparece apenas em chats em grupo. Funciona com ou sem agendas de personagens.

- **Depois da sua mensagem.** Em um chat **Individual**, depois que os personagens respondem a você, outro personagem responde ao último após uma pausa curta. Quanto maior a loquacidade de um personagem, maior a chance de ele responder. Podem vir até mais duas respostas, cada uma dependendo da loquacidade do personagem que responde. Enviar uma nova mensagem ou pressionar **Stop** encerra a troca. Isso funciona com **Autonomous Messages** ativado ou desativado, roda apenas no chat que você tem aberto e não conta para o limite diário de mensagens. Em um chat **Grouped**, os personagens já conversam entre si dentro de uma única resposta.
- **Por conta própria.** Só enquanto **Autonomous Messages** também estiver ativado. Quando o chat fica em silêncio pelo tempo de espera de check-in de um personagem, ele pode começar uma conversa com os outros. Personagens mais loquazes começam com mais frequência. Um personagem offline, ocupado, pausado no grupo ou em uma cena não participa. Os personagens só começam depois que você escreve no chat pelo menos uma vez.
- **Como é a conversa.** Em um chat **Grouped**, o personagem que começa e os outros conversam em uma única resposta. Em um chat **Individual**, os outros respondem um de cada vez, até três respostas por troca. Depois de um check-in, os outros ainda podem responder a ele da mesma forma.
- **Quando pausa.** Depois de duas trocas que você não viu, os personagens esperam até você abrir o chat. Depois de seis trocas desde a sua última mensagem, eles esperam até você escrever algo, tenha lido ou não. Cada troca sem uma resposta sua também aumenta um pouco a espera pela próxima.
- **Limites.** As trocas que começam por conta própria e as respostas a um check-in compartilham o limite diário de mensagens autônomas. Em um grupo **Individual**, as trocas e as respostas a `@mention` nunca usam o último check-in do dia do grupo.
- **Onde roda.** As trocas que começam por conta própria rodam enquanto Marinara está aberto, neste chat ou em segundo plano, e no servidor enquanto nenhum navegador tem Marinara aberto.
- **Com um Roleplay vinculado.** Quando o chat segue o tempo do Roleplay vinculado, os personagens não começam uma troca enquanto você joga esse Roleplay.

## Guias relacionados

- [Conversation Mode: primeiros passos](getting-started.md)
- [Perfis do Conversation Mode](profiles.md)
- [Visão geral das configurações do chat](../chats/chat-settings.md)
- [Chats em grupo e conversas em grupo](../chats/group-chats.md)
