# Perfis de configurações

Um perfil de configurações é um pacote com nome de configurações de chat reutilizáveis: a conexão, o preset de prompt, os agentes, as ferramentas, a tradução, a Memory Recall, os parâmetros avançados e mais. Aplique o perfil em outro chat em vez de configurar essas opções de novo.

Os perfis ficam no topo de **Chat Settings** (configurações do chat). Eles funcionam em Conversation e em Roleplay. Os chats de Game não mostram os controles de perfil.

O **preset de prompt** é outra coisa. Ele controla a estrutura do prompt de sistema e os valores de geração, e você o edita no painel Presets. Veja [Editor de presets e gerenciador de prompts](../prompts/presets.md). O perfil de configurações é o pacote mais amplo, e pode incluir um preset de prompt como um dos itens.

## Aplique um perfil

1. Abra o chat que você quer alterar e depois abra **Chat Settings**. Veja [Chat Settings](chat-settings.md).
2. Abra o menu suspenso **Profile** (perfil), identificado como **Apply a settings profile to this chat**.
3. Escolha um perfil pelo nome.

O chat muda na hora. Se o perfil liga ou desliga **Hide summarised messages** (ocultar as mensagens resumidas), as mensagens resumidas do chat ficam ocultas para o modelo, ou voltam a aparecer para ele, no mesmo momento.

