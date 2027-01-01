# Armazenamento nativo em arquivos

Este guia explica a arquitetura de persistência local do Marinara Engine. Para ver a organização das pastas do ponto de vista do usuário, veja [Onde Marinara salva os seus dados](../data/where-data-is-stored.md).

## Fonte da verdade

Marinara salva as linhas do aplicativo como snapshots JSON dentro da pasta `DATA_DIR/storage`:

```text
storage/
├── manifest.json
├── message-index-cache.json
└── tables/
    ├── chats/
    │   ├── <encoded-chat-id>.json
    │   └── ...
    ├── characters/
    │   ├── <encoded-character-id>.json
    │   └── ...
    ├── messages/
    │   ├── <encoded-chat-id>.json
    │   └── ...
    ├── message_swipes/
    │   └── <encoded-chat-id>.json
    └── ...
```

A variável `FILE_STORAGE_DIR` permite trocar a pasta `storage` por outra. Cada arquivo de tabela contém um array JSON. O arquivo `manifest.json` registra a versão do formato de armazenamento, a hora em que os dados foram salvos, o identificador do backend e a contagem de linhas de cada tabela registrada.

O arquivo `message-index-cache.json` é um cache que torna a inicialização mais rápida. O store precisa saber a qual chat cada mensagem pertence e lê essa informação dos arquivos de `messages`. Alguns segundos depois de iniciar, o servidor salva o resultado neste arquivo, e a inicialização seguinte lê só os arquivos de `messages` cujo tamanho ou data de modificação mudou. Os arquivos de `messages` continuam sendo a fonte da verdade. Você pode excluir o cache a qualquer momento. A inicialização seguinte então lê todos os arquivos de `messages` e grava o cache de novo. Os backups não o incluem.

### Tabelas fragmentadas

Desde o formato de armazenamento 5, o Engine salva **todas as tabelas baseadas em arquivos como fragmentos identificados pela chave de propriedade**, em vez de regravar um arquivo JSON monolítico de toda a tabela. As linhas filhas são agrupadas sob a entidade proprietária do seu ciclo de vida e padrão de acesso: mensagens, memória, execuções de Agents e estado do jogo por chat; histórico de cards e galerias por personagem ou persona; entradas, pastas e vínculos de lorebook por lorebook; filhos de prompt por preset; e linhas sociais por conta ou publicação. Registros independentes usam um arquivo por chave primária. `message_swipes` é o único caso indireto e resolve a propriedade pela mensagem pai. `FILE_BACKED_TABLES` e `getFileTableShardStrategy()` em `file-table-rows.ts` são a referência; para downgrades seguros, o comando offline `unshard` em `scripts/protect-launcher-data.mjs` espelha a lista completa de tabelas, e um teste de regressão verifica se as duas listas coincidem.

O rastreamento de alterações funciona por fragmento, então uma descarga só toca nos proprietários modificados. Um fragmento cuja contagem de linhas chega a zero é apagado, em vez de ser gravado como uma matriz vazia. Os nomes de arquivo são codificados em porcentagem a partir da chave de propriedade, com alternativas por hash para nomes longos demais ou reservados. Essa codificação é um limite de segurança, pois perfis importados podem conter ids arbitrários. Um nome de arquivo apenas agrupa linhas; cada linha armazena as próprias chaves.

Na primeira inicialização de uma compilação com tabelas recém-fragmentadas, os arquivos monolíticos existentes migram automaticamente: as linhas são agrupadas por proprietário e gravadas em fragmentos; depois, o arquivo monolítico **e seu `.bak`** são renomeados para `.pre-shard`. Esses arquivos são o backup automático anterior à migração e o Engine nunca os apaga. Um marcador `.migrating` indica à recuperação após falha em qual cópia confiar: o arquivo monolítico é a referência até o marcador ser removido. Se uma compilação antiga recriar depois um arquivo monolítico ao lado dos fragmentos, os fragmentos são usados e o arquivo conflitante é isolado com um sufixo `.post-downgrade-` com data e hora, sem jamais ser mesclado. Linhas filhas órfãs vão para o fragmento `orphaned-rows` em vez de serem descartadas. Um manifesto escrito por um formato de armazenamento mais novo se recusa a carregar.

