# Chaves de recursos

Alguns comportamentos do servidor são opcionais. Você os ativa em **Settings → Advanced → Features** (Configurações → Avançado → Recursos). Todo botão liga/desliga começa desligado.

As alterações valem imediatamente, sem reiniciar o servidor nem recarregar a página.

<a id="overview"></a>

## Visão geral dos botões liga/desliga

| Chave | Identificador da configuração | Padrão | Variável de ambiente |
| --- | --- | --- | --- |
| **Reuse lorebook group picks** (seleções estáveis de lorebook) | `stableLorebookGroupPicks` | Desligado | `LOREBOOK_STABLE_GROUP_WINNERS` |
| **Retry provider connection errors** (repetir chamadas de provedor que falharam) | `providerRetry` | Desligado | `PROVIDER_RETRY_TRANSIENT_ERRORS` |
| **Lorebook and tool stats** (estatísticas de lorebooks e ferramentas) | `usageAndActivationStats` | Desligada | nenhuma |
| **Keep deleted Conversation messages** (recuperar mensagens de chat excluídas) | `messageTrash` | Desligado | nenhuma |
| **Vetores ativados para novos lorebooks** | `newLorebookVectors` | Desligado | `LOREBOOK_NEW_BOOK_VECTORS` |
| **Weighted shuffle** (Shuffle com pesos) | `weightedShuffle` | Desligada | nenhuma |

Pesquisar `features` nas configurações leva à seção.

## Chaves

<a id="stable-lorebook-picks"></a>

### Reutilizar seleções de grupos de lorebook

Identificador: `stableLorebookGroupPicks`. Variável de ambiente: `LOREBOOK_STABLE_GROUP_WINNERS`.

Ligada: um grupo de inclusão de lorebook mantém o mesmo vencedor no chat enquanto os candidatos correspondentes não mudarem. Outros chats e conjuntos de candidatos podem escolher de outra forma.

Desligada: o vencedor é sorteado novamente a cada geração.

<a id="retry-failed-provider-calls"></a>

### Repetir erros de conexão com o provedor

Identificador: `providerRetry`. Variável de ambiente: `PROVIDER_RETRY_TRANSIENT_ERRORS`.

Ligada: conexão recusada ou inacessível, ou erro de gateway 502/503, é repetido até duas vezes após uma breve espera aleatória, somente antes de qualquer texto chegar. Um 504 ou conexão interrompida nunca é repetido. Se a conexão tem fallback, Marinara não tenta de novo e usa o fallback imediatamente.

Desligada: apenas limites de taxa são repetidos.

### Estatísticas de lorebooks e ferramentas

Identificador: `usageAndActivationStats`. Sem variável de ambiente.

Ligada: depois que uma resposta é salva com sucesso, Marinara registra quais entradas de lorebook foram ativadas, para você poder ordenar e filtrar as entradas pelo uso no editor de lorebooks. O texto adicionado com **Continuar** não acrescenta registros de ativação.

