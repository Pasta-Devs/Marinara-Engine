// ──────────────────────────────────────────────
// Card questions in a setup wizard (Roleplay and Conversation)
// ──────────────────────────────────────────────
// Both wizards have a Persona & Characters step. Leaving it asks every chosen
// card's character questions, plus the persona questions when the player picked
// "Create your persona". This hook owns that state and the questions window, so
// the two wizards ask the same way.
import { usePersona } from "../../hooks/use-characters";
import { withChatPersona } from "../../lib/chat-cards";
import { parseCharacterDisplayData } from "../../lib/character-display";
import { useCallback, useMemo, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { UserPlus } from "lucide-react";
import { useTranslation as useUiTranslation } from "react-i18next";
import {
  type CardOnboarding,
  canBuildPersona,
  chatPlayerCardId,
  findChatPlayerCard,
  getRelevantCardVariables,
  hasOnboardingContent,
  readCardOnboarding,
} from "@marinara-engine/shared";
import { useUpdateChat, useUpdateChatMetadata } from "../../hooks/use-chats";
import {
  CharacterOnboardingModal,
  type OnboardingCardTarget,
  type OnboardingPersonaTemplate,
} from "../characters/CharacterOnboardingModal";

type WizardCharacter = { id: string; data: string | Record<string, unknown>; avatarPath?: string | null };

export type WizardOnboardingFinished = (
  personaId: string | null,
  cardVariables: Record<string, string>,
  template: OnboardingPersonaTemplate | null,
) => void;

export function useWizardOnboarding<TCharacter extends WizardCharacter>({
  chat,
  characters,
  chatCharIds,
  personas: libraryPersonas,
  onAdvance,
  onFinished,
}: {
  chat: { id: string; personaId?: string | null; personaCharacterId?: string | null };
  characters: TCharacter[];
  chatCharIds: string[];
  personas: Array<{ id: string; name: string }>;
  /** Moves the wizard past the Persona & Characters step once the window is done. */
  onAdvance: () => void;
  /**
   * Called before the answers are written. Roleplay keeps the created persona's
   * template here to fill the greetings it writes at the end.
   */
  onFinished?: WizardOnboardingFinished;
}) {
  const { t: localizeUi } = useUiTranslation();
  // The player card from either library (#10015, D5); only one in Personas reads as this chat's persona.
  const playerId = chatPlayerCardId(chat);
  const { data: chatPersona } = usePersona(
    playerId && libraryPersonas?.some((persona) => persona.id === playerId) ? playerId : null,
    { inChat: true },
  );
  const personas = useMemo(() => withChatPersona(libraryPersonas, chatPersona), [libraryPersonas, chatPersona]);
  const updateChat = useUpdateChat();
  const updateMeta = useUpdateChatMetadata();
  const [showOnboarding, setShowOnboarding] = useState(false);
  // The character whose onboarding the player picked as their persona; Next asks its questions.
  const [onboardingCharacterId, setOnboardingCharacterId] = useState<string | null>(null);

  // Every card that ships enabled onboarding with something to offer: marked in
  // the character list, and once chosen, offered as a persona to create. An
  // enabled-but-empty block is filtered out here, so the wizard never offers a
  // window with no questions and no field text behind it.
  const onboardingByCharacterId = useMemo(() => {
    const byId = new Map<string, CardOnboarding>();
    for (const character of characters) {
      // One parse for the wizard, the drawer and the server; unreadable card data
      // comes back as null instead of throwing.
      const entry = readCardOnboarding(character.data);
      if (!entry?.onboarding.enabled || !hasOnboardingContent(entry.onboarding)) continue;
      byId.set(character.id, entry);
    }
    return byId;
  }, [characters]);
  const onboardingCharacters = useMemo(
    () =>
      chatCharIds.flatMap((id) => {
        const character = characters.find((entry) => entry.id === id);
        const entry = onboardingByCharacterId.get(id);
        return character && entry ? [{ character, ...entry }] : [];
      }),
    [characters, chatCharIds, onboardingByCharacterId],
  );
  // Removing the character from the chat drops its onboarding choice too.
  // Resolved from the FULL character list rather than `onboardingCharacters`:
  // that list drops any character without an onboarding block, so a template
  // pick for such a character would resolve to nothing and the window would fall
  // back to a name it found elsewhere.
  const onboardingCharacter = useMemo(() => {
    if (!onboardingCharacterId) return undefined;
    const character = characters.find((entry) => entry.id === onboardingCharacterId);
    if (!character) return undefined;
    const entry = onboardingByCharacterId.get(onboardingCharacterId);
    return entry ? { character, ...entry } : undefined;
  }, [onboardingCharacterId, characters, onboardingByCharacterId]);
  // EVERY chosen card with something to ask, not just the first: two characters
  // can both declare card questions, and each answer lands in its own card's
  // field, so one window has to ask both. A card that only ships persona field
  // text (no questions) is not asked about here.
  const onboardingCardTargets = useMemo<OnboardingCardTarget[]>(
    () =>
      onboardingCharacters
        .filter((entry) => getRelevantCardVariables(entry.onboarding, entry.cardFields, {}).length > 0)
        .map((entry) => ({
          characterId: entry.character.id,
          name: entry.name,
          onboarding: entry.onboarding,
          cardFields: entry.cardFields,
        })),
    [onboardingCharacters],
  );
  // The window opens when a persona is being created OR any card has card
  // questions; the persona section appears only for the former.
  const showOnboardingWindow = !!onboardingCharacter || onboardingCardTargets.length > 0;
  // Offered as a "Create your persona" template only when the card can actually
  // fill one in. A card that declares card questions alone still opens the
  // window, but picking it here would create a persona from a bare name — which
  // is the button the player saw with no persona questions at all.
  const personaTemplateCharacters = useMemo(
    () => onboardingCharacters.filter((entry) => canBuildPersona(entry.onboarding)).map((entry) => entry.character),
    [onboardingCharacters],
  );

  // The player's name when it already exists: an existing persona's. Card
  // question headings show `{{user}}`, and without this they printed the raw tag
  // while a persona question in the same window resolved — a mismatch the user
  // caught. When a NEW persona is being created the name comes from its answer.
  const knownPlayerName = useMemo(() => {
    // The player card from either library (#10015, D5): a card moved to Characters keeps its name here.
    const player = findChatPlayerCard(chat, characters, personas);
    const name = !player
      ? ""
      : player.library === "persona"
        ? player.card.name
        : parseCharacterDisplayData(player.card).name;
    return name.trim() || undefined;
  }, [chat, characters, personas]);

  // Every participant's name, in wizard order, for the window's opening line.
  // Built from `onboardingCharacters` (which covers every selected character
  // with an onboarding block) rather than from the card-question targets: a
  // participant without card questions still belongs in that sentence, and
  // deriving it from the targets dropped its name — or, with no card questions
  // at all, left the sentence with no subject.
  const participantNames = useMemo(() => onboardingCharacters.map((entry) => entry.name), [onboardingCharacters]);

  /** Opens the questions window when there is something to ask. True when it opened. */
  const askOnNext = useCallback(() => {
    if (!showOnboardingWindow) return false;
    setShowOnboarding(true);
    return true;
  }, [showOnboardingWindow]);

  /** Re-adding the card later must not silently restore "Create your persona". */
  const forgetCharacter = useCallback(
    (characterId: string) => setOnboardingCharacterId((current) => (current === characterId ? null : current)),
    [],
  );

  // The new persona replaces the onboarding choice, so going Back and Next again
  // doesn't ask twice. The questions window stays open (and locked) until every
  // write settles, so Next can't run in between. If selecting the new persona
  // fails, the window is closed and the template choice cleared: the persona
  // already exists, so a second Create would duplicate it.
  const finishOnboarding = useCallback(
    async (
      personaId: string | null,
      cardVariables: Record<string, string>,
      template: OnboardingPersonaTemplate | null,
    ) => {
      onFinished?.(personaId, cardVariables, template);
      // Chat variables go in their OWN request: `PATCH /chats/:id/metadata`
      // rejects `macroVariables` alongside any other key, and they are a
      // metadata write while `personaId` is a chat-column write.
      try {
        if (Object.keys(cardVariables).length > 0) {
          await updateMeta.mutateAsync({ id: chat.id, macroVariables: cardVariables });
        }
      } catch {
        // The answers are lost but the chat is usable: the card falls back to
        // whatever the unseeded field reads, and the wizard still moves on.
        toast.error(localizeUi("ui.characters.onboarding.cardVariablesFailed"));
      }
      if (personaId) {
        try {
          await updateChat.mutateAsync({ id: chat.id, playerCardId: personaId });
        } catch {
          // The persona itself was already created by the window, so leaving the
          // window open would let a second Create make a duplicate. Close it and
          // drop the template choice instead: the persona is in the list, so the
          // player picks it again and no second one is written.
          toast.error(localizeUi("ui.characters.onboarding.selectFailed"));
          setOnboardingCharacterId(null);
          setShowOnboarding(false);
          return;
        }
      }
      setOnboardingCharacterId(null);
      setShowOnboarding(false);
      onAdvance();
    },
    [chat.id, localizeUi, onAdvance, onFinished, updateChat, updateMeta],
  );

  const onboardingMarker = useCallback(
    (characterId: string): ReactNode =>
      onboardingByCharacterId.has(characterId) ? (
        <span
          role="img"
          aria-label={localizeUi("ui.characters.onboarding.hasOnboarding")}
          title={localizeUi("ui.characters.onboarding.hasOnboarding")}
          className="shrink-0 text-[var(--primary)]"
        >
          <UserPlus size="0.75rem" />
        </span>
      ) : null,
    [localizeUi, onboardingByCharacterId],
  );

  const modal = showOnboardingWindow ? (
    <CharacterOnboardingModal
      // Re-keyed by the whole card set AND the persona template: adding or
      // removing a participant has to rebuild the answer state, not keep
      // another chat's answers.
      //
      // The template belongs in the key because it can drop out while this
      // modal is already open: removing the card, or turning its onboarding
      // off elsewhere, clears `onboardingCharacterId` and flips `withPersona`
      // to false on the mounted modal. Persona answers are held by scope
      // rather than by character, so without the re-key the answers typed for
      // the old template would linger instead of being discarded.
      key={`${onboardingCardTargets.map((card) => card.characterId).join("|") || "persona"}|${onboardingCharacterId ?? "no-template"}`}
      open={showOnboarding}
      cards={onboardingCardTargets}
      participantNames={participantNames}
      persona={
        onboardingCharacter
          ? {
              characterId: onboardingCharacter.character.id,
              characterName: onboardingCharacter.name,
              onboarding: onboardingCharacter.onboarding,
            }
          : null
      }
      playerName={knownPlayerName}
      // A persona is created only when the card was picked AS a template.
      // A card that merely carries character questions asks those, and the
      // window must not promise a persona it will not write.
      withPersona={!!onboardingCharacter}
      onBack={() => setShowOnboarding(false)}
      onCreated={finishOnboarding}
    />
  ) : null;

  return {
    onboardingCharacter,
    setOnboardingCharacterId,
    personaTemplateCharacters,
    /** True while the questions window is actually on screen; the wizard hides behind it. */
    windowShown: showOnboarding && showOnboardingWindow,
    askOnNext,
    forgetCharacter,
    onboardingMarker,
    modal,
  };
}