### Bibliotecas de cards (formato 12)

Personagens e personas compartilham um conjunto de tabelas: `characters`, `character_card_versions`, `character_images` e `character_groups`. A coluna `library` (`"character"` ou `"persona"`) indica em qual biblioteca um card ou grupo está. Listas, buscas e consultas por nome filtram por ela; leituras por id não, então um card ainda pode ser encontrado em qualquer biblioteca em que esteja. A API de persona (`/api/characters/personas/...`) é uma visão da biblioteca de personas: ela responde só por cards de persona, lista versões salvas como o snapshot plano de persona e grupos com `personaIds`, e informa `isActive: "false"` (a persona ativa fica nas configurações).

As rotas de lista de cards (`GET /api/characters`, `/catalog`, `/catalog/tags`, `/groups/list`) aceitam `?library=character|persona` e usam `character` por padrão. `POST /api/characters/:id/move` coloca um card na outra biblioteca sob o mesmo id, então as versões, a galeria e os chats dele continuam vinculados. Duas pastas são mantidas por biblioteca e acompanham o card: `avatar-models/<library>/<id>` e `gallery/<library>-videos/<id>` (`services/storage/card-library-folders.ts`). A movimentação as renomeia antes de gravar `library`, e cada inicialização devolve uma pasta que está na biblioteca errada à biblioteca do card dela (`reconcileCardLibraryFolders`). Restaurar uma versão salva de persona restaura o card inteiro, a menos que a versão seja exatamente o card reconstruído a partir dos campos planos dela, como toda versão migrada do formato 11 é; essas mantêm os campos exclusivos de card do card atual.

As rotas de card por id (`/api/characters/:id/...`) atendem a um card de qualquer biblioteca. As rotas de persona (`/api/characters/personas/:id/...`) continuam até que os pacotes de Agents deixem de usá-las: as rotas de galeria, clipes e versões delas são os mesmos handlers registrados para as rotas de persona (`registerCardMediaRoutes` em `characters.routes.ts`), e os salvamentos planos delas passam pelo codec de persona na mesma fila e com as mesmas verificações. Os salvamentos de um card esperam em uma única fila (`withCardUpdateQueue` em `characters.storage.ts`), qualquer que seja a rota de origem; a ordem das travas é fila, depois a trava do card ou do arquivo de avatar, depois a transação do store. Uma gravação em `data` de um card substitui configurações inteiras em vez de mesclar valores nelas (`WHOLE_VALUE_CARD_EXTENSIONS`, `null` limpa uma), e verifica novas cores, a pintura do tracker e o recorte de avatar para as duas bibliotecas; os valores que a gravação não muda não são verificados de novo, então um card com um valor armazenado antigo ainda pode ser salvo por inteiro. Uma versão salva cujo JSON armazenado não pode ser lido aparece na lista como um card vazio e não pode ser restaurada. O que um card possui nos chats segue o papel dele ali, não a biblioteca: uma exclusão limpa os vínculos de lorebook e as contas de Noodle dos dois tipos, e os clipes de cena e Card field alternatives dele contam os chats em que ele faz parte do elenco ou é o jogador. Criar (`POST /api/characters` com `library`), duplicar e exportar passam pela biblioteca do próprio card, então uma persona exportada pela rota de card é importada de volta como persona.

O formato 11 e os anteriores mantinham personas em `personas`, `persona_card_versions`, `persona_images` e `persona_groups`. Essas tabelas continuam registradas como `RETIRED_FILE_BACKED_TABLES` para a recuperação normal por arquivo poder carregá-las, e `mergeLegacyPersonaTables()` as mescla nas tabelas de personagem uma vez na inicialização, sem mudar os ids (`db/persona-library-migration.ts`). Um id que um personagem já usa bloqueia a inicialização com a página de armazenamento bloqueado antes de qualquer gravação; caso contrário, o manifesto sobe para 12, as linhas são gravadas nas tabelas de personagem, `storage/persona-library-merge.done` registra as chaves mescladas, e cada diretório antigo é mantido como `tables/<name>.pre-v12`. Os backups de perfil ainda levam personas nas quatro tabelas de persona, no formato 11, para uma instalação mais antiga poder importá-las; a importação as mapeia de volta (`services/backup/profile-card-tables.ts`).

