# Game mode: configurações da história

Quatro configurações decidem o que a história de um jogo pode conter e o quanto ela pode ser pesada: a classificação de conteúdo, o estilo da história, a violência e os limites de conteúdo. Defina-as ao criar um jogo e mude todas, exceto a classificação de conteúdo, enquanto joga.

<a id="story-style-violence-and-content-boundaries"></a>

## Estilo da história, violência e limites de conteúdo

As configurações ficam na etapa **World** (mundo) do assistente de configuração, juntas em **Content rating (sexual content)** (classificação de conteúdo: conteúdo sexual). Você pode mudar todas, exceto a classificação de conteúdo, depois que o jogo começa. Veja [Mudar durante um jogo](#change-them-during-a-game).

| Configuração | Padrão | O que decide |
| --- | --- | --- |
| **Content rating (sexual content)** | SFW | **SFW**: romance e afeto, e as cenas de sexo ficam implícitas. **NSFW**: as cenas de sexo podem ser escritas de forma explícita. Essa configuração afeta apenas o conteúdo sexual. |
| **Story style** (estilo da história) | Standard | **Standard** (padrão): erros e azar trazem consequências reais. **Gentle** (suave): desafios reais, mas os contratempos não escalam para punição ou trauma. |
| **Violence** (violência) | Serious (SFW) ou Graphic (NSFW) | **Mild** (leve), **Serious** (séria) ou **Graphic** (gráfica): como a violência é mostrada. Começa em **Serious** para SFW e **Graphic** para NSFW, que é o que cada classificação sempre significou. |
| **Content boundaries** (limites de conteúdo) | Nenhum | Assuntos que você nunca quer na história, um por linha, como `harm to animals`. |

<a id="the-gentle-story-style"></a>

## O estilo de história Gentle

Escolha **Gentle** se quiser aproveitar a história e seus personagens sem que o GM (o Game Master, a IA que conduz o jogo) puna cada deslize. Com **Gentle**:

- Os contratempos custam tempo, reputação, recursos ou um desvio de caminho. O GM não pune você com ferimentos, humilhação, a perda de alguém de quem você gosta ou um trauma para o qual você não conduziu a história.
- O GM só pede um teste de perícia quando a própria habilidade ou escolha do personagem importa. Ele nunca faz uma rolagem contra algo que o personagem não pode controlar, como uma deficiência, uma condição, seu corpo ou seu passado. Veja [Testes de perícia em um jogo Gentle](dice-and-skill-checks.md#skill-checks-in-a-gentle-game).
- O mundo é planejado com acolhimento: os arcos da história nascem tanto de esperanças e relações quanto de dores do passado, e as reviravoltas surpreendem você em vez de trair sua confiança.

**Gentle** substitui só as instruções embutidas do GM. Se você escreveu seu próprio **GM prompt** (prompt do GM), o GM mantém seu texto. O combate, o dano e a configuração de dificuldade funcionam do mesmo jeito nos dois estilos.

<a id="content-boundaries"></a>

## Limites de conteúdo

Escreva um assunto por linha, até 40 assuntos e 2.000 caracteres no total. Tudo que passar de qualquer um dos limites é ignorado. O GM trata cada assunto como um limite absoluto, acima da classificação, do tom, da personalidade de qualquer personagem e da trama. Ele não menciona esses assuntos, não os usa como ameaça, reviravolta ou passado, nem faz alusões a eles. Se você mesmo mencionar um, o GM é breve e segue adiante. Os limites funcionam nos dois estilos de história e nas duas classificações, e suas próprias diretrizes de classificação não podem removê-los.

> **Nota:** A história é escrita por um modelo de IA, então Marinara não pode garantir que um assunto listado nunca apareça. Se um aparecer, dê swipe ou edite a resposta.

<a id="edit-the-rating-guidelines"></a>

## Editar as diretrizes da classificação

Abaixo dos botões de classificação, expanda **Edit rating guidelines** (editar as diretrizes da classificação) para ver o texto que o GM recebe para a classificação, a violência e o estilo de história escolhidos. Edite-o para definir suas próprias regras de conteúdo para este jogo ou clique em **Reset to default** (redefinir para o padrão) para voltar ao texto embutido. Se você deixar o texto sem alterações, ele se atualiza para acompanhar a classificação, a violência e o estilo que escolher.

<a id="change-them-during-a-game"></a>

## Mudar durante um jogo

Abra **Chat settings → Prompt preset** (Configurações do chat → Preset de prompt). Para um jogo, esta seção também tem **Story style**, **Violence**, **Content boundaries** e **Rating guidelines** (diretrizes da classificação). As mudanças valem a partir do próximo turno. A classificação de conteúdo em si fica fixa depois que o jogo é criado.

Um preset de prompt também pode levar um estilo de história, um nível de violência e limites, para você reutilizá-los em todos os jogos. Veja [Configurações da história de Game](../prompts/presets.md#game-story-settings).

## Guias relacionados

- [Game mode: primeiros passos](getting-started.md)
- [Game mode: dados e testes de perícia](dice-and-skill-checks.md)
- [Editor de presets e gerenciador de prompts](../prompts/presets.md)