Marinara também conta quantas vezes cada ferramenta personalizada é chamada e quantas vezes uma chamada falha. O editor de ferramentas mostra as contagens e os últimos cinco erros. Veja [Como uma ferramenta se sai nos seus chats](../extending/custom-tools.md#see-how-a-tool-does-in-your-chats).

Desligada: nada é registrado, e tanto o editor de lorebooks quanto o de ferramentas escondem as estatísticas.

<a id="recover-deleted-chat-messages"></a>

### Manter mensagens excluídas de Conversation

Identificador: `messageTrash`. Sem variável de ambiente.

Apesar do nome, este botão liga/desliga cobre chats de Conversation e de Roleplay.

Ligada: as mensagens de chat excluídas vão para a aba **Trash** (lixeira) da busca do chat. Use **Restore** (restaurar) ali em até 30 dias; depois disso, elas são removidas de vez. As mensagens de Game e as exclusões por rollback continuam permanentes.

Desligada: as mensagens excluídas são removidas na hora.

### Vetores ativados para novos lorebooks

Chave de configuração: `newLorebookVectors`. Variável de ambiente: `LOREBOOK_NEW_BOOK_VECTORS`.

Ligado: um novo lorebook começa com **Vetores** ativados, para que as entradas possam ser vetorizadas e encontradas pelo significado desde o início.

Desligado: um novo lorebook começa com **Vetores** desativados. As palavras-chave continuam funcionando, e você pode ativar **Vetores** no lorebook depois.

Esse botão liga/desliga define apenas o valor inicial dos lorebooks criados sem um valor próprio de **Vetores**: **Criar lorebook** (que mostra o botão liga/desliga para você poder alterá-lo para aquele lorebook), importações cujo arquivo não tem configuração própria e lorebooks feitos pelo Game mode ou pelo Lorebook Keeper. Os lorebooks existentes mantêm a própria configuração. Os lorebooks que a Professor Mari cria já começam com **Vetores** ativados.

### Shuffle com pesos

Identificador: `weightedShuffle`. Sem variável de ambiente.

Ligada: cada modelo do conjunto do Shuffle tem um peso, e um modelo com peso maior é sorteado com mais frequência. As caixas de peso aparecem ao lado dos modelos na lista do Shuffle no seletor de modelo de um chat. Veja [Como sortear alguns modelos com mais frequência](../connections/organizing-connections.md#pick-some-models-more-often).

Desligada: todos os modelos do conjunto têm a mesma chance. Os pesos salvos são mantidos.

## Precedência

1. **Variável de ambiente.** Quando definida, prevalece sobre a chave salva, tanto para ligar quanto desligar. Settings mostra a chave bloqueada com o nome da variável. Um valor vazio conta como não definido.
2. **Botão liga/desliga salvo.** O valor salvo em **Settings → Advanced → Features**.
3. **Padrão.** Desligada.

| Variável | Controla | Valores |
| --- | --- | --- |
| `LOREBOOK_STABLE_GROUP_WINNERS` | Reutilizar seleções de grupos de lorebook | `true`, `1`, `yes` ou `on` ativam. Qualquer outro valor desativa. |
| `PROVIDER_RETRY_TRANSIENT_ERRORS` | Repetir erros de conexão com o provedor | `true`, `1`, `yes` ou `on` ativam. Qualquer outro valor desativa. |
| `LOREBOOK_NEW_BOOK_VECTORS` | Vetores ativados para novos lorebooks | `true`, `1`, `yes` ou `on` ligam. Qualquer outro valor desliga. |

As variáveis são lidas em cada verificação, portanto mudanças no `.env` não exigem reinício.

## Para desenvolvedores

<a id="where-the-settings-are-stored"></a>

Todos os botões liga/desliga são salvos juntos na configuração `features` do aplicativo, um objeto JSON de booleanos. Só são armazenados valores diferentes do padrão. Uma chave ausente, um objeto vazio ou um valor ilegível significam o padrão: todos os botões desligados. O servidor mantém uma cópia em memória, e qualquer gravação na linha `features` atualiza essa cópia na hora. A API é `GET` e `PUT /api/app-settings/features`. `PUT` substitui o objeto inteiro e rejeita chaves desconhecidas e valores que não sejam booleanos.

O registro é `packages/shared/src/schemas/feature-settings.schema.ts`: nomes e padrões. Adicione a chave em `FEATURE_SWITCH_NAMES`, `FEATURE_SWITCH_DEFAULTS` e `featureSettingsSchema`, forneça rótulo e ajuda em `settings.features.<key>` no catálogo inglês (ou em outro nome listado em `TEXT_KEYS`, em `FeatureSwitchesSettings.tsx`) e inclua em `SERVER_SWITCHES` de `packages/client/src/components/panels/settings/FeatureSwitchesSettings.tsx` para aparecer em Settings. No servidor, verifique com `isFeatureEnabled("<key>")` de `packages/server/src/services/features/feature-settings.ts`. No cliente, use `useFeatureEnabled("<key>")` de `packages/client/src/hooks/use-feature-settings.ts`.

## Guias relacionados

- [Visão geral das configurações](settings-overview.md)
- [Referência de configuração do servidor](../CONFIGURATION.md#feature-switches)
- [Ações de mensagem](../chats/messages.md)