### Entradas de resumo de chat (formato 13)

O formato 13 mudou de lugar as entradas de resumo de chat: elas ficam na tabela `chat_summary_entries`, uma linha por entrada, fragmentadas por `chatId`, em vez de ficarem em `metadata.summaryEntries` na linha do chat. `moveSummaryEntriesOutOfChatRows()` em `db/summary-entries-migration.ts` move para linhas as entradas que ainda estão nos metadados do chat, mescladas pelo id da entrada. A função roda a cada inicialização, não uma única vez, porque uma compilação no formato 12 grava as entradas de volta nos metadados após um downgrade. Um chat com falha é registrado e tentado de novo na próxima inicialização. Uma compilação no formato 12 mostraria o resumo compilado como uma única entrada inventada, por isso o formato foi elevado.

### Tabelas de pacotes agrupadas (formato 14)

`STORAGE_VERSION` é 14. Um pacote de capacidades pode registrar suas tabelas com `registerTables(tables, { groupRows: true })`. Uma tabela assim mantém as linhas em 32 arquivos por tabela, em vez de um arquivo por linha, porque uma tabela grande de pacote demora para abrir um arquivo de cada vez. Sem a opção, a tabela é armazenada como antes. Uma build de formato 13 não leria os arquivos novos e mostraria a tabela como vazia, e por isso o formato foi elevado.

`tables/<table>/` passa a conter de `group_0000.jsonl` a `group_0031.jsonl`, cada um com um `.bak` de mesmo conteúdo, além de `layout.marker` e sua cópia `layout.marker.bak`. O arquivo de uma linha é o hash FNV-1a da chave primária módulo 32 (`platform/grouped-table-files.ts`). Linhas cuja chave está ausente, vazia ou não é texto ficam em `orphaned-rows.json`.

Cada linha do arquivo é um registro: um CRC-32, uma tabulação e um JSON com um número crescente `n`, a chave `k` e a linha da tabela `r`. Um registro sem linha da tabela é uma exclusão. Um arquivo regravado começa com uma linha que informa o `n` até o qual ele está completo (`upTo`) e o número de bytes que vêm depois dela (`rest`), para que um arquivo cortado não seja tomado como completo. A regravação preenche essa linha com um espaço quando o arquivo novo teria o tamanho que o `.bak` já tem, para que uma regravação inacabada sempre apareça como uma diferença de tamanho. Um salvamento acrescenta ao fim do arquivo, sincroniza o arquivo e depois faz o mesmo com o `.bak`. Um arquivo é regravado a partir da memória, as duas cópias de forma atômica, quando passaria do dobro do tamanho dos dados ativos (ou de 64 KB), depois de uma falha de gravação ou sincronização e depois que um carregamento encontra danos. O carregamento usa o maior `n` de cada chave, pula uma linha danificada, lê o `.bak` quando o arquivo principal está danificado, cortado ou com tamanho diferente, e mantém uma cópia `.corrupt` de um arquivo com uma linha danificada que nenhuma outra cópia substitui. Os arquivos de grupo nunca são apagados.

A pasta decide o layout: uma pasta agrupada é lida e gravada como agrupada mesmo quando o pacote registra a tabela sem a opção. A opção apenas inicia uma conversão, que roda em segundo plano, uma tabela por vez:

