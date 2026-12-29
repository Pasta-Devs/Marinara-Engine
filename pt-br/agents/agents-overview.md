# Agentes: ajudantes de IA para os seus chats

Os agentes são pequenos ajudantes de IA que rodam antes, durante ou depois da resposta principal do chat. Um acompanha a hora e o clima, outro escolhe a expressão do personagem, outro desenha uma imagem para um momento importante. Este guia mostra como instalar agentes, ativá-los em um chat e conferir se eles rodaram.

## O que são os agentes

Os agentes são ativados por chat, não por personagem. Dois chats com o mesmo personagem podem rodar agentes diferentes.

Uma instalação nova não tem nenhum agente opcional. Instale-os pelo **Agent organizer** (organizador de agentes), a loja dos pacotes oficiais instalados com um clique. O código-fonte e o catálogo são públicos em [Pasta-Devs/Marinara-Agents](https://github.com/Pasta-Devs/Marinara-Agents). Instale pelo **Agent organizer**, para que Marinara possa verificar a compatibilidade, as permissões e os hashes dos arquivos. Para saber o que cada agente faz, veja [Referência dos agentes para download](built-in-agents.md). Para criar o seu, veja [Como criar agentes personalizados](custom-agents.md).

## Adicionar um agente a um chat

Antes de começar: instale o agente primeiro. Abra o painel **Agents** (o ícone de estrelinhas na barra superior), clique em **Agent organizer**, abra a página do agente e clique em **Get** (obter). Veja [Instalar e atualizar agentes](#install-and-update-agents).

1. Abra o chat.
2. Abra **Chat settings** (configurações do chat) e encontre a seção **Agents**.
3. Ative **Enable agents** (ativar agentes). Esse é o botão liga/desliga principal: quando ele está desligado, nenhum agente roda neste chat.
4. Abra o grupo ao qual o agente pertence (como **Writer agents** ou **Misc agents**), clique no agente e depois em **Add agent** (adicionar agente) na janela que se abre.

Os agentes que você adicionou aparecem como ativos, cada um com um pequeno botão de remover. Você pode adicionar ou remover agentes a qualquer momento.

> **Observação:** cada modo de chat mostra só os agentes que funcionam nesse modo. No Conversation, os jogos instalados aparecem no seletor de jogos, e o **Calls** acrescenta controles à barra de ferramentas. No Game mode, escolha os agentes ao criar o jogo ou adicione-os depois.

Se um agente não rodou, verifique se **Enable agents** está ativado, se o agente está ativo neste chat e se o modo dele corresponde ao do seu chat.

### Mais controles na seção Agents

Estes controles ficam na mesma seção **Agents**.

- **Agent menus** (menus dos agentes; só no Roleplay): clique no nome de um agente para ir direto às configurações dele.
- **Trackers control** (controle dos trackers; só no Roleplay): um cartão recolhido com as opções de tracker descritas abaixo.
- **Agent suite**: abre um visualizador onde você lê e edita o que os agentes salvaram neste chat.
- **Review agent outputs** (revisar as saídas dos agentes): faz as mudanças em lorebooks, resumos e cards de personagem esperarem a sua aprovação. No Roleplay, essa opção fica dentro de **Trackers control**. Veja [Aprovações de agentes e o Agent suite](approvals-and-agent-suite.md).

Opções dentro de **Trackers control**:

- **Attach chat summaries** (anexar resumos do chat): desativado por padrão. Acrescenta os resumos salvos do chat às solicitações dos agentes, inclusive nas novas tentativas. Não remove os resumos da resposta principal nem interrompe a geração de resumos. Agentes com acesso completo ao prompt principal ainda podem ler os resumos ali.
- **Attach lorebooks to trackers** (anexar lorebooks aos trackers): os agentes de tracker também recebem as entradas de lorebook usadas na resposta principal. Essa opção aparece quando o chat tem um agente de tracker.
- **Individual tracker schedule** (programação individual dos trackers): impede que um tracker rode depois de cada resposta. Você o aciona na mão pelo HUD (a sobreposição de status que aparece na tela no Roleplay).

### Dar a um agente um lorebook de referência

1. Em **Chat settings**, abra **Agents** e depois as configurações do agente.
2. Ative **Attach lorebook for the specific agent** (anexar lorebook para este agente). Essa opção começa desligada.
3. Escolha um livro em **Reference lorebook** (lorebook de referência).

A escolha pertence a este agente neste chat. As entradas correspondentes seguem as regras normais de ativação de lorebooks e vão para este agente, inclusive nas novas tentativas manuais. Esta configuração não acrescenta o livro à resposta principal nem a agentes não relacionados, mas agentes que rodam juntos também podem ver as mesmas entradas. Livros excluídos ou indisponíveis não fornecem nada.

<a id="when-agents-run"></a>

## Quando os agentes rodam

Cada agente roda em um ponto em volta da sua resposta, chamado de **pipeline phase** (fase da pipeline). Todo agente embutido tem um valor padrão. Você pode mudá-lo no editor do agente.

| Fase | Quando roda | Exemplos |
| --- | --- | --- |
| **Pre-generation** | Antes da resposta. Pode acrescentar contexto ao prompt. | Consulta de conhecimento |
| **Parallel** | Ao mesmo tempo que a resposta. Não pode alterar a resposta. | Reações da plateia ao vivo |
| **Post-processing** | Depois da resposta. Pode ler a resposta, e os agentes de reescrita podem editá-la. | A maioria dos trackers, limpeza da prosa, imagens |

Ao executar um agente de novo em uma resposta anterior, o mecanismo parte das [variáveis de chat](../prompts/macros.md#chat-variables) salvas e desfaz as alterações registradas nas respostas seguintes. As edições manuais nas configurações do chat não ficam vinculadas a uma resposta e podem continuar visíveis na nova tentativa.

<a id="tell-whether-an-agent-ran"></a>

## Como saber se um agente rodou

- Os agentes de tracker escrevem no HUD e nos painéis de tracker. Se a hora, o local, o humor ou os status mudaram, um tracker rodou.
- **Agent activity** (atividade dos agentes), em **Chat settings**, lista notas curtas dos agentes. O ícone de **Agent activity** gira enquanto os agentes trabalham e mostra um ponto quando um agente falha. Veja [Agent activity](../roleplay/getting-started.md#agent-activity).
- **Prose Guardian** e **Continuity Checker** mudam o texto da resposta. Se o texto da resposta foi limpo ou corrigido, eles rodaram.
- Para ver o rastro completo, ative o **Debug mode** (modo de depuração) em **Settings → Advanced → Debug & support** (Configurações → Avançado → Depuração e suporte). Ele registra o prompt e a resposta de cada agente no console do servidor, e as entradas de depuração dos agentes também aparecem no console do navegador. As injeções de prompt guardadas em cache aparecem na aba **Injections** (injeções) de **Agent activity**.

### Ler o que um agente pensou

Alguns modelos pensam antes de responder. Os pensamentos mostram por que um agente tomou aquela decisão, o que ajuda quando você ajusta o prompt dele ou escolhe um modelo para ele.

1. Ative o **Debug mode** em **Settings → Advanced → Debug & support** (Configurações → Avançado → Depuração e suporte).
2. Envie uma mensagem ou execute o agente de novo.
3. Abra a aba **Injections** de **Agent activity**.
4. Em **Agent thoughts** (pensamentos dos agentes), clique em um agente. Quando ele fez várias chamadas, cada uma tem seu próprio rótulo.

Se a lista disser que um agente não enviou pensamentos, o modelo dele não pensou ou não compartilhou o que pensou. A maioria dos agentes só pensa quando a conta que eles usam tem um nível de **Reasoning effort** (esforço de raciocínio). Veja [Parâmetros para agentes](../prompts/generation-parameters.md#parameters-for-agents).

O Marinara mostra os últimos 20.000 caracteres dos pensamentos de cada chamada e não os salva com o chat. Os pensamentos são limpos quando a próxima resposta começa, quando você usa **Clear all** (limpar tudo), quando abre outro chat e quando recarrega a página. O console do servidor também mostra os pensamentos.

## Ver qual modelo cada agente usa

Cada agente no painel **Agents** mostra o modelo que as execuções dele usam, então você pode conferir todos os agentes sem abrir o editor de cada um. Com um chat aberto, o grupo **In this chat** (neste chat) mostra os agentes daquele chat.

- A etiqueta antes do modelo diz de onde ele vem. **Override** (substituição) é o **Model override** (substituição de modelo) do próprio agente. **Inherited** (herdado) é o modelo da tarefa **Agents** em **Connections** (Conexões), ou o modelo do chat. **Chat override** (substituição do chat) é um modelo escolhido para este agente nas configurações deste chat.
- **If it fails** (se falhar) mostra o modelo configurado para assumir quando o modelo do agente falha, ou **none** (nenhum). Isso reflete o que você configurou, que pode ser diferente do modelo que respondeu da última vez.
- **Max output** (saída máxima) é o máximo de tokens (pedacinhos de texto) que o agente pode escrever em uma resposta. Quando o modelo permite menos, a linha mostra esse número menor ao lado do que você definiu. **Context** (contexto) é quantas mensagens recentes do chat o agente lê.
- **Model: N/A** (modelo: não se aplica) marca um agente cujo próprio fluxo de trabalho ou pacote escolhe o modelo, como o **Gacha Forge**, ou um agente que não faz chamadas ao modelo, como o **3D Avatars**.
- Um aviso **Skipped** (ignorado) significa que o agente não roda até você corrigir o modelo dele.

Quando o modelo de um agente falha e o modelo de **If it fails** assume, um aviso mostra os agentes, o modelo que falhou com o código de erro e o modelo que assumiu. **Fix** (corrigir) abre **Connections**. **Agent settings** (configurações do agente) abre o agente. Quando vários agentes compartilharam a solicitação, **Agents panel** (painel de agentes) abre a lista em vez disso.

## Fique de olho no custo

Cada agente acrescenta as próprias instruções e, muitas vezes, a própria chamada ao modelo. Marinara junta em uma única chamada os agentes que usam a mesma conexão, quando consegue.

Um indicador acima da lista de agentes estima os tokens e as chamadas extras por turno. Toque no ícone de ajuda ao lado dele para ver os detalhes. O indicador fica âmbar, com um ícone de aviso, quando a carga é pesada. O custo real é maior que a estimativa, porque cada chamada também envia o histórico do chat, e muitas enviam também os detalhes dos personagens.

Se você vir o aviso, remova os agentes de que não precisa ou mova alguns para uma conexão mais barata ou local. Um **Reasoning effort** (esforço de raciocínio) salvo em uma conexão também se aplica aos agentes que a usam. Veja [Parâmetros para agentes](../prompts/generation-parameters.md#parameters-for-agents).

<a id="install-and-update-agents"></a>

## Instalar e atualizar agentes

Abra o painel **Agents** (o ícone de estrelinhas na barra superior) e clique em **Agent organizer**. Ele funciona no computador e no celular.

No computador, o painel **Agents** pode flutuar em uma janela própria, para continuar aberto ao lado do chat enquanto a barra lateral continua mostrando Chats. Uma janela larga mostra seus cartões em colunas. Abra um agente ou **Browse agents** (navegar pelos agentes) pela janela, e o painel vai para a barra lateral até você fechar o que abriu, depois volta à própria janela. Veja [Deixar um painel flutuando ao lado do seu trabalho](../chats/windows-and-layouts.md#float-a-panel-beside-your-work-computer).

- A **Home** (início) mostra agentes em destaque, **Starter kits** (kits iniciais, conjuntos de agentes para um tipo de jogo) e uma prateleira para cada seção, como **Apps**, **Chat games**, **Writing help**, **Memory & lore** e **Trackers**.
- **Not installed** (não instalados) lista os agentes que você ainda pode obter.
- **Updates** (atualizações) lista os agentes instalados que têm uma versão mais nova. **Installed** (instalados) lista tudo o que você tem, com a versão e o tamanho.
- A busca e o filtro de modo restringem todas as listas.
- Selecione um agente para ver a descrição, o tamanho do download, as permissões, a compatibilidade e o **Version history** (histórico de versões). Clique em **Get** para instalá-lo. O menu **⋯** traz **Uninstall**.
- O menu **⋯** ao lado do título traz **Update all** (atualizar tudo, quando há atualizações), **Install all**, **Custom sources** (fontes personalizadas, quando o servidor permite; veja [Repositórios de agentes e extensões externas](agent-repositories.md)), **Refresh catalog** e **Uninstall all**.

Os agentes instalados ficam agrupados em **Apps**, **Writer agents**, **Tracker agents** e **Misc agents**, mais **Custom agents** para os que você cria. Os **Apps** são pacotes com uma aba própria da Home, como Noodle e Slurp. Você os usa de forma independente, em vez de adicioná-los a um chat.

Um pacote marcado **Rules** não é um agente. Ele acrescenta um conjunto de regras de Game mode, como 5e (SRD 5.1), que você escolhe em **Rules** ao criar uma partida. Veja [Jogar com um conjunto de regras](../game/rulesets.md). O pacote 5e está em prévia, então só um Engine na branch `staging` o lista.

Desinstalar um pacote remove o código e as configurações dele, mas preserva as mensagens e o histórico do chat. Excluir um agente personalizado é definitivo.

### Ler os guias de um agente

Abra a página do agente no **Agent organizer** e clique em **Read how this agent works** (ler como este agente funciona). A visão geral dele se abre na janela de documentação. Você também pode abrir a mesma janela pelo botão de livro no cabeçalho da página de um agente baixado. Escolha um tópico na lista para ler mais. No celular, use a seta de voltar para retornar à lista de tópicos. Feche a janela para voltar à página do agente.

**View source** (ver a fonte) abre o guia original. Alguns agentes ainda têm só um resumo curto ou um link externo enquanto os autores acrescentam guias por tópico. Se um guia não carregar, tente de novo quando estiver online. Os guias abertos antes podem ficar disponíveis por até sete dias; um guia salvo pode estar desatualizado.

**Version history** mostra as três entradas mais recentes. Clique em **Show older versions** (mostrar versões mais antigas) para expandi-lo, ou em **Show fewer versions** (mostrar menos versões) para encurtá-lo de novo. A versão mais recente também aparece em **What's new** (novidades).

### Atualizar agentes

Quando existe uma versão compatível mais nova de um pacote instalado, a janela **Agent updates available** (atualizações de agentes disponíveis) se abre. Ela lista cada atualização com a versão e informa se é preciso reiniciar.

1. Desmarque a caixa de qualquer atualização que você queira pular. Todas as atualizações começam selecionadas.
2. Leia **What's new**, se o pacote publicou notas. **More** (mais) mostra uma nota longa por inteiro. Um ponto marca uma mudança que você vai perceber.
3. Clique em **Update all** (ou **Update 2 of 3**, quando você desmarcou algumas). Cada linha mostra **Updated** (atualizado) ou **Failed** (falhou). Uma linha com falha mostra o motivo e **Retry** (tentar novamente).
4. Se uma atualização precisa de reinício, clique em **Restart now** (reiniciar agora) ou reinicie o Marinara depois.

Clique em **Not now** (agora não) para manter as suas versões. Marinara não pergunta de novo sobre uma versão que você pulou. Você pode atualizar pelo **Agent organizer** a qualquer momento. Os pacotes instalados continuam funcionando na versão atual, mesmo quando o catálogo está inacessível. **See in Agent organizer** (ver no organizador de agentes) abre a página do agente.

As atualizações valem só para os pacotes que você instalou. Os pacotes ficam no servidor Marinara, então os clientes de navegador usam o que o servidor tem instalado.

Ao atualizar de uma versão do Engine que trazia esses recursos embutidos, Marinara baixa os pacotes correspondentes uma vez e preserva as escolhas nos chats, as configurações e o histórico. Se não conseguir acessar o catálogo, ele tenta de novo na próxima inicialização.

## Guias relacionados

- [Referência dos agentes para download](built-in-agents.md)
- [Avatares 2D e 3D](avatars.md)
- [Como criar agentes personalizados](custom-agents.md)
- [Repositórios de agentes e extensões externas](agent-repositories.md)
- [Aprovações de agentes e o Agent suite](approvals-and-agent-suite.md)
- [HUD e trackers do Roleplay](../roleplay/hud-and-trackers.md)
