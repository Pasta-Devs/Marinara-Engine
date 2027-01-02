# Repositórios de agentes e External extensions

Marinara instala seus agentes oficiais de um catálogo confiável. Este guia trata das outras fontes: arquivos de agentes de outras pessoas, repositórios do GitHub de agentes e conjuntos de regras de Game mode, e extensões de terceiros. Todas ficam desativadas até você permiti-las, porque executam prompts ou código que ninguém verificou.

<a id="how-installed-agent-packages-are-kept"></a>

## Como os pacotes de agentes instalados são mantidos

Instale agentes oficiais opcionais pelo aplicativo: **Agents → Agent organizer** (agentes → Organizador de agentes). Marinara escolhe o catálogo [Pasta-Devs/Marinara-Agents](https://github.com/Pasta-Devs/Marinara-Agents) que corresponde à sua versão principal.

- **Atualizações:** Marinara pergunta antes de baixar uma nova versão de um pacote instalado. **Not now** (agora não) mantém a versão atual, e você ainda pode clicar em **Update** (atualizar) mais tarde no Agent organizer. Uma instalação nova não tem pacotes.
- **Onde os pacotes ficam:** `DATA_DIR/capability-packages`. Volumes do Docker, pastas de dados personalizadas, backups e atualizações normais os preservam. Isso vale para o aplicativo para computador, Docker e Termux. Um navegador em outro dispositivo, como o Safari em um iPhone, usa os pacotes do Marinara que ele abre. Quando o [aplicativo para iPhone e iPad](../installation/iphone-app.md) roda Marinara por conta própria, ele só executa pacotes do catálogo oficial que foram baixados nesse dispositivo.
- **Uso do disco:** Marinara mantém a versão atual e a anterior de cada pacote e exclui as versões mais antigas e as cópias temporárias em `DATA_DIR/capability-runtime-snapshots`. Os dados dos pacotes nunca são excluídos.
- **Sem internet:** Os pacotes instalados continuam funcionando na versão que têm quando o GitHub está inacessível, uma atualização é recusada ou a verificação falha.

Antes de instalar um agente, confira os pacotes obrigatórios em **Content packs** (Pacotes de conteúdo) e o tamanho total do download em **Size** (Tamanho). Para adicionar um pacote opcional depois, clique em **Download pack** (Baixar pacote) na página do agente. Se o download parar, tente de novo. O Marinara reutiliza os arquivos que já verificou. **Remove pack** (Remover pacote) remove o pacote para todos que usam este mecanismo e mantém seus jogos salvos.

<a id="allow-custom-agent-imports"></a>

## Permitir importações de agentes personalizados

Arquivos, pastas e repositórios externos de agentes ficam bloqueados. Para permiti-los, ative **Allow custom agent imports** (permitir importações de agentes personalizados) em **Settings → Advanced → Danger zone** (Configurações → Avançado → Zona de perigo). Isso não exige variável de ambiente. Os controles de importação ficam desativados até você fazer isso.

Cada importação mostra primeiro os recursos solicitados pelo agente, e cada permissão precisa da sua aprovação. Desligar o botão liga/desliga interrompe os agentes importados. Os agentes criados no Marinara e os pacotes oficiais não são afetados. Para ver as etapas de importação e o que Marinara remove de um agente importado, veja [Importar e exportar agentes](custom-agents.md#import-and-export-agents).

<a id="add-a-custom-agent-repository"></a>

## Adicionar um repositório de agentes personalizados

Os repositórios ficam desativados por padrão porque seus prompts e ferramentas não foram verificados.

1. No computador que executa Marinara, defina `ENABLE_CUSTOM_AGENT_REPOS=true` no `.env`. Veja [Editar o arquivo .env](../CONFIGURATION.md#edit-the-env-file).
2. Ative **Allow custom agent imports** em **Settings → Advanced → Danger zone**.
3. Abra **Agents → Agent organizer → Custom sources** (agentes → Organizador de agentes → Fontes personalizadas) e informe o endereço de um repositório público do GitHub. Só são aceitas URLs da raiz de repositórios do GitHub.
4. Confira a prévia e confirme para adicionar a fonte.

A sincronização é manual. Marinara nunca clona nem consulta repositórios em segundo plano. Aplicar alterações posteriores de uma fonte também exige a sua confirmação.

### O que um repositório pode conter

Um repositório pode conter agentes, conjuntos de regras de Game mode ou ambos. Na raiz:

- `agents.json` é um array no formato de agente para download:

  ```json
  [
    {
      "id": "continuity-helper",
      "name": "Continuity Helper",
      "description": "Checks recent turns for contradictions.",
      "phase": "post_processing",
      "enabledByDefault": false,
      "category": "writer",
      "defaultPromptTemplate": "Check {{messages}} for continuity errors."
    }
  ]
  ```

- `rulesets` guarda um conjunto de regras por arquivo `.json`, até 32 arquivos de 512 KB. Só são lidos os arquivos diretamente dentro dessa pasta. A prévia lista o nome, a versão e a abrangência de cada conjunto de regras. O texto de Game Master de um conjunto de regras vai para o modelo em toda partida que o usa, então instale apenas de pessoas em quem você confia.

Os conjuntos de regras importados recebem o nome do proprietário do repositório, como `alice/my-5e`, para nunca usarem um nome oficial. Todas as versões são mantidas, e uma partida continua usando a versão exata com que começou. Se a mesma versão chegar com conteúdo diferente, Marinara mantém a instalada e orienta você a pedir ao autor que aumente o número da versão. Um arquivo que Marinara não consegue ler é listado com o motivo e ignorado.

### O que uma sincronização muda

Na sincronização, os valores remotos de prompt, configurações e ferramentas substituem os valores gerenciados pelo repositório mostrados na prévia. Suas escolhas de conta e imagens continuam locais. Se um agente for removido do repositório, sua cópia continua como um agente local normal e perde apenas o vínculo com o repositório. Remover uma fonte faz o mesmo com os agentes dela, e seus conjuntos de regras continuam instalados.

## Permitir que um agente leia sua própria saída anterior

Agentes personalizados podem ativar **Previous output** (saída anterior) em **Context sources** (fontes de contexto) para ler sua própria última saída bem-sucedida, incluindo um campo privado de contexto JSON. Veja [Outras configurações](custom-agents.md#other-settings).

<a id="allow-external-extensions"></a>

## Permitir External extensions

Importações de extensões de terceiros precisam de duas autorizações: `ENABLE_EXTERNAL_EXTENSIONS=true` no `.env` (a permissão do operador do servidor) e **Allow third-party extension imports** (permitir a importação de extensões de terceiros) em **Settings → Advanced → Danger zone** (a sua aceitação). A seção **External extensions** (extensões externas) aparece então em **Settings → Addons**. Para ver as etapas, os formatos de arquivo e os riscos de **Full page access** (acesso total à página), veja [Permitir importações de terceiros](../extending/personal-extensions.md#allow-third-party-imports).

## Guias relacionados

- [Agentes: ajudantes de IA para os seus chats](agents-overview.md)
- [Criar agentes personalizados](custom-agents.md)
- [Personal extensions](../extending/personal-extensions.md)
- [Referência de configuração do servidor](../CONFIGURATION.md#privileged-apis-admin_secret)
