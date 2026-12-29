# Prompt overrides para imagem e vídeo

Quando Marinara cria uma imagem ou um clipe de vídeo, escreve um prompt para o modelo de imagem ou vídeo a partir de um modelo de texto. As substituições de prompt permitem editar esses modelos de texto para mudar como retratos, selfies, sprites, arte de cena, storyboards ou clipes de vídeo são descritos ao modelo.

Esses modelos de texto afetam só imagens e vídeo, exceto os dois modelos **Noodle timeline**, que mudam como as postagens do Noodle são escritas. Para mudar o que é enviado ao modelo de chat, edite um preset: veja [Editor de presets e gerenciador de prompts](../prompts/presets.md).

Um sprite é uma arte do personagem, como uma expressão ou uma pose. Um storyboard é um conjunto de quadros ilustrados de um turno do Game mode ou de um episódio de Roleplay concluído.

Antes de começar: os Prompt overrides só importam para os recursos que geram imagens ou vídeos, e esses recursos precisam antes de uma conta de geração de imagens ou de vídeos. Sem ela, o modelo de prompt nunca é usado. Veja [Provedores de geração de imagens e configuração](image-providers.md) e [Geração de vídeo de cena](scene-video.md).

## Encontrar os editores

Abra **Settings → Images & video → Prompt overrides** (Configurações → Imagens e vídeo → Substituições de prompt). Clique no título de um editor para expandi-lo.

| Editor | Modelos que ele cobre |
| --- | --- |
| **Video prompt templates** (modelos de prompt de vídeo) | Vídeos de cena do Game e da galeria, mensagens de vídeo do Conversation, clipes de personagem das chamadas do Conversation, retratos animados de expressão. |
| **Image prompt templates** (modelos de prompt de imagem) | Selfies do Conversation, retratos de NPC do Game, arte de cena, prompts de storyboard, o modelo **Noodle post image**, as imagens dos botões **Generate with AI** (gerar com IA) dos editores e outros construtores de imagem. |

## Editar um modelo

1. Abra um editor.
2. Escolha um modelo em **Prompt to customize** (prompt a personalizar). A lista depende do editor.
3. Confira a etiqueta de status ao lado e leia a descrição curta abaixo do menu suspenso.
4. Em **Available variables** (variáveis disponíveis), clique em uma etiqueta de variável para inseri-la. As variáveis têm a forma `${charName}`.
5. Edite o texto na caixa **Template** (modelo).
6. Confira **Preview with example values** (pré-visualizar com valores de exemplo) para ver como Marinara preenche o modelo.
7. Corrija qualquer aviso **Unknown variables** (variáveis desconhecidas). Um nome que não esteja na lista **Available variables** não é preenchido.
8. Clique em **Save** (salvar).

Aparece "Prompt override saved", e a etiqueta muda para **Custom active**.

| Etiqueta de status | Significado |
| --- | --- |
| **Default** | Nenhum modelo próprio está salvo. |
| **Custom active** | O modelo que você salvou está em uso. |
| **Custom paused** | O modelo está salvo, mas desativado. |

## Manter um modelo sem usá-lo

Desative a opção **Use custom template** (usar modelo personalizado), abaixo da prévia, e clique em **Save**. Marinara usa o modelo embutido, mantém as suas alterações e mostra **Custom paused**.

## Voltar ao modelo embutido

Clique em **Reset to default** (restaurar o padrão). Se houver uma substituição salva, Marinara pede que você confirme. A etiqueta volta para **Default**.

## Modelos dos botões Generate with AI dos editores

Os botões **Generate with AI** dos editores de personagem, persona, guarda-roupa, sprites e lorebook usam, cada um, um modelo do editor **Image prompt templates**:

| Botão | Modelo |
| --- | --- |
| Avatar → **Generate with AI** | **Character avatar portrait** |
| **Wardrobe** (guarda-roupa) → **Images** (imagens) de um item → **Generate with AI** | **Wardrobe outfit picture** |
| **Character sheet** (ficha do personagem) → **Generate with AI**, ou **Gallery** (galeria) → **Generate with AI** → **Character sheet** | **Character reference sheet** |
| **Gallery** → **Generate with AI** → **Background** (plano de fundo) | **Character gallery Background** |
| **Gallery** → **Generate with AI** → **Sticker sheet** (folha de stickers) | **Character sticker sheet** |
| **Gallery** → **Generate with AI** → **Emoji sheet** (folha de emojis) | **Character emoji sheet** |
| Editor de lorebook → capa → **Generate with AI** | **Lorebook cover** |
| **Sprites** → **Full-body** (corpo inteiro) → **Generate sprites** (gerar sprites) | **Full-body sprite framing**, adicionado depois do modelo do sprite de corpo inteiro |

**Character avatar portrait** e **Wardrobe outfit picture** são o prompt de imagem ao qual as tags do seu perfil de estilo são adicionadas. `${appearance}` é a aparência informada na janela **Generate with AI**. Para um item do guarda-roupa, é o personagem usando o item. Marinara só envia a aparência se o seu modelo contiver `${appearance}`. O texto embutido depende da **Prompt grammar** (gramática do prompt) do seu perfil de estilo de imagem. Com **Natural language** ou **Hybrid**, e com o perfil de estilo **Off** (desativado), é uma frase. Com **Tags** ou **Danbooru tags**, são tags. Quando o perfil já tem as próprias tags de avatar, o modelo de avatar embutido para uma gramática de tags contém só `${appearance}`. Um modelo que você salva é enviado como você o escreveu, seja qual for a gramática. As tags que o seu perfil de estilo já adiciona, como `upper body`, não são enviadas duas vezes. Veja [Perfis de estilo de imagem](style-profiles.md).

O modelo **Full-body sprite framing** pode ser salvo em branco. Se o enquadramento estiver em branco, Marinara não acrescenta texto de enquadramento depois do prompt do sprite. As tags negativas de corpo inteiro, como `cropped legs`, continuam.

## Guias relacionados

- [Provedores de geração de imagens e configuração](image-providers.md)
- [Geração de vídeo de cena](scene-video.md)
- [Perfis de estilo de imagem](style-profiles.md)
- [Configurações do Noodle e transferência para os chats](../agents/noodle-settings.md)
- [Editor de presets e gerenciador de prompts](../prompts/presets.md)
- [Parâmetros de geração](../prompts/generation-parameters.md)
