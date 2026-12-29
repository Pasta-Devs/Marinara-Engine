# Galerias de personagem e de persona

A **Gallery** (galeria), parte da seção **Images** (imagens) dos editores de personagem e de persona, armazena imagens e vídeos junto de um personagem ou de uma persona, para que não sejam excluídos quando você excluir chats. Use a seção para fichas de referência, variações de roupa e pacotes de imagens importados. Você também pode criar novas imagens com IA e marcar uma imagem da galeria como emoji ou sticker (figurinha) personalizado.

## Encontre a galeria

Todo personagem e toda persona tem a própria galeria. Abra o personagem no Character Editor (editor de personagem) ou a persona no Persona Editor (editor de persona) abra a seção **Images** e depois clique em **Gallery** no topo. A galeria de um personagem tem o título **Character Gallery**, e a de uma persona, **Persona Gallery**. As duas funcionam do mesmo jeito.

A galeria tem duas sub-abas:

- **Images** guarda as imagens que você envia ou cria com IA.
- **Videos** guarda os vídeos que você envia, mais os vídeos de cena e os trechos de chamada de vídeo ligados a este personagem.

A **Gallery** do próprio chat, em **Chat Settings** (configurações do chat), é outro recurso. Ela guarda as ilustrações de cena e os anexos gerados daquele chat. Deixe lá a arte temporária de cena e aqui a arte que você quer manter por mais tempo. Veja [A seção Gallery](../media/scene-backgrounds.md#the-gallery-section).

### Adicionar imagens

1. Abra **Images → Gallery** e selecione **Images**.
2. Arraste os arquivos de imagem para **Upload Character Images** (enviar imagens do personagem) ou clique nessa caixa para escolher os arquivos. Em uma persona, a caixa mostra **Upload Persona Images**.
3. Espere o upload terminar. As novas imagens aparecem na grade.

Clique em uma imagem para vê-la maior. Cada miniatura tem um controle de download e um de exclusão.

### Adicionar vídeos

1. Abra **Images → Gallery** e selecione **Videos**.
2. Arraste os arquivos de vídeo para **Upload Character Videos** (enviar vídeos do personagem) ou clique nessa caixa para escolher os arquivos. Em uma persona, a caixa mostra **Upload Persona Videos**.
3. Espere o upload terminar.

Os tipos compatíveis são MP4, WebM e MOV. Os vídeos mais recentes aparecem primeiro. Para ver quais vídeos de cena e trechos aparecem para cada personagem, veja [Quais vídeos aparecem na lista](#which-videos-are-listed).

## Criar imagens com IA

**Gerar com IA** na Galeria cria novas imagens para este personagem ou esta persona com a sua conexão de geração de imagens. Escolha o que criar em **Tipo**:

| Tipo                                  | O que você recebe                                                                                                               |
| ------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| **Ficha de personagem**               | Uma ficha de referência, salva do mesmo jeito que na seção **Ficha de personagem**.                                             |
| **Plano de fundo**                    | Uma imagem ampla de um lugar, criada a partir do cenário do card. Ela é salva na Galeria e marcada como plano de fundo de chat. |
| **Sticker sheet** (folha de stickers) | Uma imagem com vários stickers, recortada para deixar um sticker por imagem.                                                    |
| **Emoji sheet** (folha de emojis)     | O mesmo, com pequenos emojis de rosto.                                                                                          |

Antes de começar: adicione uma conexão de geração de imagens.

1. Abra **Imagens → Galeria** e clique em **Gerar com IA**.
2. Escolha um **Tipo** e edite o prompt se quiser uma aparência ou um lugar diferente.
3. Para uma folha de stickers ou emojis, liste os nomes em **Stickers to draw** (stickers para desenhar) ou **Emoji to draw** (emojis para desenhar), separados por vírgulas. Cabem até 16 em uma folha.
4. Stickers e emojis podem ser desenhados a partir do avatar ou da [Character Sheet](sprites.md#character-sheet): marque a caixa da imagem que você quer.
5. Clique em **Gerar**.
6. Clique em **Save as Background** (salvar como plano de fundo), **Save Stickers** (salvar stickers) ou **Save Emoji** (salvar emojis), ou em **Salvar como ficha de personagem**.

### Corrigir o recorte de uma folha

Depois que uma folha de stickers ou emojis é gerada, cada sticker é encontrado pelo contorno, o fundo verde é removido e ele aparece em uma miniatura própria com o nome. Em um modelo que desenha imagens transparentes (veja [Fundos transparentes](../media/image-providers.md#transparent-backgrounds)), a folha é solicitada com fundo transparente, usando o verde apenas como alternativa, e uma folha que chega transparente mantém as bordas como foram desenhadas. Os stickers salvos têm no máximo 512 por 512 pixels e os emojis, no máximo 256 por 256, e cada um recebe uma tag com o nome.

- Clique em uma miniatura para mantê-la ou ignorá-la. As miniaturas ignoradas não são salvas.
- Edite o nome abaixo de uma miniatura para renomeá-la.
- Clique em **Recut with a box** (recortar com um retângulo) em uma miniatura para colocar um retângulo na folha inteira. Arraste o retângulo, puxe os cantos ou desenhe um novo retângulo ao redor do sticker e clique em **Use this box** (usar este retângulo).
- Clique em **Add a sticker** (adicionar um sticker) ou **Add an emoji** (adicionar um emoji) para recortar um que não foi identificado.
- Clique em **Cut again** (recortar novamente) para reiniciar o recorte e desfazer os seus retângulos.

### Escrever o prompt inteiro

O prompt enviado ao modelo de imagem é montado a partir dos campos da caixa de diálogo. Para mudar todo o prompt, por exemplo, para pedir stickers de coisas de que o personagem gosta, e não só do personagem, clique em **Edit full prompt** (editar o prompt completo). Ele é enviado exatamente como você o escreve. As mudanças nos outros campos só são incluídas quando você clica em **Rebuild** (reconstruir), que também substitui as suas edições. Clique no botão de fechar ao lado de **Rebuild** para voltar ao prompt montado.

## Marcar uma imagem da galeria como emoji ou sticker personalizado

<a id="manage-a-tagged-image"></a>

Qualquer imagem da galeria pode virar um emoji personalizado (uma pequena imagem no meio do texto, escrita como `:name:`) ou um sticker (uma imagem maior em bloco, escrita como `sticker:name:`) para chats de Conversation Mode. Clique no pequeno botão de etiqueta no canto superior esquerdo da imagem (dica **Tag as emoji or sticker**, marcar como emoji ou figurinha), depois em **Make emoji** (criar emoji) ou **Make sticker** (criar sticker). Para os passos completos, nomes e limites de tamanho, veja [Marcar uma imagem da galeria como emoji ou sticker](../conversation/emoji-stickers-gifs.md#tag-a-gallery-image-as-an-emoji-or-sticker).

Um emoji ou sticker marcado na galeria funciona só para aquele personagem ou persona, em chats de Conversation Mode que incluam esse personagem ou persona.

<a id="describe-pictures"></a>

## Descrever imagens

Qualquer imagem da galeria pode ter uma descrição curta do que mostra. Os chats de Conversation usam as descrições dos emojis e stickers marcados para escolher quais oferecer (veja [Descreva emojis e stickers](../conversation/emoji-stickers-gifs.md#describe-emojis-and-stickers)). A descrição é salva com a imagem e incluída em uma exportação **Marinara Native**.

- Para escrever uma, clique no botão de tag no canto superior esquerdo da imagem e escolha **Add description** (adicionar descrição), ou **Edit description** (editar descrição) para alterá-la.
- Para a IA escrever as descrições, clique em **Select images** (selecionar imagens), escolha as imagens e depois clique em **Describe with AI** (descrever com IA). O modelo **Image reading** (leitura de imagens) examina cada uma e escreve uma descrição curta. Se algumas já tiverem descrição, escolha descrever apenas as que não têm ou todas novamente.

Antes de começar: as descrições por IA precisam de um modelo que consiga ler imagens. Marinara usa o modelo **Image reading** se você definir um na aba **Jobs** (tarefas) de **Connections** (Conexões); caso contrário, usa o modelo dos seus agentes. São enviadas até 8 imagens por vez, então uma seleção grande demora um pouco.

A galeria do próprio chat tem o mesmo botão **Describe with AI** no modo de seleção.

<a id="reuse-a-gallery-image-in-messages-and-greetings"></a>

## Reutilizar uma imagem da galeria em mensagens e saudações

Qualquer imagem da galeria de um personagem pode aparecer dentro do texto do chat: em uma saudação, em uma mensagem de exemplo ou em uma mensagem que o personagem envia. Passe o mouse sobre uma imagem da galeria e clique em **Copy image reference** (o ícone de link). Isso copia um trecho de Markdown para colar onde o personagem fala:

```text
![sunset selfie](card://self/gallery/k3m2xq7.png)
```

`self` significa o personagem que está falando aquela mensagem. Quando a mensagem aparece, Marinara troca `self` por esse personagem e carrega a imagem da galeria dele.

Funciona em:

- **First Message**, **Alternate Greetings** e **Example Dialogue** no card de personagem. A pré-visualização de Markdown do campo mostra a imagem enquanto você edita.
- Qualquer mensagem que um personagem envia, no Roleplay e no modo Conversation.
- Chats em grupo. Em uma resposta com vários falantes, `self` é resolvido para cada falante. Se a galeria do falante não tiver o arquivo, Marinara procura nos outros personagens do chat, na ordem do chat. Se dois personagens tiverem o mesmo nome de arquivo, a imagem do próprio falante prevalece.

Não funciona em:

- **As suas próprias mensagens**. Elas não têm personagem falante, então uma referência `self` aparece como imagem quebrada. Para publicar você mesmo a imagem de um personagem, digite na caixa de busca da **Gallery** (galeria) do chat e clique na imagem. Isso escreve a forma completa `card://characters/<id>/...`.
- **Mensagens do sistema**. Elas não mostram imagens de Markdown, então a referência aparece como texto.
- **Galerias de persona**. As suas mensagens não têm falante, então use a forma de persona `card://personas/<id>/gallery/<file>`.

Um link completo contém o id interno do personagem, e os ids são gerados de novo quando um personagem é importado, então os links completos quebram para qualquer pessoa com quem você compartilhe o personagem. A forma `self` não contém id. Ela continua funcionando depois de uma exportação e importação **Marinara Native**, porque a exportação inclui as imagens da galeria com os nomes dos arquivos. As exportações **Compatible PNG Card** e **Compatible JSON** não incluem a galeria, então nenhuma referência de galeria funciona depois de um compartilhamento desse jeito. Essas duas exportações também substituem as imagens de saudações que você salvou localmente pelos links originais da web. Use **Marinara Native** quando um personagem usar imagens da galeria.

<a id="save-web-images-from-greetings"></a>

### Salvar imagens da web das saudações

Muitos cards mostram imagens de outros sites nas saudações, e esses links podem quebrar. Quando **First Message** ou **Alternate Greetings** mostram imagens da web, a seção **Greetings & dialogue** (diálogo e saudações) tem um botão **Save images locally** (salvar imagens localmente).

1. Abra a seção **Greetings & dialogue**.
2. Clique em **Save images locally**. Marinara baixa as imagens para a galeria e troca cada link por uma referência `card://self/gallery/...`.
3. Clique em **Save** (salvar) para manter os novos links.

Nada é baixado até você clicar no botão. Só são salvas imagens PNG, JPEG, GIF e WebP de até 10 MB e 40 megapixels. Links para o seu próprio computador ou para a sua rede doméstica são recusados. Uma imagem que não pode ser salva mantém o link da web, e um aviso explica o motivo.

**Restore web links** (restaurar links da web) devolve os links originais às saudações. As cópias salvas ficam na galeria até você excluí-las. Imagens de lorebooks não estão incluídas.

<a id="which-videos-are-listed"></a>

## Quais vídeos aparecem na lista

A sub-aba **Videos** lista os vídeos de cena gerados em chats com este personagem e os trechos de chamada de vídeo. As galerias que listam um vídeo dependem da origem do vídeo:

- Uma mensagem de vídeo do Conversation aparece na lista dos personagens que ela mostra: o que a enviou e qualquer um que ela cite pelo nome. Basta o primeiro nome quando ninguém mais no chat tem o mesmo, desde que ele esteja escrito com letra maiúscula. Todos do chat entram quando o texto pede uma foto ou selfie em grupo. Nomes entre aspas não contam.
- A galeria da sua persona só lista um trecho quando ele cita a sua persona.
- Os vídeos mais antigos, e os vídeos de chats de Roleplay e Game Mode, aparecem para todos os personagens e para a persona do chat deles.

## Guias relacionados

- [Criando e editando personagens](creating-and-editing-characters.md)
- [Personas](personas.md)
- [Emojis, stickers e GIFs personalizados](../conversation/emoji-stickers-gifs.md)
- [Planos de fundo de cena e a galeria](../media/scene-backgrounds.md)