Para aplicar um perfil a vários chats de uma vez, ou para redefini-los com **Default**, selecione-os na lista de chats. Veja [Aplique um perfil a vários chats](managing-chats.md#applying-a-profile-to-several-chats).

Se não funcionou: quando os valores do chat não correspondem a nenhum perfil salvo, o menu suspenso mostra **Custom settings profile**. Se o perfil aplicado foi excluído, ele mostra **Missing profile - choose a profile**. Escolha outro perfil.

## Crie ou edite um perfil

1. Ao lado do menu suspenso, toque em **New** (novo), cuja dica diz "New profile from this chat's settings". O criador de perfis abre com as configurações deste chat nos espaços. Para alterar um perfil salvo, selecione-o e clique em **Edit** (editar). O perfil Default não pode ser editado.
2. Digite um **Profile name** (nome do perfil).
3. Preencha os espaços (veja a tabela abaixo).
4. Toque em **Save and choose chats…** (salvar e escolher os chats).
5. Para usar o perfil nos chats novos, marque **Make this the default** (tornar este o padrão). A lista começa com **New conversation chats** ou **New roleplay chats**.
6. Marque os chats existentes que devem receber o perfil agora.
7. Toque em **Apply to N chats** (aplicar a N chats) ou em **Save** (salvar) se nenhum estiver marcado.

O assistente agrupa os campos assim:

| Grupo | Campos |
| --- | --- |
| **Chat** | **Connection**, **Prompt preset**, **Agents**, **Tools** |
| **Story** (história) | **Persona**, **Background**, **Lorebooks** |
| **Pictures** (imagens) | **Image style** |
| **Behind the scenes** (nos bastidores) | **Parameters**, **Memory & summary**, **Translation** |

Como preencher os espaços:

- Toque no campo para abrir uma janela de seleção com busca e as pastas da biblioteca, como nos seletores de presets e lorebooks. Se o campo só aceitar um item, escolha **None** (nenhum) para limpá-lo.
- Em **Agents** e **Lorebooks**, marque vários itens na janela ou use **Add all** (adicionar todos) em uma pasta. Cada item aparece abaixo do campo com um botão para removê-lo. **Clear selection** (limpar seleção) esvazia o campo. **Tools** é uma lista com caixas de seleção. Marque cada ferramenta que quiser ativar.
- No computador, você pode abrir uma barra lateral de biblioteca com o editor ainda aberto e arrastar um item até o campo correspondente.
- **Parameters**, **Memory & summary** e **Translation** só mostram se o perfil inclui essas configurações. Altere-as em Chat Settings e depois salve no perfil.

No assistente de novo chat, a etapa **Use a Profile** (usar um perfil) tem o botão **New** (novo) ao lado do campo de perfil e **Edit** (editar) ao lado de um perfil salvo. Depois que você salva, o assistente seleciona esse perfil.

<a id="the-profiles-tab"></a>

## A aba de perfis

Para gerenciar perfis fora de um chat, abra o painel **Presets** e escolha a aba **Profiles** (perfis). Ela lista todos os perfis de Conversation e Roleplay, começando pelo **Default** (padrão) de cada modo. Os botões **All** (todos), **Conversation** e **Roleplay** filtram por modo, e **Search profiles** (buscar perfis) filtra por nome. Uma estrela marca o perfil padrão de cada modo para novos chats.

- Clique em um perfil para abrir o editor no centro da tela. **Back** (voltar) salva as alterações e **Cancel** (cancelar) as descarta. Os perfis **Default** não são editáveis e não abrem no editor.
- **Create settings profile** (criar perfil de configurações) abre um perfil vazio. Escolha o modo com o botão **Conversation** ou **Roleplay**. Depois de salvo, o perfil mantém seu modo.
- Passe o mouse sobre uma linha para marcar o perfil com uma estrela e torná-lo padrão, duplicá-lo, exportá-lo ou excluí-lo. No celular, esses botões aparecem sempre na borda direita da linha.
- **Select profiles** (selecionar perfis) permite exportar ou excluir vários perfis de uma vez. **Select all profiles** (selecionar todos os perfis) ignora os perfis **Default**, que não podem ser excluídos. Cada perfil é exportado para um arquivo separado.
- **Import settings profile (.json)** (importar perfil de configurações) carrega um arquivo `.marinara-settings-profile.json`.

Em **Chat Settings**, o botão **Edit** continua abrindo o editor em uma janela sobre o chat.

## Salve as configurações do chat em um perfil

Para atualizar um perfil a partir de um chat, aplique-o, mude o chat e depois use a linha de ícones abaixo do menu suspenso.

| Botão | Rótulo | Resultado |
| --- | --- | --- |
| Save | **Save current chat settings into this profile** | Substitui os valores salvos no perfil. |
| Rename | **Rename profile** | Muda o nome. |
| Import | **Import settings profile (.json)** | Carrega um arquivo de perfil. |
| Export | **Export settings profile (.json)** | Baixa o perfil. |
| Delete | **Delete profile** | Exclui o perfil de vez. |

### Atualize outros chats que usam o perfil

Cada chat guarda a própria cópia das configurações de um perfil, então salvar um perfil não muda os outros chats por si só. Quando outros chats do mesmo modo usam o perfil, a janela **Other chats use this profile** (outros chats usam este perfil) pergunta:

- **Save to this profile only** (salvar só neste perfil) salva o perfil e deixa os outros chats como estão.
- **Save and update N other chats** (salvar e atualizar N outros chats) também copia para esses chats as configurações de Chat Settings do perfil. Isso substitui as mudanças próprias deles nessas configurações, e uma configuração que você deixou no padrão no chat de onde salva também volta ao padrão neles.

Quando nenhum outro chat usa o perfil, **Save** funciona sem perguntar. As salas multijogador nunca são atualizadas dessa forma.

<a id="choosing-the-default-profile"></a>

## Como escolher o perfil padrão

A estrela ao lado do menu suspenso marca o perfil usado automaticamente nos chats novos daquele modo. Só um perfil por modo pode ser o padrão. Os rótulos são **Mark this profile as default for new chats in this mode**, **This profile is the default for new chats in this mode** e **Select a profile to mark it as default**. Você também pode marcar **Make this the default** no criador.

## Importe e exporte um perfil

**Export settings profile (.json)** baixa um arquivo `.marinara-settings-profile.json` que você pode guardar como backup ou compartilhar. **Import settings profile (.json)** cria um perfil novo a partir de um arquivo compatível e nunca sobrescreve um perfil existente. As exportações antigas ainda podem ser importadas. Uma importação que falha mostra **Import failed**.

Os perfis guardam configurações, não os segredos do provedor. Um perfil exportado ou importado também deixa de fora o webhook do espelhamento no Discord, o endereço do DeepLX, a chave do DeepL, o endereço do Intiface e a pasta do Music DJ. Os perfis que você salva nesta instalação mantêm esses dados. Os arquivos exportados deixam de fora a persona, os lorebooks e as escolhas das variáveis do preset, porque pertencem a esta instalação.

## O perfil Default

Conversation e Roleplay têm, cada um, um perfil **Default** embutido. Aplicá-lo devolve as configurações controladas pelo perfil aos padrões do Marinara para aquele modo. Ele não pode ser renomeado, sobrescrito nem excluído. Os controles desativados dizem **Cannot save into the Default profile**, **Cannot rename the Default profile** e **Cannot delete the Default profile**.

## Layouts de janelas favoritos

Um perfil com layout salvo tem prioridade sobre o layout favorito (a estrela ao lado de **Reset View**, não a estrela ao lado do menu suspenso **Profile**), e um perfil sem layout mantém a disposição do chat. Veja [Escolher um layout para chats novos](windows-and-layouts.md#choose-a-layout-for-new-chats).

## O que o perfil inclui

O perfil salva a forma como o chat conversa com o modelo:

- A conexão.
- O preset de prompt (chamado de fonte do prompt em Conversation), com as escolhas que você fez para as [variáveis do preset](../prompts/preset-variables.md). Aplicar o perfil leva essas escolhas para o chat. Se um perfil foi salvo antes de os perfis armazenarem essas escolhas, o chat mantém as escolhas atuais.
- Os agentes e as ferramentas.
- A tradução, a Memory Recall e os Advanced Parameters.
- O layout de janelas e botões: posições, tamanhos, fixações, travas, quais ferramentas estão dentro de Chat Settings ou destacadas, janelas de controles abertas e posições dos botões no computador e no celular. Perfis sem layout salvo, como **Default**, deixam o layout do chat como está.
- Se as dicas de layout estão ocultas. Aplicar **Default**, ou um perfil antigo sem essa escolha, mostra as dicas de novo.
- Outras opções reutilizáveis do chat.

Um perfil também pode guardar **escolhas iniciais**: uma persona, lorebooks para ativar e um plano de fundo.

- Aplicar o perfil copia as escolhas para o chat. Se o perfil não tiver uma escolha para uma delas, o chat mantém o que já tem.
- As outras configurações do perfil ainda substituem as do chat.
- As escolhas não ficam vinculadas ao perfil. Mudanças posteriores no chat não alteram o perfil.
- **Save current chat settings into this profile** substitui os lorebooks do perfil pelos que foram adicionados ao chat, com **Add Lorebook** (adicionar um lorebook) ou ao aplicar um perfil. Um lorebook que o Lorebook Keeper criou para o chat não é salvo. Se nenhum lorebook foi adicionado, o perfil fica sem lorebooks depois de salvar. O perfil mantém a própria persona e o próprio plano de fundo. Um perfil sem plano de fundo recebe o plano de fundo do chat quando você salva nele.
- Atualizar outros chats nunca muda a persona, os lorebooks nem o plano de fundo deles.

O perfil não substitui o conteúdo que pertence ao chat: personagens, sprites, resumo, tags, prompt da cena e **Author's Notes** (notas do autor). Ele também não guarda o histórico da conversa nem estado de execução, como as variáveis de macro, os personagens que você desativou ou uma sala multijogador. Um perfil salvo em uma versão anterior ainda pode guardar **Author's Notes**, mas aplicá-lo mantém as notas do próprio chat.

### O que Save and update copia

**Save and update** copia isto para os outros chats:

- As opções de geração e de contexto.
- As opções de chat em grupo.
- Os botões liga/desliga de recursos e de comandos.
- Os agentes e as opções deles.
- As configurações de memória e de resumo.
- A tradução.
- O layout das janelas.
- As escolhas das variáveis do preset, só nos chats que usam o mesmo preset de prompt do perfil.

Cada chat mantém:

- A conexão, o preset de prompt e o prompt personalizado.
- A história e os personagens.
- Os lorebooks e o plano de fundo.
- As **Author's Notes** e o progresso.
- A escolha de quais comandos de Roleplay só o narrador do chat pode usar.
- A escolha de permitir ou não que o Noodle use as mensagens do chat.

Advanced Parameters e a descrição de imagens (ligada ou desligada, e qual conexão descreve as imagens) só mudam nos chats que usam a conexão do perfil, porque são definidos para essa conexão. As agendas de personagem só mudam se foram ligadas ou desligadas no chat de onde você salva. Knowledge Retrieval, Knowledge Router, Lorebook Keeper e Expression Engine continuam ligados ou desligados em cada chat como antes, com os mesmos modelos de prompt. Cada chat mantém a própria escolha de fontes, lorebook ou sprites para eles.

## Guias relacionados

- [Visão geral das configurações do chat](chat-settings.md): as configurações que um perfil salva.
- [Editor de presets e gerenciador de prompts](../prompts/presets.md): presets de prompt, que um perfil pode incluir.
- [Janelas, painéis e layouts](windows-and-layouts.md): o layout de janelas que um perfil pode salvar.
- [Como gerenciar a lista de chats](managing-chats.md#applying-a-profile-to-several-chats): aplicar um perfil a vários chats.