1. Verificar o espaço livre. Se for pouco, a tabela continua em arquivos de linha e a próxima inicialização tenta de novo.
2. Elevar `manifest.json` e `manifest.json.bak` para 14 e gravar `layout.converting`.
3. Gravar o arquivo histórico `tables/<table>.json.pre-v14` a partir dos arquivos de linha como estão no disco, e depois os 32 arquivos de grupo a partir das linhas confirmadas. Enquanto isso, os salvamentos continuam gravando arquivos de linha.
4. Em um salvamento sem nenhuma transação aberta, acrescentar aos arquivos de grupo o que mudou desde então e depois gravar o marcador. A partir daí, os arquivos de grupo são a referência.
5. Apagar os arquivos de linha. Um arquivo de linha mais novo que o marcador é mantido, não é lido e é informado no log.

Uma tabela sem arquivos é agrupada desde o primeiro salvamento. A conversão e a exclusão dos arquivos de linha esperam enquanto um backup ZIP ou de pasta copia a pasta de armazenamento, e um backup ZIP leva um arquivo de grupo que está crescendo como ele está no momento em que é aberto.

Para restaurar um arquivo histórico, pare o servidor e esvazie `tables/<table>/`, mas mantenha `orphaned-rows.json` e `orphaned-rows.json.bak`, que guardam as linhas sem chave de texto e não estão no arquivo histórico. Coloque uma cópia do arquivo histórico na pasta com o nome `restored_archive.json` e inicie o servidor. O Engine só lê essa cópia quando a pasta não tem marcador de layout nem arquivos de linha. Ele grava as linhas direto em arquivos de grupo, também para uma tabela sem `groupRows`, e depois remove a cópia. Até o marcador ser gravado, é a cópia que é carregada, então uma restauração interrompida recomeça do início. Ao lado de um marcador ou de arquivos de linha, a cópia não é lida: o Engine a renomeia para `restored_archive.json.unused-<time>` e registra um aviso. O Engine lê um arquivo como uma única string, então um arquivo histórico com mais de cerca de 512 MB não pode ser restaurado desse modo. O arquivo histórico em si nunca é apagado automaticamente.

## Modelo de execução

A função `createFileNativeDB()` do arquivo `packages/server/src/db/file-backed-store.ts` carrega os snapshots das tabelas na memória durante a inicialização. O arquivo `db/file-table-store.ts` mantém as linhas na memória e executa as consultas e as transações sem importar nenhum módulo do Node, e o arquivo `platform/file-table-disk.ts` lê e grava os arquivos. O servidor lê e altera essas linhas pelas operações nativas de arquivo que o arquivo `db/file-query.ts` expõe. O arquivo `db/file-schema.ts` fornece metadados de tabela e de coluna à prova de colisão para as definições da pasta `db/schema/`.

A API fluente de `select`, `insert`, `update` e `delete` mantém os serviços de armazenamento enxutos, sem depender de um banco de dados externo nem de um ORM. Os filtros e as ordenações com suporte são objetos de expressão explícitos. Assim, a camada de armazenamento nunca faz parsing de strings de consulta.

As tabelas declaram chaves naturais com `fileTable(..., { uniqueBy: [...] })`. As inserções e as atualizações validam as chaves primárias e as chaves naturais declaradas contra a mudança candidata completa antes de alterar as linhas em memória. Se alguma restrição falhar, a tabela fica intacta. Uma regra pode incluir um predicado `when` quando a unicidade vale só para parte das linhas.

Os capability packages baixados podem trazer as próprias instâncias de tabela de arquivo. A camada de armazenamento resolve essas instâncias pelo nome de tabela registrado, depois de verificar a identidade dos objetos. Com isso, o código de armazenamento de um pacote usa as tabelas do Engine com segurança.

## Persistência e recuperação

As escritas marcam como sujas as tabelas afetadas. Um debounce curto agrupa as mudanças próximas, e um timer de segurança salva periodicamente o que ficou pendente. No desligamento controlado, Marinara espera as escritas ativas terminarem e depois persiste as linhas que mudaram durante essa escrita.

Marinara escreve cada snapshot em um arquivo temporário, força a gravação em disco e renomeia o arquivo de forma atômica. Antes da substituição, o snapshot íntegro anterior é atualizado como um arquivo `.bak`. Na inicialização, se o arquivo principal estiver ilegível, Marinara o recupera a partir do backup sempre que possível. Se nenhuma das duas cópias servir, Marinara põe os arquivos corrompidos em quarentena com um sufixo de data e hora e inicia vazia apenas aquela tabela, para que a interface continue acessível e a recuperação seja possível.

## Concessão de gravação

Só um processo do servidor grava em uma pasta de armazenamento por vez. Na inicialização, o store cria nela a pasta `.writer-lease`, com um `owner.json` que registra o PID do gravador, o ID do host, o ID de boot, o namespace de PID, o nome do host e um token aleatório, e a remove no desligamento. Um segundo processo que encontra uma concessão se recusa a iniciar com um `StorageWriterLeaseError`, a não ser que consiga provar que o gravador anterior não existe mais.

Para provar isso, o segundo processo primeiro precisa constatar que os dois rodaram na mesma máquina: um ID de host igual, a home privada do aplicativo Termux ou, quando um dos lados não tem ID de host, um armazenamento que só esta máquina alcança. No Linux e no Android, isso é um sistema de arquivos local. No Windows, é uma unidade `Fixed` (não um caminho de rede, removível ou UNC), e a concessão precisa vir de um gravador nativo do Windows com o nome deste computador. Uma concessão na mesma máquina é recuperada quando pertence a um boot anterior (no Windows, horários de boot com até 5 minutos de diferença contam como o mesmo boot), quando o socket de atividade dela não responde mais (Docker e Termux) ou quando o PID dela terminou ou (exceto na prova da unidade do Windows) agora pertence a um processo mais novo. O armazenamento compartilhado ou em rede continua travado, e o erro indica a concessão a remover manualmente depois que todos os processos forem parados.

`scripts/regressions/server/storage-writer-lock.regression.ts` cobre essas provas.

## Transações

As transações usam snapshots copy-on-write delimitados por `AsyncLocalStorage`. A tabela só é clonada quando a transação a altera pela primeira vez. Se o callback lançar um erro, apenas as tabelas alteradas por aquela transação são restauradas; as escritas concorrentes de outras partes continuam valendo.

## Como adicionar uma tabela

Ao adicionar dados persistentes:

1. Defina a tabela em `packages/server/src/db/schema/` com `fileTable` e os construtores de coluna nativos de arquivo.
2. Exporte a tabela no arquivo `db/schema/index.ts`.
3. Declare as chaves naturais com a opção de tabela `uniqueBy`.
4. Registre o nome da tabela em `FILE_BACKED_TABLES`; adicione a coluna pai estável a `SHARD_KEY_COLUMNS` quando as linhas precisarem ser agrupadas com um proprietário em vez de usar a chave primária.
5. Defina as relações em cascata ou de set-null no arquivo `file-table-rows.ts` quando for necessário. Uma tabela que mantém linhas por swipe de uma mensagem (uma coluna `swipeIndex`) entra em `SWIPE_KEYED_TABLES` em `services/storage/swipe-state.ts`, para que excluir um swipe descarte as linhas dele e renumere as seguintes, ou em `SWIPE_INDEX_EXEMPT_TABLES` com o motivo. A regressão de swipe-state falha até que ela esteja em uma das duas. Um estado que muda outras linhas enquanto o swipe dele está sendo mostrado entra na lista de handlers do swipe exibido em `chats.storage.ts`; esses handlers rodam dentro da transação da mensagem. Dois efeitos são gravados depois de ela ser confirmada, porque usam a fila de metadados do chat: as mudanças de variáveis do chat e de momento de acionar dos lorebooks que os handlers coletam (reaplicadas depois que as filas de mensagem são liberadas), e o inventário de Game mode, que `setActiveSwipe` e `removeSwipe` trocam por conta própria.
6. Inclua os metadados de coluna JSON no arquivo `services/mari-db/mari-db.service.ts` quando um campo de texto contiver JSON estruturado.
7. Confirme o comportamento de backup e de restauração do perfil.
8. Execute `pnpm check` e as regressões de armazenamento relevantes.

Mantenha as definições de tabela, os metadados de relação, a portabilidade do perfil e a validação do Mari DB alinhados na mesma alteração.
