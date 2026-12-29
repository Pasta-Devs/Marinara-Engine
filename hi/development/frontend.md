# फ़्रंटएंड आर्किटेक्चर (डेवलपर्स)

यह सामग्री डेवलपर्स के लिए है, आम पाठक की गाइड नहीं। इसमें बताया गया है कि Marinara Engine का क्लाइंट कैसे बना है। इसमें React ऐप का ढाँचा, Zustand स्टोर, React Query हुक, मुख्य कंपोनेंट और सर्वर API का मैप शामिल है। अगर सिर्फ़ ऐप इस्तेमाल करना है तो इसकी जगह यूज़र गाइड से शुरू करें।

## एक नज़र में

Marinara Engine एक AI चैट ऐप है जिसमें Conversation, Roleplay और Game Mode हैं। क्लाइंट React 19 का सिंगल-पेज ऐप है, जिसे Vite सर्व करता है, स्टाइलिंग Tailwind CSS v4 से होती है, और यह Progressive Web App (PWA) के रूप में पैक किया जाता है।

क्लाइंट `packages/client` में रहता है। यह Fastify API सर्वर (`packages/server`) से REST और Server-Sent Events (SSE) के ज़रिए बात करता है। साझा डेटा कॉन्ट्रैक्ट (टाइप, Zod स्कीमा, कॉन्स्टेंट) `packages/shared` में रहते हैं और दोनों तरफ़ इंपोर्ट होते हैं।

## ऐप का आर्किटेक्चर

### शेल लेआउट

`components/layout/AppShell.tsx` ऊपर की पट्टी, बीच के हिस्से और एक साइडबार का लेआउट बनाता है। साइडबार में चैट या एक पैनल दिखता है, दोनों कभी साथ नहीं दिखते। डिफ़ॉल्ट रूप से यह दाईं तरफ़ डॉक होता है, या `sidebarSide` के `"left"` होने पर बाईं तरफ़:

```
+-----------------------------------+----------------+
|  Center                           |  Sidebar       |
|                                   |                |
|  Chat area or Editor              |  Chats         |
|  (lazy-loaded)                    |  (chat list,   |
|                                   |  folders,      |
|  ChatConversationSurface          |  mode tabs)    |
|  ChatRoleplaySurface              |                |
|  GameSurface                      |  or a panel:   |
|  CardEditorScreen                 |  Characters    |
|  LorebookEditor                   |  Personas      |
|  PresetEditor                     |  Lorebooks     |
|  ...other editors                 |  Presets, ...  |
+-----------------------------------+----------------+
```

- साइडबार (`AppShell.tsx` में `[data-component="SidebarSlot"]`): डेस्कटॉप पर एक स्लॉट। इसके स्लाइड होने वाले रैपर (`SidebarSlotPanel`) के अंदर दो परतें एक के ऊपर एक रहती हैं। `ChatSidebarPanel`, `components/layout/ChatSidebar.tsx` रेंडर करता है, जिसमें फ़ोल्डर और मोड टैब (Conversation, Roleplay, Game) वाली चैट लिस्ट होती है। यह डेस्कटॉप पर हमेशा माउंट रहता है, क्योंकि अनपढ़े संदेशों की गिनती और नोटिफ़िकेशन बबल इससे लोड होते हैं। `RightPanelDesktop`, `components/layout/RightPanel.tsx` रेंडर करता है और पहली बार कोई पैनल खुलने पर माउंट होता है। छिपी परत `invisible`, `inert` और `aria-hidden` होती है। चैट और पैनल के बीच बदलाव तुरंत होता है, और साइडबार खुलते या बंद होते समय स्लाइड होता है।
- चौड़ाई: साइडबार के अंदरूनी किनारे पर एक सेपरेटर (aria-label "Resize sidebar") साझा चौड़ाई सेट करता है, `SHARED_SIDEBAR_WIDTH_MIN` (280) से `SHARED_SIDEBAR_WIDTH_MAX` (480) तक। इसे `selectSharedSidebarWidth` से पढ़ें; स्टोर `sidebarWidth` और `rightPanelWidth` बराबर रखता है।
- तरफ़: `sidebarSide: "left"` होने पर स्लॉट को CSS `order: -1` मिलता है। React ट्री में इसकी जगह वही रहती है, इसलिए तरफ़ बदलने से पैनल कभी दोबारा माउंट नहीं होता। `--mari-chat-ui-inset-left` / `--mari-chat-ui-inset-right`, डॉक किए गए Tracker Panel का ऑफ़सेट और मॉडलैस `Modal` के इनसेट उसी तरफ़ के हिसाब से बदलते हैं।
- फ़ोन और टैबलेट: जब `isMobileShellViewport()` सही हो (`MOBILE_SHELL_MEDIA_QUERY`, या डॉक किए गए लेआउट के लिए विंडो बहुत सँकरी हो), तो साइडबार दाईं तरफ़ से आने वाली पूरी स्क्रीन की शीट होता है, जो `ChatSidebarPanel` या `RightPanelMobile` के रूप में रेंडर होता है। वहाँ `sidebarSide` सिर्फ़ ऊपर की पट्टी का क्रम उलटता है।
- बीच का हिस्सा: या तो चालू चैट सरफ़ेस, या कोई पूरा एडिटर (कैरेक्टर, लोरबुक, प्रीसेट वगैरह)। एडिटर चैट एरिया की जगह ले लेते हैं। कंप्यूटर पर सेक्शन एडिटर चैट के ऊपर अपनी अलग विंडो में भी तैर सकता है (`components/layout/EditorFloatHost.tsx`)।
- पैनल (`components/layout/RightPanel.tsx`): `rightPanel` को पैनल कंपोनेंट पर भेजता है और पहले खोले गए पैनल माउंट रखता है। [पैनल सिस्टम](#panel-system-componentspanels) देखें।
- ऊपर की पट्टी (`components/layout/TopBar.tsx`): एक तरफ़ होम और चैट की जानकारी। साइडबार वाली तरफ़, `[data-tour="panel-buttons"]` में पहले चैट बटन (`[data-tour="sidebar-toggle"]`) होता है, फिर हर पैनल के लिए एक बटन। `sidebarSide: "left"` होने पर हर डिवाइस पर पट्टी उलट जाती है (`flex-row-reverse`): पैनल बटन, या **ज़्यादा** और उसका मेन्यू, बाईं तरफ़ रहते हैं और होम सबसे दाईं तरफ़ होता है। चैट हर डिवाइस पर पैनल बटन के साथ ही रहता है, और सीधे (पोर्ट्रेट) पकड़े गए फ़ोन पर चैट और पैनल बटन **ज़्यादा** मेन्यू में चले जाते हैं। होम ब्राउज़र की टैब वाली पट्टी में होम का कोई टैब नहीं होता: ऊपर की पट्टी का होम बटन किसी भी टैब से होम के मुख्य पेज पर लौटा देता है, और टैब वाली पट्टी का पास्ता लोगो खिसकाकर ठीक उसके नीचे बीच में रखा जाता है।

### नेविगेशन

नेविगेशन स्टेट से चलता है। कोई URL राउटर नहीं है। क्या रेंडर होगा, यह `stores/ui.store.ts` वाला Zustand स्टोर तय करता है:

| नेविगेशन लक्ष्य        | स्टोर फ़ील्ड         | ट्रिगर फ़ंक्शन                                    |
| ---------------------- | -------------------- | ------------------------------------------------- |
| कैरेक्टर एडिटर खोलना   | `characterDetailId`  | `openCharacterDetail(id)`                          |
| लोरबुक एडिटर खोलना     | `lorebookDetailId`   | `openLorebookDetail(id)`                           |
| प्रीसेट एडिटर खोलना    | `presetDetailId`     | `openPresetDetail(id)`                             |
| कनेक्शन एडिटर खोलना    | `connectionDetailId` | `openConnectionDetail(id)`                         |
| एजेंट एडिटर खोलना      | `agentDetailId`      | `openAgentDetail(agentType)`                        |
| पर्सोना एडिटर खोलना    | `personaDetailId`    | `openPersonaDetail(id)`                            |
| पैनल दिखाना       | `rightPanel`         | `openRightPanel(name)` / `toggleRightPanel(name)` |
| चैट दिखाना | `sidebarOpen` | `toggleSidebar()` / `setSidebarOpen(open)` |
| विंडो खोलना            | `modal`              | `openModal(type, props?)`                          |

चैट और पैनल एक ही साइडबार इस्तेमाल करते हैं, इसलिए हर स्क्रीन साइज़ पर दोनों में से सिर्फ़ एक दिखता है। `openRightPanel` और `toggleRightPanel` चैट को बंद करते हैं, और `toggleSidebar` तथा `setSidebarOpen(true)` पैनल को बंद करते हैं। `setSidebarOpen(false)` खुले पैनल को नहीं बदलता। कंप्यूटर पर चैट या वह पैनल जिसे यूज़र ने फ़्लोटिंग बनाया है, इसके बजाय अपनी विंडो खोलता और बंद करता है (`panelFloats`, `panelFloatOpen`), और साइडबार में जो दिख रहा था वही रहता है। पैनल खुला होने पर `selectSidebarShown` false होता है, इसलिए किसी पुरानी स्थिति में दोनों फ़्लैग true हों तो पैनल दिखता है, और सेव की गई स्थिति ऐसी जोड़ी को सिर्फ़ पैनल में बदल देती है।

### कोड स्प्लिटिंग

बड़े एडिटर और भारी कंपोनेंट `AppShell.tsx` में `React.lazy()` से, या जहाँ कोड पहले लोड हो सकता है वहाँ `lib/preloaded-lazy.tsx` के `preloadedLazy` से, और `Suspense` के साथ लेज़ी-लोड होते हैं। इससे शुरुआती बंडल छोटा रहता है (नीचे बंडल बजट देखें)।

## स्टेट मैनेजमेंट

### Zustand स्टोर (क्लाइंट स्टेट)

UI और रनटाइम स्टेट के लिए क्लाइंट `packages/client/src/stores/` में Zustand स्टोर का एक सेट इस्तेमाल करता है। परसिस्ट होने वाला स्टोर `ui.store.ts` है। `modal-sizes.store.ts` सिर्फ़ उन डायलॉग का आकार रखता है जिनका आकार बदला जा सकता है, और वह भी अपनी अलग स्टोरेज कुंजी में, ताकि आकार बदलने से UI स्नैपशॉट कभी दोबारा न लिखा जाए। बाकी स्टोर चैट, एजेंट, गेम, लोकल मॉडल रनटाइम, ट्रांसलेशन, डायलॉग और बैकफ़िल की रनटाइम स्टेट रखते हैं। इनमें से कुछ अपनी एक वैल्यू localStorage में भी सेव करते हैं, जैसे संदेशों के ड्राफ़्ट (`chat.store.ts`) और पिन की गई इमेज (`gallery.store.ts`)।

अभी की स्टोर फ़ाइलें ये हैं: `agent.store.ts`, `backfill.store.ts`, `chat-tools-menu.store.ts`, `chat.store.ts`, `combat-screen.store.ts`, `conversation-games.store.ts`, `dialog.store.ts`, `encounter.store.ts`, `floating-window.store.ts`, `gallery.store.ts`, `game-asset.store.ts`, `game-mode.store.ts`, `game-state.store.ts`, `greeting-filter.store.ts`, `impersonate-draft.store.ts`, `modal-sizes.store.ts`, `provider-permission.store.ts`, `roleplay-sheet.store.ts`, `sidecar.store.ts`, `translation.store.ts`, और `ui.store.ts`। टेबल-गेम के स्टोर उनके डाउनलोड होने वाले पैकेज में चले गए हैं; `conversation-games.store.ts` सिर्फ़ Conversation के गेम पिकर और सेटअप पर नज़र रखता है। `combat-screen.store.ts` खुली लड़ाई की स्क्रीन और उसका राउंड याद रखता है, ताकि ऊपर की पट्टी पर कॉम्बैट कंट्रोल तभी दिखें। `roleplay-sheet.store.ts` याद रखता है कि Roleplay चैट में किस सदस्य की रूलसेट शीट खुली है। `impersonate-draft.store.ts` हर चैट का वह ड्राफ़्ट रखता है जो Impersonate यूज़र के भेजने से पहले संदेश बॉक्स में लिखता है। `greeting-filter.store.ts` उस ग्रीटिंग का टैग फ़िल्टर रखता है जिसे अभी चुना जा रहा है। `provider-permission.store.ts` वह AI प्रोवाइडर रखता है जिसके बारे में फ़ोन ऐप की अनुमति वाली शीट पूछती है।

#### `ui.store.ts`: सेटिंग्स और UI क्रोम

यह परसिस्ट होने वाला स्टोर है (Zustand के `persist` मिडलवेयर के ज़रिए localStorage में)। डायलॉग के आकार (`modal-sizes.store.ts`) को छोड़कर परसिस्ट होने वाली हर सेटिंग यहीं रहती है। इसमें रहता है:

- थीम: `visualTheme` ("default" या "sillytavern"), `data-theme` की वैल्यू (dark या light), और कस्टम रंग ओवरराइड।
- अपीयरेंस: `fontSize`, `chatFontSize`, `fontFamily`, कस्टम फ़ॉन्ट, और कर्सर स्टाइल।
- चैट डिस्प्ले: `boldDialogue`, `showTimestamps`, `showModelName`, और `messagesPerPage`।
- टेक्स्ट स्टाइलिंग: चैट टेक्स्ट का रंग, Roleplay संदेश के बैकग्राउंड की अपारदर्शिता, और टेक्स्ट स्ट्रोक।
- स्ट्रीमिंग: `enableStreaming` और `streamingSpeed`।
- Conversation थीम: संदेश बबल के ग्रेडिएंट रंग।
- ध्वनि: `convoNotificationSound` और `rpNotificationSound`।
- व्यवहार: `confirmBeforeDelete`, `enterToSendRP`, `enterToSendConvo`, `weatherEffects`, और `guideGenerations`।
- नेविगेशन: `rightPanel`, `rightPanelOpen`, `sidebarOpen`, `settingsTab`, सारे `*DetailId` फ़ील्ड, और `modal`।
- साइडबार लेआउट: `sidebarSide` (`"right"` या `"left"`, डिफ़ॉल्ट `"right"`, डिवाइस के बीच सिंक होता है और `resetAppearanceSettings` इसे फिर `"right"` पर सेट करता है), और `sidebarWidth` / `rightPanelWidth` (बराबर रखे जाते हैं; इन्हें `selectSharedSidebarWidth` से पढ़ें)।

सिंक होने वाली कस्टम थीम `ui.store.ts` में नहीं रखी जातीं। वे React Query के ज़रिए सर्वर से आती हैं और एक ही Marinara इंस्टेंस से जुड़े सभी डिवाइस पर एक जैसी दिखती हैं।

#### `chat.store.ts`: चैट रनटाइम

चालू चैट सेशन पर नज़र रखता है। localStorage में सिर्फ़ चालू चैट, ड्राफ़्ट और मैप पर चुनी गई चालें रहती हैं:

- `activeChatId`: कौन-सी चैट दिख रही है।
- `isStreaming`, `streamingChatId`, `streamBuffer` / `streamBuffers`: जेनरेशन चल रहा है।
- `inputDrafts`: हर चैट के ड्राफ़्ट संदेश।
- `perChatTyping`: टाइपिंग इंडिकेटर की स्टेट।
- `unreadCounts`, `chatNotifications`: नोटिफ़िकेशन बैज।
- `abortControllers`: चल रहे जेनरेशन रद्द करना।

संदेश इस स्टोर में नहीं हैं: वे React Query कैश (`useChatMessages`) में रहते हैं। चैट इनपुट की मौजूदा वैल्यू `chat.store.ts` में मॉड्यूल-स्तर का स्नैपशॉट है, जिसके अपने एक्सेसर हैं। यह स्टोर की फ़ील्ड नहीं है, इसलिए टाइप करने से स्टोर के सब्सक्राइबर दोबारा रेंडर नहीं होते।

#### `agent.store.ts`: एजेंट एक्ज़ीक्यूशन

जेनरेशन के दौरान और बाद में एजेंट पाइपलाइन की स्टेट पर नज़र रखता है:

- `activeAgents`: अभी चल रहे एजेंट।
- `thoughtBubbles`: एजेंट की सोच, जो रियल टाइम में दिखती है।
- `echoMessages`: echo chamber (नकली दर्शक चैट)।
- `cyoaChoices`: विकल्पों वाला ब्रांचिंग UI।
- `lastResults`, `taskProgress`: हर एजेंट का सबसे नया नतीजा और लाइव प्रगति की एंट्री।
- `failedAgentTypes`, `failedAgentFailures`: जिन एजेंट में गड़बड़ी हुई (रीट्राई UI के लिए)।

#### `game-state.store.ts`: RPG साथी

Roleplay मोड के लिए सीन और दुनिया का कॉन्टेक्स्ट रखता है:

- `current` (GameState): तारीख, समय, जगह, मौसम, मौजूद कैरेक्टर, घटनाएँ, प्लेयर स्टैट, क्वेस्ट और इन्वेंटरी।
- `isVisible`, `expandedSections`: HUD डिस्प्ले की स्टेट।

#### `encounter.store.ts`: कॉम्बैट सिस्टम

टर्न-आधारित कॉम्बैट की स्टेट:

- `active`: कोई एनकाउंटर चल रहा है या नहीं।
- `party`, `enemies`: HP, हमलों और स्टेटस समेत लड़ने वाले।
- `environment`: अखाड़े का ब्योरा।
- `playerActions`, `encounterLog`: एक्शन कतार और इतिहास।
- `combatResult`: जीत, हार, भागना, या बीच में रुकना।

#### `gallery.store.ts`: इमेज ओवरले

- `pinnedImages`: चैट एरिया पर ओवरले की तरह पिन की गई इमेज और वीडियो, जो localStorage में सेव होते हैं।

### React Query (सर्वर डेटा)

सर्वर का सारा डेटा TanStack React Query से आता है और वहीं कैश होता है, जिसकी सेटिंग `lib/query-client.ts` में है:

- स्टेल टाइम: 30 सेकंड (ग्लोबल डिफ़ॉल्ट)।
- रीट्राई: 1 कोशिश।
- फ़ोकस पर दोबारा फ़ेच: बंद।
- कैश: सिर्फ़ मेमोरी में (कहीं सेव नहीं होता)।

हर एंटिटी की अपनी हुक फ़ाइल है, जो क्वेरी और म्यूटेशन हुक एक्सपोर्ट करती है।

## हुक रेफ़रेंस

सारे हुक `src/hooks/` में हैं और `use-{entity}.ts` पैटर्न पर चलते हैं। नीचे की टेबल में मुख्य हुक हैं। पूरी सूची `packages/client/src/hooks/` में है।

### चैट हुक (`use-chats.ts`)

| हुक                                | प्रकार         | विवरण                                        |
| ---------------------------------- | -------------- | -------------------------------------------- |
| `useChats()`                       | Query          | सारी चैट                                     |
| `useChat(id)`                      | Query          | ID से एक चैट                                 |
| `useChatMessages(chatId, pageSize)` | Infinite Query | चैट के संदेश, पेज दर पेज                     |
| `useChatGroup(groupId)`            | Query          | चैट ग्रुप                                    |
| `useCreateChat()`                  | Mutation       | नई चैट बनाना                                 |
| `useDeleteChat()`                  | Mutation       | चैट मिटाना                                   |
| `useUpdateChatMetadata()`          | Mutation       | चैट मेटाडेटा अपडेट करना (एजेंट, स्प्राइट वगैरह) |
| `useBranchChat()`                  | Mutation       | किसी संदेश से चैट की ब्रांच बनाना            |
| `useUpdateMessage()`               | Mutation       | संदेश का टेक्स्ट बदलना (ऑप्टिमिस्टिक अपडेट)  |
| `useDeleteMessage()`               | Mutation       | एक संदेश मिटाना                              |
| `useDeleteMessages()`              | Mutation       | कई संदेश मिटाना                              |
| `useSetActiveSwipe()`              | Mutation       | किसी दूसरे जेनरेशन स्वाइप पर जाना            |
| `usePeekPrompt()`                  | Mutation       | तैयार प्रॉम्प्ट पहले से देखना                |
| `useClearAllData()`                | Mutation       | सब कुछ मिटाना (वापस नहीं आता)                |

### कैरेक्टर हुक (`use-characters.ts`)

| हुक                    | प्रकार   | विवरण                                  |
| ---------------------- | -------- | -------------------------------------- |
| `useCharacters()`      | Query    | सारे कैरेक्टर                          |
| `useCharacter(id)`     | Query    | पार्स किए कार्ड डेटा के साथ एक कैरेक्टर |
| `useCreateCharacter()` | Mutation | कैरेक्टर बनाना                         |
| `useUpdateCharacter()` | Mutation | कैरेक्टर कार्ड का डेटा अपडेट करना      |
| `useDeleteCharacter()` | Mutation | कैरेक्टर मिटाना                        |
| `useUploadAvatar()`    | Mutation | अवतार इमेज अपलोड करना                  |
| `usePersonas()`        | Query    | सारे पर्सोना                           |
| `usePersona(id)`       | Query    | एक पर्सोना                             |
| `useCreatePersona()`   | Mutation | पर्सोना बनाना                          |
| `useUpdatePersona()`   | Mutation | पर्सोना अपडेट करना                     |
| `useDeletePersona()`   | Mutation | पर्सोना मिटाना                         |
| `useCharacterGroups()` | Query    | कैरेक्टर ग्रुप                         |
| `usePersonaGroups()`   | Query    | पर्सोना ग्रुप                          |

### प्रीसेट हुक (`use-presets.ts`)

| हुक                            | प्रकार   | विवरण                                                       |
| ------------------------------ | -------- | ---------------------------------------------------------- |
| `usePresets()`                 | Query    | सारे प्रीसेट                                               |
| `usePresetFull(id)` | Query | सेक्शन, ग्रुप और वेरिएबल समेत एक प्रीसेट |
| `useDefaultPreset()`           | Query    | डिफ़ॉल्ट प्रीसेट                                            |
| `useUpdatePreset()`            | Mutation | प्रीसेट अपडेट करना                                         |
| `useDeletePreset()` | Mutation | प्रीसेट मिटाना |
| `useDuplicatePreset()` | Mutation | प्रीसेट की कॉपी बनाना |
| `useSetDefaultPreset()` | Mutation | प्रीसेट को डिफ़ॉल्ट बनाना |
| `useCreateSection()` | Mutation | प्रॉम्प्ट सेक्शन बनाना (अपडेट, डिलीट और क्रम बदलने के हुक भी साथ हैं) |
| `useCreateGroup()` | Mutation | सेक्शन ग्रुप बनाना (अपडेट और डिलीट के हुक भी साथ हैं) |
| `useCreateVariable()` | Mutation | प्रीसेट वेरिएबल बनाना, जिसे पहले चॉइस ब्लॉक कहते थे (अपडेट, डिलीट और क्रम बदलने के हुक भी साथ हैं) |

### एजेंट हुक (`use-agents.ts`)

| हुक                  | प्रकार   | विवरण                           |
| -------------------- | -------- | ------------------------------- |
| `useAgentConfigs()`  | Query    | सारे एजेंट कॉन्फ़िगरेशन          |
| `useCreateAgent()`   | Mutation | कस्टम एजेंट बनाना               |
| `useUpdateAgent()`   | Mutation | एजेंट कॉन्फ़िग अपडेट करना        |
| `useDeleteAgent()`   | Mutation | एजेंट मिटाना                    |

### जेनरेशन हुक (`use-generate.ts`)

सबसे पेचीदा हुक। यह `{ generate, retryAgents }` लौटाता है।

`generate(params)` एक ही ऑप्शन ऑब्जेक्ट लेता है, जिसमें `chatId`, `connectionId`, `userMessage`, `regenerateMessageId`, `continueMessageId`, `impersonate` और `attachments` जैसे फ़ील्ड होते हैं। अगर उस चैट का कोई जेनरेशन पहले से चल रहा हो तो यह `false` लौटाता है। इसका क्रम इस तरह है:

1. `chat.store.ts` में स्ट्रीमिंग स्टेट सेट करता है।
2. जेनरेशन रिक्वेस्ट `/api/generate` पर भेजता है।
3. `token`, `agent_start`, `agent_result`, `agent_error`, `thinking`, `tool_call`, `game_state`, `game_state_patch`, `text_rewrite`, `scene_created`, `done` और `error` जैसी SSE इवेंट पार्स करता है।
4. नए संदेशों के साथ React Query कैश अपडेट करता है।
5. एजेंट स्टोर में थॉट बबल और डीबग जानकारी भरता है।
6. गड़बड़ी होने पर टोस्ट नोटिफ़िकेशन दिखाता है।

### बाकी हुक

`src/hooks/` फ़ोल्डर में हर फ़ीचर के अपने कई हुक भी हैं। कुछ नमूने:

| फ़ाइल                          | काम                                       |
| ------------------------------ | ----------------------------------------- |
| `use-connections.ts`           | API कनेक्शन CRUD और टेस्ट                 |
| `use-lorebooks.ts`             | लोरबुक और एंट्री CRUD                      |
| `use-scene.ts`                 | सीन की योजना, रचना और समापन                |
| `use-encounter.ts`             | कॉम्बैट एनकाउंटर की शुरुआत, एक्शन, सारांश  |
| `use-autonomous-messaging.ts`  | ऑटोनॉमस संदेश की पोलिंग और शेड्यूलिंग      |
| `use-idle-detection.ts`        | 10 मिनट की निष्क्रियता पकड़ने वाला         |
| `use-background-autonomous.ts` | ठंडी पड़ी चैट के लिए बैकग्राउंड पोलिंग      |
| `use-translate.ts`             | टेक्स्ट ट्रांसलेशन                        |
| `use-apply-regex.ts`           | संदेशों पर रेजेक्स स्क्रिप्ट चलाना         |
| `use-custom-tools.ts` | कस्टम टूल CRUD, क्रम बदलना और एक साथ कई टूल चालू या बंद करना |
| `use-knowledge-sources.ts`     | नॉलेज सोर्स का प्रबंधन                     |
| `use-gallery.ts`               | चैट गैलरी की इमेज                          |
| `use-chat-folders.ts`          | चैट फ़ोल्डर CRUD और क्रम बदलना             |
| `use-regex-scripts.ts` | रेजेक्स स्क्रिप्ट CRUD, क्रम बदलना और एक साथ कई स्विच बदलना |
| `use-haptic.ts`                | Haptic डिवाइस कनेक्शन और कमांड             |

## कंपोनेंट गाइड

### चैट सिस्टम (`components/chat/`)

चैट सिस्टम सबसे बड़ा फ़ीचर एरिया है। `ChatArea.tsx` तीन रेंडरिंग सरफ़ेस लेज़ी-लोड करता है: Conversation, Roleplay और Game Mode।

#### Conversation मोड (`ChatConversationSurface.tsx`)

मैसेंजर जैसी चैट। क्लासिक मैसेज स्टाइल, जो डिफ़ॉल्ट है, हर संदेश को उसके अवतार के साथ बाईं तरफ़ दिखाता है। बबल स्टाइल में आपके संदेश दाईं तरफ़ और असिस्टेंट के बाईं तरफ़ रहते हैं। खासियतें:

- इनफ़ाइनाइट स्क्रॉल पेजिनेशन (ऊपर स्क्रॉल करने पर पुराने संदेश लोड होते हैं)।
- हर संदेश पर एक्शन: एडिट, कॉपी, दोबारा जेनरेट करना, मिटाना, ब्रांच, प्रॉम्प्ट झाँकना।
- अटैचमेंट सपोर्ट (इमेज और फ़ाइल)।
- इमोजी और GIF पिकर।
- स्लैश कमांड।
- नए संदेश पर नोटिफ़िकेशन ध्वनि।
- हर चैट के ड्राफ़्ट सेव रहना।

#### Roleplay मोड (`ChatRoleplaySurface.tsx`)

गहरे रंगों वाला, डुबो देने वाला RPG थीम का इंटरफ़ेस। इसमें Conversation की सारी खूबियाँ हैं, और साथ में:

- कैरेक्टर स्प्राइट, जिनके एक्सप्रेशन expression एजेंट बदलता है।
- Roleplay HUD, जो गेम स्टेट दिखाता है (समय, जगह, मौसम, मौजूद कैरेक्टर)।
- मौसम के असर (सीन के मौसम से मिलते-जुलते पार्टिकल ओवरले)।
- echo chamber पैनल (नकली दर्शक रिएक्शन)।
- टर्न-आधारित एक्शन सिस्टम वाले कॉम्बैट एनकाउंटर।
- World Info पैनल, जो चालू लोरबुक एंट्री दिखाता है।
- छोटे-छोटे ब्रांचिंग रोलप्ले के लिए सीन सिस्टम।
- क्रॉसफ़ेड ट्रांज़िशन वाली बैकग्राउंड इमेज।

#### Game Mode (`GameSurface.tsx`)

AI Game Master वाला सरफ़ेस। यह चैट फ़ोल्डर के बाहर, `components/game/GameSurface.tsx` में रहता है। चैट का मोड `game` होने पर `ChatArea.tsx` इसे रेंडर करता है। यह गेम के अपने स्टोर पढ़ता है (`game-mode.store.ts`, `game-asset.store.ts`, `game-state.store.ts`)। सेशन, डाइस रोल, स्किल चेक, मैप और टर्न स्टोरीबोर्ड यह `use-game.ts` तथा `use-game-storyboards.ts` के हुक से चलाता है।

#### मुख्य कंपोनेंट

- `ChatArea.tsx`: बीच का संचालक। यह सारा डेटा लाता है (संदेश, कैरेक्टर, पर्सोना), कैरेक्टर मैप बनाता है, चैट का मोड तय करता है, और सही सरफ़ेस रेंडर करता है।
- `ChatMessage.tsx`: एक संदेश को मार्कडाउन, स्वाइप नेविगेशन, एडिटिंग और एक्शन मेन्यू के साथ रेंडर करता है। एडिट करते समय बार-बार रेंडर न हो, इसके लिए यह अनकंट्रोल्ड `EditTextarea` सबकंपोनेंट इस्तेमाल करता है।
- `ChatInput.tsx`: आपका इनपुट, जिसमें अपने आप ऊँचाई बदलना, ड्राफ़्ट सेव रहना, स्लैश कमांड पूरा होना, अटैचमेंट संभालना, और इमोजी या GIF जोड़ना शामिल है।

### एडिटर कंपोनेंट

हर रिसोर्स टाइप का एक पूरे पेज वाला एडिटर है, जो चैट एरिया की जगह ले लेता है:

| एडिटर             | फ़ाइल                                          | क्या संभालता है                                                                 |
| ----------------- | --------------------------------------------- | ------------------------------------------------------------------------------- |
| Card Editor       | `components/cards/CardEditorScreen.tsx`       | कैरेक्टर और पर्सोना कार्ड: फ़ील्ड, अवतार, इमेज, स्टैट, वर्ज़न, मेटाडेटा |
| Lorebook Editor   | `components/lorebooks/LorebookEditor.tsx`     | लोरबुक का मेटाडेटा और एंट्री, उनकी कीवर्ड, चालू होने के नियम, प्रॉम्प्ट में जोड़ने की सेटिंग्स   |
| Preset Editor     | `components/presets/PresetEditor.tsx`         | प्रॉम्प्ट सेक्शन, ग्रुप, मार्कर, जेनरेशन पैरामीटर, चॉइस ब्लॉक                    |
| Connection Editor | `components/connections/ConnectionEditor.tsx` | API प्रोवाइडर, बेस URL, मॉडल, कॉन्टेक्स्ट विंडो, फ़्लैग                           |
| Agent Editor      | `components/agents/AgentEditor.tsx`           | एजेंट का प्रॉम्प्ट टेम्पलेट, फ़ेज़, कनेक्शन, टूल, सेटिंग्स                        |

**कैरेक्टर और पर्सोना के लिए एक कार्ड एडिटर।** `AppShell` `CardEditorScreen` को `library` (`character` या `persona`) और कार्ड id के साथ माउंट करता है, उसकी कुंजी `${library}:${id}` है, इसलिए दूसरा कार्ड खोलने पर नई स्क्रीन माउंट होती है। स्क्रीन दोनों लाइब्रेरी का साझा हिस्सा है: कार्ड को एक बार पढ़ना (`useCharacter`), ड्राफ़्ट सेशन (`useCardEditorSession`), राइट लॉक (`useCardWriteLock`), बिना सेव किए बदलावों का स्टेट और पेज छोड़ने की चेतावनी, निकलते समय सेव, सेव स्टेट और Prof. Mari का फ़ील्ड रिव्यू। लाइब्रेरी का अलग व्यवहार (उसके सेव नियम, अवतार, डिलीट, मेन्यू, विंडो और दिखाए जाने वाले सेक्शन) उसके कार्ड एक्शन हुक, `characters/use-character-card-actions.tsx` या `personas/use-persona-card-actions.tsx`, से `cards/card-editor-actions.ts` के कॉन्ट्रैक्ट के ज़रिए आता है। स्क्रीन हर रेंडर पर दोनों हुक कॉल करती है, और जिस हुक की लाइब्रेरी खुली नहीं है उसे `id: null` मिलता है और वह कोई काम नहीं करता। सेक्शन खुद साझा `components/cards/Card*Section.tsx` कंपोनेंट हैं जो `library` और `cardId` को प्रॉप के रूप में लेते हैं। दोनों लाइब्रेरी पर लागू होने वाला नियम स्क्रीन या साझा सेक्शन में जाता है, किसी एक हुक में नहीं।

### विंडो सिस्टम (`components/modals/`)

विंडो `components/layout/ModalRenderer.tsx` रेंडर करता है। यह `ui.store.modal` पढ़ता है और मिलता-जुलता कंपोनेंट `Suspense` के अंदर रेंडर करता है। विंडो के कंपोनेंट `components/modals/` के नीचे रहते हैं।

अभी के विंडो टाइप में ये शामिल हैं (यह सूची नमूना है, पूरी नहीं):

| टाइप                       | कंपोनेंट                      | काम                                        |
| -------------------------- | ----------------------------- | ------------------------------------------ |
| `create-character`         | `CreateCharacterModal`        | झटपट कैरेक्टर बनाना (नाम और अवतार)         |
| `create-connection`        | `CreateConnectionModal`       | झटपट कनेक्शन बनाना                         |
| `create-persona`           | `CreatePersonaModal`          | झटपट पर्सोना बनाना                         |
| `create-lorebook`          | `CreateLorebookModal`         | झटपट लोरबुक बनाना                          |
| `create-preset`            | `CreatePresetModal`           | झटपट प्रीसेट बनाना                         |
| `import-character`         | `ImportCharacterModal`        | JSON, PNG, CharX, Marinara या ZIP इंपोर्ट              |
| `import-connection`        | `ImportConnectionModal`       | कनेक्शन पैकेज इंपोर्ट करना                 |
| `import-lorebook`          | `ImportLorebookModal`         | फ़ाइल से इंपोर्ट                            |
| `import-preset`            | `ImportPresetModal`           | फ़ाइल से इंपोर्ट                            |
| `import-persona`           | `ImportPersonaModal`          | फ़ाइल से इंपोर्ट                            |
| `character-card-update`    | `CharacterCardUpdateModal`    | एजेंट के सुझाए कार्ड बदलावों की समीक्षा     |
| `agent-write-approval`     | `AgentWriteApprovalModal`     | एजेंट के लिखने की मंज़ूरी और समीक्षा         |
| `docs-viewer`              | `DocsViewerModal`             | ऐप के अंदर डॉक्यूमेंटेशन ब्राउज़र            |
| `st-bulk-import`           | `STBulkImportModal`           | SillyTavern के डेटा का थोक इंपोर्ट          |
| `about-me-viewer`          | `AboutMeViewerModal`          | Conversation मोड का About Me देखना          |
| `scene-prompt-preferences` | `ScenePromptPreferencesModal` | सीन प्रॉम्प्ट की पसंद वाली सेटिंग्स         |

विंडो का पैटर्न: हर विंडो `{ open, onClose }` लेती है, सामग्री को `Modal` बेस कंपोनेंट में लपेटती है, API कॉल के लिए म्यूटेशन इस्तेमाल करती है, और लोडिंग स्टेट `mutation.isPending` से दिखाती है।

<a id="panel-system-componentspanels"></a>

### पैनल सिस्टम (`components/panels/`)

पैनल साइडबार में चैट की जगह खुलते हैं और रिसोर्स की लिस्ट दिखाते हैं, जिनमें सर्च, सॉर्ट और फ़िल्टर होते हैं। किसी रिसोर्स पर क्लिक करने से उसका पूरा एडिटर बीच वाले हिस्से में खुल जाता है।

पैनल दो जगह रजिस्टर होते हैं:

1. `PANEL_CONFIG` (`panel-config.tsx` में): शीर्षक, आइकन, ग्रेडिएंट रंग और मदद का टेक्स्ट।
2. `RIGHT_PANELS` (`right-panel-panels.ts` में): कंपोनेंट मैप।

पैनल `RightPanel` के अंदर `useState` में रखे `mountedPanels` Set से अपनी स्टेट बनाए रखते हैं। यह याद रखता है कि कौन-से पैनल खुल चुके हैं। एक बार माउंट होने पर पैनल DOM में बना रहता है (`display: none` या `aria-hidden` से छिपा हुआ), ताकि उसकी स्टेट बची रहे। यह Set एक `RightPanel` माउंट का होता है, इसलिए दोबारा माउंट होने पर, जैसे फ़ोन की शीट फिर खुलने पर, शुरुआत में सिर्फ़ मौजूदा पैनल रहता है। जो पैनल फ़्लोट हो सकता है (`ui.store.ts` में `FLOAT_PANEL_IDS`), वह तब भी अपनी स्टेट बनाए रखता है: `PanelHome.tsx` उसे एक ही बार रेंडर करता है, और साइडबार और उसकी विंडो के बीच सिर्फ़ उसका DOM नोड जाता है।

### UI प्रिमिटिव (`components/ui/`)

| कंपोनेंट           | विवरण                                                                  |
| ------------------ | --------------------------------------------------------------------- |
| `Modal`            | बेस विंडो, जिसमें बैकड्रॉप क्लिक, Esc कुंजी, खुलने और बंद होने के एनिमेशन हैं। `resizeKey` देने पर कंप्यूटर पर इसका आकार बदला जा सकता है (किनारों और कोनों से, विंडो बीच में ही रहती है), और यह हर कुंजी के लिए अपना आकार अपने अलग स्टोर `modal-sizes.store.ts` में याद रखती है |
| `ColorPicker`      | ठोस रंग या ग्रेडिएंट पिकर, प्रीसेट स्वैच के साथ                        |
| `ExpandedTextarea` | बड़े टेक्स्ट ब्लॉक एडिट करने के लिए पूरी स्क्रीन वाला पोर्टल ओवरले      |
| `EmojiPicker`      | सर्च वाला इमोजी पॉपओवर (पोर्टल से रेंडर होता है)                       |
| `GifPicker`        | Giphy API से GIF सर्च                                                  |
| `HelpTooltip` | हॉवर पर आइकन, जो पोर्टल से रखा गया टूलटिप दिखाता है |
| `LibraryToolbar` | लाइब्रेरी पैनलों का साझा टूलबार (नीचे देखें) |
| `EditorHeader` | पूरे पेज वाले एडिटरों का साझा हेडर (नीचे देखें) |

सारे UI कंपोनेंट कंट्रोल्ड प्रॉप (value और onChange) इस्तेमाल करते हैं और ओवरले के लिए पोर्टल रेंडरिंग।

**लाइब्रेरी पैनल `LibraryToolbar` इस्तेमाल करते हैं।** Characters, Personas, Lorebooks, Agents, Connections और Presets पैनल के टैब अपने ऊपरी कंट्रोल इससे रेंडर करते हैं। इसमें पहले वैकल्पिक लाइब्रेरी पंक्ति (पूरी चौड़ाई का एक बटन या Download / Open Library की जोड़ी), फिर **Import** (इंपोर्ट करें) या **Import / Export** (इंपोर्ट / एक्सपोर्ट) के बगल में **Add** (जोड़ें), साझा सॉर्ट मेन्यू और `⋯` मेन्यू (चुनना और `moreActions`) के साथ सर्च, New Folder और आखिर में `children` के तौर पर पैनल के फ़िल्टर आते हैं। पंक्तियाँ टाइप वाले प्रॉप हैं। नया लाइब्रेरी पैनल भी इसी मार्कअप का इस्तेमाल करता है। नया कंट्रोल जोड़ने के लिए वहीं प्रॉप जोड़ें।

`LibraryToolbar.tsx`, `SegmentedButtons` भी एक्सपोर्ट करता है, जो `|` से बँटा एक लंबा `.mari-chrome-segmented` बटन है। यह डाउनलोड करें / लाइब्रेरी खोलें की जोड़ी और प्रीसेट पैनल के **प्रॉम्प्ट** / **रेजेक्स** / **टूल** / **प्रोफ़ाइल** टैब बनाता है, ताकि हर पैनल की ऊपरी पंक्ति की ऊँचाई एक जैसी रहे। कनेक्शन पैनल के टैब भी यही बनाता है। `groupLabel` देने पर पंक्ति `role="group"` बन जाती है, और `pressed` हर बटन का `aria-pressed` सेट करता है। `mode="tabs"` के साथ पंक्ति ऐरो कुंजियों वाली `role="tablist"` होती है, और `pressed` `aria-selected` सेट करता है। `.mari-chrome-segmented` में `flex-shrink: 0` है, इसलिए पैनल का अपना तय ऊँचाई वाला फ़्लेक्स स्क्रॉलर (जैसे कैरेक्टर में) पंक्ति को सिकोड़ नहीं सकता।

**पूरे पेज वाले एडिटर `EditorHeader` इस्तेमाल करते हैं।** यह दो लेआउट में से एक में Back, आइकन टाइल, नाम, ऐक्शन और Close दिखाता है। सेक्शन वाला एडिटर `EditorShell` (`EditorShell.tsx`) इस्तेमाल करता है, जो हेडर को `shell` देता है और सेक्शन की सूची बगल के पैनल में, या सँकरे एडिटर में ड्रॉअर में दिखाता है। शेल के बाहर फ़ोन पर ऐक्शन की अपनी पंक्ति होती है। फ़ोन पर Save सिर्फ़ अपना आइकन दिखाता है। नाम, टाइल का कॉन्टेंट और बटन स्लॉट हैं, इसलिए हर एडिटर अपनी नाम वाली फ़ील्ड और अपने कंट्रोल रखता है। हेडर बटन `EditorSaveButton` और `EditorHeaderAction` से बनाएँ: उनका लेबल हमेशा टूलटिप और सुलभ नाम दोनों होता है। किसी एडिटर में अलग से हेडर बनाने के बजाय वहीं स्लॉट या हिस्सा जोड़ें।

### कौन-सा साझा एलिमेंट इस्तेमाल करें

अपना कोई कंट्रोल या हेल्पर लिखने से पहले इन्हें इस्तेमाल करें: अलग रखी कॉपी में साझा वाले में किए गए फ़िक्स नहीं मिलते। पथ `packages/client/src/` में हैं।

| किसके लिए | इस्तेमाल करें | कहाँ से |
| --- | --- | --- |
| डायलॉग, या फ़ोन पर बॉटम शीट | `Modal`, बटनों के लिए `footer` के साथ | `components/ui/Modal.tsx` |
| कन्फ़र्म, प्रॉम्प्ट, अलर्ट या छोटा चुनाव | `showConfirmDialog`, `showPromptDialog`, `showAlertDialog`, `showChoiceDialog` | `lib/app-dialogs.ts` |
| किसी बटन या फ़ील्ड के बगल में मेन्यू या छोटा पैनल | `Popover`, मेन्यू पंक्तियों के लिए `MenuItems` के साथ | `components/ui/Popover.tsx` |
| किसी लेयर के लिए Escape, बाहर के प्रेस और Back | `useDismiss` | `hooks/use-dismiss.ts` |
| तय लिस्ट से एक वैल्यू | `Select` (देखें [पिकर और ड्रॉपडाउन](#pickers-and-dropdowns)) | `components/ui/Select.tsx` |
| सर्च बॉक्स | `SearchInput` | `components/ui/SearchInput.tsx` |
| एडिटर में शीर्षक वाला फ़ील्ड पैनल | `FieldGroup` | `components/ui/FieldGroup.tsx` |
| कुछ में से एक चुनाव, बटनों की पंक्ति के रूप में | `AgentSettingsSegmentedControl` (एक बॉर्डर वाली पंक्ति के लिए `variant="joined"`) | `components/chat/AgentSettingsControls.tsx` |
| खाली साइडबार लिस्ट | `EmptyState` | `components/ui/EmptyState.tsx` |
| लाइब्रेरी फ़ोल्डर की हेडर पंक्ति | `LibraryFolderHeader` | `components/ui/LibraryFolderHeader.tsx` |
| नंबर फ़ील्ड | `DraftNumberInput`: टाइप किया टेक्स्ट बनाए रखता है और ब्लर या Enter पर कमिट करता है | `components/ui/DraftNumberInput.tsx` |
| लोडिंग इंडिकेटर | `Spinner` | `components/ui/Spinner.tsx` |
| साइडबार, पैनल या टूलबार बटन | `Button`, या सिर्फ़ आइकन के लिए `IconButton`, `variant` (`primary`, `danger`, `card`, `chip`) और `size` (`compact`, `small`, `icon`) के साथ | `components/ui/Button.tsx` |
| इसी क्रोम में टेक्स्ट फ़ील्ड | `Input` (छोटी ऊँचाई के लिए `compact`) और `Textarea` | `components/ui/Input.tsx` |
| `Modal` फुटर या फ़ोन शीट के बटन | `SHEET_BUTTON_PRIMARY`, `SHEET_BUTTON_SECONDARY`, `SHEET_BUTTON_DESTRUCTIVE`, `SHEET_BUTTON_QUIET` | `components/ui/neutral-surface-styles.ts` |
| फ़ेल हुए ऐक्शन के लिए टोस्ट | `toastError(error, fallback)` | `lib/error-text.ts` |
| कंपोनेंट में मीडिया क्वेरी | `useMatchMedia`, साथ में `PHONE_LAYOUT_QUERY` जैसी नाम वाली क्वेरी | `hooks/use-match-media.ts` |
| चुनी या छोड़ी गई फ़ाइल पढ़ना | `readBlobAsDataUrl` | `lib/read-file.ts` |

डिलीट करने से पहले `showConfirmDialog({ ..., tone: "destructive" })` से पुष्टि माँगें, ब्राउज़र के `confirm()` से कभी नहीं।

## API क्लाइंट (`lib/api-client.ts`)

सर्वर से सारी बातचीत `api` ऑब्जेक्ट के ज़रिए होती है:

```typescript
import { api, ApiError } from "@/lib/api-client";
```

| मेथड                           | सिग्नेचर            | विवरण                                 |
| ------------------------------ | ------------------- | ------------------------------------- |
| `api.get<T>(path)`             | `GET /api{path}`    | JSON लाना                             |
| `api.post<T>(path, body)`      | `POST /api{path}`   | JSON भेजना, JSON पाना                 |
| `api.put<T>(path, body)`       | `PUT /api{path}`    | पूरा अपडेट                            |
| `api.patch<T>(path, body)`     | `PATCH /api{path}`  | आंशिक अपडेट                           |
| `api.delete(path)`             | `DELETE /api{path}` | रिसोर्स मिटाना                        |
| `api.upload(path, FormData)`   | `POST /api{path}`   | मल्टीपार्ट फ़ाइल अपलोड                 |
| `api.download(path, filename)` | `GET /api{path}`    | डाउनलोड और सेव-ऐज़ विंडो               |
| `api.streamEvents(path, body)` | `POST /api{path}`   | SSE async जेनरेटर (सारे इवेंट टाइप)   |

गड़बड़ी होने पर `ApiError` थ्रो होता है, जिसमें `status` और `message` प्रॉपर्टी रहती हैं।

<a id="pickers-and-dropdowns"></a>

## पिकर और ड्रॉपडाउन

वैल्यू चुनने वाले सभी कंट्रोल एक साझा पिकर विंडो खोलते हैं। पिकर की सतह, पंक्ति का स्टाइल या चौड़ाई बदलनी हो तो नीचे दिए साझा कंपोनेंट में बदलें। नेटिव `<select>` इस्तेमाल न करें और न ही अपना पॉपओवर बनाकर उसमें लिस्ट दिखाएँ।

| स्तर | फ़ाइल | ज़िम्मेदारी |
| --- | --- | --- |
| विंडो | `components/ui/PickerWindow.tsx` | पिकर की सतह। डेस्कटॉप पर फ़ील्ड के बगल में पॉपओवर है, पंक्तियों के लिए जितना चौड़ा चाहिए (कम से कम फ़ील्ड जितना, अधिकतम 352 px या फ़ील्ड इतना चौड़ा हो तो फ़ील्ड जितना)। फ़ोन पर बॉटम शीट (`Modal`) है। `Modal` के अंदर पॉपओवर रहता है ताकि दो शीट एक के ऊपर एक न आएँ। Escape, Back, बाहर क्लिक, या स्क्रॉल करने पर फ़ील्ड नज़र से बाहर जाने से बंद होता है। |
| पंक्तियाँ | `components/ui/PickerParts.tsx` | `PickRow` (एक पंक्ति: चित्र, शीर्षक, दूसरी लाइन जो दो लाइनों में टूट सकती है, बैज, चेक या चेकबॉक्स), `PickerSearch`, फ़ोल्डर हेडर और `usePickerKeyboard` (ऐरो कुंजियाँ, Enter)। |
| लिस्ट | `components/ui/PickerFolderList.tsx` | मुख्य हिस्सा: सर्च बॉक्स, लाइब्रेरी फ़ोल्डर या `group` के हिसाब से पंक्तियाँ, एक या कई विकल्प चुनना, हर फ़ोल्डर में "Add all"। |
| फ़ील्ड | `components/ui/Select.tsx` | `Select`: तय लिस्ट से एक वैल्यू, नेटिव `<select>` की जगह। कॉम्बोबॉक्स ट्रिगर, `SELECT_SEARCH_MIN` विकल्प से सर्च, बंद फ़ील्ड में ऐरो कुंजियाँ और टाइप करके विकल्प पर जाना। |
| | `components/ui/PickerField.tsx` | `PickerField` (एक आइटम, None वाली पंक्ति और फ़ोल्डर), `PickerListField` / `PickerListWindow` (कई आइटम, फ़ील्ड के नीचे चुने आइटम और हटाने वाले बटन) और `useFieldWindow` (खुली हालत और बंद होने पर फ़ील्ड पर फ़ोकस लौटाना)। |
| | `components/ui/LibraryPickers.tsx`, `components/characters/CharacterSelect.tsx` | ऊपर के कंपोनेंट से बने प्रीसेट, लोरबुक, कैरेक्टर और पर्सोना फ़ील्ड। |

पिकर जोड़ना:

- **लिस्ट से एक वैल्यू:** `Select`। `label` दें। इससे फ़ील्ड का नाम और विंडो का शीर्षक तय होता है।
- **लाइब्रेरी का एक आइटम** (फ़ोल्डर, चित्र और None वाली पंक्ति के साथ): `PickerField` या `LibraryPickers.tsx` में उसका फ़ील्ड।
- **कई आइटम:** `PickerListField`। Escape और बाहर क्लिक करने से विंडो बंद होती है। आइटम चुनने से बंद नहीं होती।
- **फ़ील्ड के अलावा कुछ** (जैसे "Link to Conversation" का बटन जो छोटी लिस्ट खोलता है): खुली हालत और फ़ोकस के लिए `useFieldWindow`, बटन से जुड़ी `PickerWindow`, और उसके अंदर `PickerFolderList` या `PickRow`।

अभी साझा पिकर पर नहीं: कनेक्शन और मॉडल पिकर (`ConnectionSelect` / `ModelPicker`, अपनी विंडो) और लोरबुक एंट्री का स्टेटस मेन्यू (`LorebookEntryRow.tsx`, ऐसा मेन्यू जो वह अपनी जगह खुद रखता है)। आइकन गैलरी (`StatIconPicker`), टैग ऑटोकंप्लीट, कॉन्टेक्स्ट मेन्यू और एक्शन मेन्यू की अपनी सतह है और ये पिकर नहीं हैं।

**टेस्टिंग।** `Select` के ट्रिगर में `role="combobox"` और चुनी वैल्यू `data-value` में है। उसकी विंडो एक `dialog` है, जिसका नाम फ़ील्ड के लेबल से आता है। पंक्तियों में `data-pick-row` होता है। एक आइटम चुनने पर चुनी पंक्ति में `aria-current="true"` और कई आइटम वाले पिकर की पंक्तियों में `aria-pressed` होता है। `e2e/select-field.ts` के `chooseOption` और `pickerLabels` पुराने नेटिव सेलेक्ट पर इस्तेमाल होने वाले Playwright के `selectOption` की जगह लेते हैं।

## स्टाइलिंग सिस्टम

### Tailwind CSS v4

प्रोजेक्ट Tailwind CSS v4 को `@tailwindcss/vite` प्लगिन के साथ इस्तेमाल करता है (PostCSS कॉन्फ़िग की ज़रूरत नहीं)। थीम टोकन `globals.css` की CSS कस्टम प्रॉपर्टी से मैप होते हैं:

```css
@theme {
  --color-primary: var(--primary);
  --color-background: var(--background);
  --color-border: var(--border);
  /* ... */
}
```

### थीम आर्किटेक्चर

`globals.css` नाम वाले सेक्शन में बँटी है। इनमें Tailwind की `@theme` मैपिंग, डार्क थीम वेरिएबल, लाइट थीम ओवरराइड, बेस रीसेट, कस्टम कर्सर, स्क्रॉलबार, ग्लास पैनल, ग्लो यूटिलिटी, UI कंपोनेंट और कीफ़्रेम एनिमेशन शामिल हैं। बाकी सेक्शन Professor Mari, फ़्लोटिंग विंडो और ड्रॉअर, मेन्यू, पैनल और एडिटर के साझा हिस्से, चैट एनिमेशन, हर मोड की चैट स्टाइलिंग, रिस्पॉन्सिव नियम, इंपोर्ट की गई SillyTavern थीम, ऐक्सेसिबिलिटी नियम, परफ़ॉर्मेंस संकेत, डिस्प्ले साइज़ और Game Mode संभालते हैं।

### कस्टम थीम

कस्टम थीम बनाई जा सकती हैं। थीम की परिभाषाएँ Marinara सर्वर पर सेव होती हैं और जुड़े हुए सभी डिवाइस पर सिंक हो जाती हैं। चालू कस्टम थीम भी साझा होती है। CSS को `CustomThemeInjector.tsx` एक `style` टैग के रूप में जोड़ता है।

सिंक होने वाली थीम की CSS `--marinara-theme-accent-pulse: enabled` लिखकर बिल्ट-इन Accent Pulse इंजन माँग सकती है। अगर पल्स को Appearance के मौजूदा एक्सेंट की जगह किसी खास थीम एक्सेंट पर चलाना हो तो `--marinara-theme-accent-pulse-source: #a78bfa` (या कोई ग्रेडिएंट) जोड़ें।

### Personal Extensions

Personal Extensions सर्वर पर सेव, हैश से हूबहू मंज़ूर किया गया सैंडबॉक्स्ड कोड होता है। Addons UI `use-personal-extensions.ts` इस्तेमाल करता है; `PersonalExtensionInjector.tsx` मंज़ूर हुए Browser कोड को एक opaque-origin सैंडबॉक्स्ड iframe के अंदर अलग Worker में चलाता है और चालू चैट के कॉन्टेक्स्ट के न बदलने वाले स्नैपशॉट पहुँचाता है। कॉन्टेक्स्ट के फ़ील्ड हमेशा मौजूद रहते हैं; चालू चैट के बाहर `chatId` और `characterId` `null` होते हैं और `characterIds` खाली रहता है। चालू कैरेक्टर कार्ड और चुने हुए पर्सोना के सीमित फ़ील्ड के लिए अलग से घोषित, हैश से बँधी परमिशन चाहिए। सर्वर एक्सटेंशन एक अलग Node प्रोसेस में, macOS Seatbelt या Linux Bubblewrap के अंदर चलते हैं, और दोनों में से कोई बैकएंड न मिलने पर बंद हो जाते हैं। बाहरी सोर्स के लिए `.env` गेट चाहिए, और लिस्टिंग, मंज़ूरी तथा रनटाइम, तीनों सीमाओं पर Danger Zone वाली सहमति भी।

इस फ़ीचर में बदलाव से पहले [पर्सनल एक्सटेंशन का आर्किटेक्चर](https://github.com/Pasta-Devs/Marinara-Engine/blob/main/docs/development/personal-extensions.md) पढ़ें।

## साझा पैकेज (`packages/shared`)

फ़्रंटएंड टाइप, स्कीमा और कॉन्स्टेंट `@marinara-engine/shared` से इंपोर्ट करता है।

### कॉन्स्टेंट

`packages/shared/src/constants/` की मुख्य फ़ाइलें:

- `defaults.ts`: `APP_VERSION`, `PROFESSOR_MARI_ID`, `DEFAULT_CONNECTION_ID`, `DEFAULT_GENERATION_PARAMS`, `MAX_FILE_SIZES` और `LIMITS` जैसे एक्सपोर्ट। वर्ज़न का स्रोत यही है, और डिफ़ॉल्ट जेनरेशन सेटिंग्स भी यहीं रहती हैं।
- `providers.ts`: `PROVIDERS` एक्सपोर्ट करती है, यानी API प्रोवाइडर के कॉन्फ़िग (OpenAI, Anthropic, Google वगैरह) उनके URL और ऑथ के साथ।
- `model-lists.ts`: हर प्रोवाइडर की स्थिर मॉडल सूची, और इमेज जेनरेशन प्रोवाइडर के लिए `IMAGE_GENERATION_SOURCES`।
- `agent-prompts.ts`: सिर्फ़ बेस वाले सारांश और सीक्रेट-प्लॉट प्रॉम्प्ट, साथ ही इंस्टॉल किए एजेंट पैकेज से आने वाले प्रॉम्प्ट की रनटाइम खोज।

### स्कीमा (Zod)

सारा इनपुट वैलिडेशन `packages/shared/src/schemas/` की Zod स्कीमा से होता है। कुछ प्रतिनिधि फ़ाइलें:

| स्कीमा फ़ाइल             | एंटिटी                                                             |
| ----------------------- | ------------------------------------------------------------------ |
| `agent.schema.ts`       | AgentConfig बनाना और अपडेट करना, एजेंट फ़ेज़, रिज़ल्ट टाइप            |
| `character.schema.ts`   | कैरेक्टर कार्ड, कंपैटिबिलिटी मेटाडेटा, कैरेक्टर बुक, ग्रुप         |
| `chat.schema.ts`        | चैट बनाना, संदेश बनाना, जेनरेशन रिक्वेस्ट                          |
| `connection.schema.ts`  | API कनेक्शन बनाना और अपडेट करना                                    |
| `custom-tool.schema.ts` | कस्टम टूल की परिभाषाएँ                                             |
| `lorebook.schema.ts`    | लोरबुक और एंट्री बनाना/अपडेट करना, चालू होने की शर्तें, शेड्यूल      |
| `prompt.schema.ts`      | प्रीसेट, सेक्शन, ग्रुप, चॉइस ब्लॉक, जेनरेशन पैरामीटर                |
| `regex.schema.ts`       | रेजेक्स स्क्रिप्ट बनाना और अपडेट करना                              |
| `personal-extension.schema.ts` | Personal Extension के ड्राफ़्ट, हैश से हूबहू मंज़ूरी, रोलबैक, और निजी स्टोरेज |

इसी फ़ोल्डर में ऐप सेटिंग्स, चैट सेटिंग्स प्रोफ़ाइल, Conversation कॉल, कस्टम इमोजी और स्टिकर, Noodle तथा थीम की स्कीमा भी हैं।

### टाइप

एंटिटी की टाइप परिभाषाएँ `packages/shared/src/types/` में रहती हैं। मुख्य फ़ाइलों का एक नमूना:

| टाइप फ़ाइल             | मुख्य इंटरफ़ेस                                                                                               |
| --------------------- | ---------------------------------------------------------------------------------------------------------- |
| `agent.ts`            | `AgentConfig`, `AgentResult`, `AgentContext`, `BUILT_IN_AGENTS` (टूल के टाइप `features/function-calls/tool-definitions.ts` में हैं) |
| `character.ts`        | `Character`, `CharacterCardV2`, `CharacterData`, `RPGStatsConfig`                                           |
| `chat.ts`             | `Chat`, `ChatMetadata`, `Message`, `MessageExtra`, `GenerationInfo`, `StreamEvent`                          |
| `connection.ts`       | `APIConnection`, `ModelInfo`, `ModelCapabilities`, `ConnectionTestResult`                                   |
| `combat-encounter.ts` | `CombatPartyMember`, `CombatEnemy`, `CombatActionResult`, `EncounterSettings`                               |
| `game-state.ts`       | `GameState`, `PresentCharacter`, `PlayerStats`, `QuestProgress`, `InventoryItem`                            |
| `lorebook.ts`         | `Lorebook`, `LorebookEntry`, `ActivationCondition`, `LorebookSchedule`, `QuestData`                         |
| `persona.ts`          | `Persona`, `PersonaStatsConfig`                                                                             |
| `personal-extension.ts` | `PersonalExtension`, रनटाइम मेटाडेटा, रिविज़न, सोर्स, और सर्वर रनटाइम स्टेट                                |
| `prompt.ts`           | `PromptPreset`, `PromptSection`, `PromptGroup`, `ChoiceBlock`, `GenerationParameters`                       |
| `scene.ts`            | `SceneMeta`, `SceneFullPlan`                                                                                |
| `haptic.ts`           | `HapticDevice`, `HapticStatus`, `HapticDeviceCommand`                                                       |

### यूटिलिटी

| फ़ाइल              | काम                                                                                                                                        |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| `macro-engine.ts` | `resolveMacros(template, context)`: `{{date}}`, `{{char}}`, `{{random}}`, `{{roll:2d6}}` और `{{getvar::name}}` जैसे मैक्रो की जगह वैल्यू भरता है |
| `xml-wrapper.ts`  | `nameToXmlTag()`: दिखने वाले नाम को XML टैग स्लग में बदलता है ("World Info (Before)" से "world_info_before" बनता है)                        |

## API एंडपॉइंट

सर्वर (`packages/server`) `/api` के नीचे REST API देता है। यह ऊपरी स्तर का मैप है, पूरी सूची नहीं। सच्चाई का स्रोत `packages/server/src/routes/index.ts` फ़ाइल और अलग-अलग रूट फ़ाइलें हैं। वहाँ रजिस्टर किए गए, पर नीचे न बताए गए प्रीफ़िक्स में `/api/access`, `/api/admin`, `/api/android-auth`, `/api/audio`, `/api/builtin-embedding`, `/api/builtin-tts`, `/api/chat-insights`, `/api/connection-accounts`, `/api/csrf`, `/api/custom-agent-repositories`, `/api/decision`, `/api/desktop-channel`, `/api/docs`, `/api/gallery-descriptions`, `/api/library-folders`, `/api/local-models`, `/api/multiplayer`, `/api/notices`, `/api/notification-sound`, `/api/source-mode`, `/api/ui-languages` और `/api/utility-sidecar` शामिल हैं।

### मुख्य रिसोर्स

| प्रीफ़िक्स            | मेथड                     | विवरण                                                                                      |
| -------------------- | ------------------------ | ----------------------------------------------------------------------------------------- |
| `/api/characters`    | GET, POST, PATCH, DELETE | कैरेक्टर CRUD, ग्रुप, एक्सपोर्ट (JSON या PNG)                                               |
| `/api/chats`         | GET, POST, PATCH, DELETE | चैट CRUD, संदेश, मेटाडेटा, जोड़ना और अलग करना                                              |
| `/api/prompts`       | GET, POST, PATCH, DELETE | प्रीसेट CRUD, सेक्शन, ग्रुप, वेरिएबल, एक्सपोर्ट                                          |
| `/api/connections`   | GET, POST, PATCH, DELETE | API कनेक्शन CRUD, कॉपी बनाना, टेस्ट                                                        |
| `/api/agents`        | GET, POST, PATCH, DELETE | एजेंट CRUD, echo संदेश, रन; बिल्ट-इन टॉगल `PUT /api/agents/toggle/:agentType` से होते हैं  |
| `/api/lorebooks`     | GET, POST, PATCH, DELETE | लोरबुक CRUD, एंट्री, एक्सपोर्ट                                                              |
| `/api/custom-tools` | GET, POST, PUT, PATCH, DELETE | कस्टम टूल CRUD, `PUT /reorder` और `PUT /enabled` |
| `/api/regex-scripts` | GET, POST, PUT, PATCH, DELETE | रेजेक्स स्क्रिप्ट CRUD, `PUT /reorder` और `PUT /enabled` |
| `/api/library-folders/regex` | GET, POST, PATCH, DELETE | रेजेक्स फ़ोल्डर का CRUD, पॉज़ स्टेट और `POST /move` |
| `/api/library-folders/functions` | GET, POST, PATCH, DELETE | कस्टम टूल के फ़ोल्डर का CRUD, पॉज़ स्टेट और `POST /move` |

`PUT /api/regex-scripts/enabled` में `scriptIds` और `enabled` भेजें। कोई ID न मिले तो यह किसी स्क्रिप्ट को अपडेट किए बिना 404 लौटाता है। रेजेक्स लिस्ट में `pausedByFolder` सेव किए हुए `enabled` से अलग मिलता है। `PUT /api/custom-tools/enabled` भी ऐसे ही काम करता है और `toolIds` लेता है। कस्टम टूल लिस्ट में भी `pausedByFolder` है। पॉज़ किए गए फ़ोल्डर का कोई टूल मॉडल को नहीं दिया जाता।

एजेंट मेमोरी टूल `/api/agents/memory/:agentType/:chatId` इस्तेमाल करते हैं, जहाँ `agentType` एजेंट टाइप की स्ट्रिंग है और `chatId` लक्ष्य चैट की id।

### जेनरेशन

| एंडपॉइंट                     | मेथड   | विवरण                                                |
| ---------------------------- | ------ | ---------------------------------------------------- |
| `/api/generate`              | POST   | एजेंट पाइपलाइन वाला मुख्य SSE जेनरेशन                 |
| `/api/generate/retry-agents` | POST   | कॉल करने वाले के दिए एजेंट टाइप के लिए SSE रीट्राई     |

### चैट के फ़ीचर

| प्रीफ़िक्स                 | एंडपॉइंट                          | विवरण                        |
| ------------------------- | -------------------------------- | ---------------------------- |
| `/api/chat-folders`       | CRUD और क्रम बदलना                | चैट फ़ोल्डर प्रबंधन           |
| `/api/conversation` | schedule, status, activity, autonomous | ऑटोनॉमस मैसेजिंग सिस्टम |
| `/api/scene`              | create, plan, conclude           | सीन ब्रांचिंग                 |
| `/api/encounter`          | init, action, summary            | कॉम्बैट एनकाउंटर              |
| `/api/translate`          | POST                             | टेक्स्ट ट्रांसलेशन            |
| `/api/game`               | CRUD और एक्शन                     | Game Mode के सेशन और स्टेट    |
| `/api/game-assets`        | CRUD और अपलोड                     | गेम ऐसेट                      |
| `/api/game-rulesets`      | इंपोर्ट, स्कीमा, सोर्स, हटाना       | इंपोर्ट किए गए Game Mode रूलसेट |
| `/api/game-worlds`        | लाइब्रेरी CRUD और दुनिया की एडिटिंग | नए गेम और मैप पैक के लिए दुनिया की लाइब्रेरी |
| `/api/game-tile-packs`    | टाइल पैक, साथ में `/creatures` और `/boards` | मैप, क्रीचर और लड़ाई के बोर्ड के आर्ट पैक |
| `/api/turn-games` | catalog, state, start, move, resign | Conversation के टेबल गेम (गेम पैकेज से आते हैं) |
| `/api/conversation-calls` | कॉल और सेशन रूट (Conversation कॉल पैकेज इन्हें रजिस्टर करता है) | Conversation की ऑडियो कॉल |

### मीडिया और ऐसेट

| प्रीफ़िक्स                     | विवरण                        |
| ----------------------------- | ---------------------------- |
| `/api/avatars/file/:filename` | अवतार इमेज सर्व करना          |
| `/api/backgrounds`            | बैकग्राउंड CRUD और अपलोड      |
| `/api/sprites/:characterId`   | स्प्राइट एक्सप्रेशन प्रबंधन   |
| `/api/fonts`                  | कस्टम फ़ॉन्ट प्रबंधन           |
| `/api/gallery/:chatId`        | हर चैट की गैलरी इमेज          |
| `/api/global-gallery`         | ग्लोबल गैलरी इमेज             |
| `/api/tts`                    | टेक्स्ट टू स्पीच रूट          |
| `/api/speech-to-text`         | Speech to Text सर्वर की सेटिंग्स और टेस्ट |
| `/api/avatar-models`          | अवतार एजेंट के लिए 2D और 3D अवतार मॉडल |
| `/api/avatar-generation`      | स्प्राइट से अवतार ड्राफ़्ट |
| `/api/avatar-classify`        | अवतार का भाव पहचानने वाला क्लासिफ़ायर और उसका लोकल मॉडल |
| `/api/youtube`                | YouTube DJ रूट                |
| `/api/custom-emojis`          | कस्टम इमोजी ऐसेट              |
| `/api/custom-stickers`        | कस्टम स्टिकर ऐसेट             |
| `/api/gifs/search`            | GIF सर्च (Giphy प्रॉक्सी)     |

### बाहरी इंटीग्रेशन

| प्रीफ़िक्स                       | विवरण                        |
| ------------------------------- | ---------------------------- |
| `/api/bot-browser/chub/*`       | Chub कैरेक्टर सर्च            |
| `/api/bot-browser/janny/*`      | JannyAI सर्च                  |
| `/api/bot-browser/pygmalion/*`  | Pygmalion सर्च                |
| `/api/bot-browser/wyvern/*`     | Wyvern सर्च                   |
| `/api/bot-browser/datacat/*`    | DataCat सर्च                  |
| `/api/haptic/*`                 | Haptic डिवाइस कंट्रोल         |
| `/api/spotify/*`                | Spotify ऑथ और प्लेबैक                    |
| `/api/knowledge-sources`        | खोज के लिए नॉलेज बेस          |

### सिस्टम

| एंडपॉइंट                        | विवरण                                   |
| ------------------------------- | --------------------------------------- |
| `/api/updates/check` | GitHub रिलीज़ के मुकाबले वर्ज़न जाँच। Git इंस्टॉल में चेकआउट अपने अपडेट चैनल से कितना पीछे है, यह भी बताता है |
| `/api/updates/channel` | अपडेट चैनल, मौजूदा ब्रांच और चैनल की लिस्ट |
| `/api/updates/apply` | अपडेट लागू करना |
| `/api/backup`                   | पूरा बैकअप, एक्सपोर्ट, इंपोर्ट           |
| `/api/import/*`                 | SillyTavern और Marinara प्रोफ़ाइल इंपोर्ट |
| `/api/admin/clear-all`          | सारा डेटा मिटाना                         |
| `/api/themes`                   | सिंक होने वाली कस्टम थीम                 |
| `/api/personal-extensions`      | सैंडबॉक्स्ड एक्सटेंशन की नीति, ड्राफ़्ट, मंज़ूरी, रनटाइम और निजी स्टोरेज |
| `/api/app-settings`             | सर्वर की तरफ़ की ऐप सेटिंग्स              |
| `/api/sidecar`                  | लोकल मॉडल रनटाइम                         |
| `/api/chat-presets`             | चैट सेटिंग्स प्रोफ़ाइल (पुराना एंडपॉइंट नाम) |
| `/api/connection-folders`       | कनेक्शन फ़ोल्डर                           |
| `/api/prompt-overrides`         | बिल्ट-इन प्रॉम्प्ट ओवरराइड                |
| `/api/achievements`             | अचीवमेंट अनलॉक                           |
| `/api/capability-packages`      | एजेंट कैटलॉग, इंस्टॉल, अपडेट, रिलीज़ नोट्स और पैकेज के ऐसेट |
| `/api/noodle`                   | Noodle सोशल टाइमलाइन (Noodle पैकेज इसे रजिस्टर करता है) |
| `/api/professor-mari/workspace` | Professor Mari वर्कस्पेस के ऑपरेशन        |
| `/api/professor-mari/quick`     | Professor Mari के तुरंत जवाब और उनके एडिट प्रस्ताव लागू करना |

## PWA सपोर्ट

ऐप एक Progressive Web App है:

- मैनिफ़ेस्ट: `public/manifest.json`, जिसमें ऐप का नाम "Marinara Engine", standalone डिस्प्ले मोड और डार्क थीम है।
- आइकन: 64px फ़ेविकॉन, 192px और 512px maskable आइकन, और एक स्प्लैश लोगो।
- सर्विस वर्कर: `public/sw.js`, जो हाथ से लिखा गया है और `main.tsx` में रजिस्टर होता है। जहाँ पेज को इजाज़त नहीं होती (Android पर Chrome, iPhone पर इंस्टॉल किया गया ऐप), वहाँ यह संदेशों के नोटिफ़िकेशन दिखाता है और उन पर क्लिक करने पर ऐप खोलता है। यह कोई फ़ाइल कैश नहीं करता और इसमें `fetch` हैंडलर नहीं है। इसका नया वर्ज़न बिना पूछे काम संभाल लेता है और उस Workbox वर्कर के कैश हटा देता है, जो 2.5.4 तक के वर्ज़न में इसी पते पर था।
- कैशिंग: ब्राउज़र का अपना कैश, जो सर्वर की `platform/client-static-config.ts` के हेडर के हिसाब से चलता है। `assets/` की फ़ाइलों के नाम में फ़िंगरप्रिंट होता है और Professor Mari के स्प्राइट पैक के पते में वर्ज़न, इसलिए दोनों एक साल तक रहते हैं। बाकी तस्वीरें एक दिन रहती हैं: बदली हुई तस्वीर अपडेट के एक दिन के अंदर दिख जाती है। `index.html` ब्राउज़र हर बार माँगता है।
- जहाँ वर्कर नहीं होता: फ़ोन वाले ऐप में यह फ़ाइल होती ही नहीं, Vite के डेवलपमेंट सर्वर पर क्लाइंट इसे रजिस्टर नहीं करता, और डेस्कटॉप ऐप की विंडो में सर्विस वर्कर नहीं होते (`desktop/preload.cjs`)।
- कीप-अलाइव: `lib/keep-alive.ts` टैब को सोने से रोकने के लिए Web Locks API और BroadcastChannel पिंग इस्तेमाल करती है।

### वर्ज़न बेमेल की पहचान

`App.tsx` हर 5 मिनट में `/api/health` पोल करता है। अगर सर्वर का वर्ज़न क्लाइंट के कैश किए वर्ज़न से अलग निकले तो क्लाइंट `lib/browser-runtime.ts` के `forceRefreshSpa` से रीफ़्रेश होता है। यह सर्विस वर्कर अनरजिस्टर करता है और कैश साफ़ करता है।

अपडेट के दौरान खुला रहा टैब ऐसी स्क्रिप्ट माँग सकता है जो नए बिल्ड में नहीं है, और जब तक सर्वर तक पहुँचा न जा सके, कोई भी स्क्रिप्ट लोड नहीं होती। Vite दोनों की सूचना `vite:preloadError` से देता है। तब उसी फ़ाइल का `registerPreloadErrorRecovery` `/api/health` से पूछता है:

- कोई भी जवाब, चाहे वह एरर ही हो, इसका मतलब है कि स्क्रिप्ट अब मौजूद नहीं है। पेज एक बार नए बिल्ड के साथ दोबारा लोड होता है।
- रिक्वेस्ट फ़ेल हो जाए या 5 सेकंड के अंदर जवाब न आए, तो इसका मतलब है कि सर्वर तक पहुँचा नहीं जा सकता। तब पेज दोबारा लोड नहीं होता, क्योंकि ऐसा करने पर Marinara की जगह ब्राउज़र का अपना एरर पेज आ जाता। `App.tsx` का `AppRecoveryBoundary` बताता है कि सर्वर तक पहुँचा नहीं जा सकता। पेज हर कुछ सेकंड में फिर पूछता है और सर्वर का जवाब आते ही दोबारा लोड होता है।

## एजेंट सिस्टम

एजेंट सिस्टम AI के जवाबों को सेट की जा सकने वाली पाइपलाइन से गुज़ारता है। एजेंट तीन फ़ेज़ में चलते हैं:

1. जेनरेशन से पहले: मुख्य LLM कॉल से पहले (जैसे कॉन्टेक्स्ट प्रॉम्प्ट में जोड़ना या जानकारी खोजकर लाना)।
2. समानांतर: मुख्य जेनरेशन के साथ-साथ (जैसे echo chamber या कॉम्बैट)।
3. बाद की प्रोसेसिंग: मुख्य जवाब के बाद (जैसे लेखन सुधारना या लोरबुक अपडेट करना)।

रीट्राई रिक्वेस्ट `/api/generate/retry-agents` से जाती हैं और उनमें साफ़-साफ़ `agentTypes` की सूची होती है। **Re-run Trackers** जैसा चौड़ा UI एक्शन सारे चालू ट्रैकर टाइप भेजता है। किसी एक विजेट का कंट्रोल सिर्फ़ अपना ट्रैकर भेजता है।

एजेंट मेमोरी टूल, जैसे Narrative Director का Secret Plot पैनल, `/api/agents/memory/:agentType/:chatId` इस्तेमाल करते हैं। यह रूट उन्हीं एजेंट पर लागू होता है जो हर चैट की अपनी मेमोरी रखते हैं। अभी के कॉन्फ़िग में Secret Plot मेमोरी `director` के नीचे सेव होती है, जबकि पुरानी चैट के लिए `secret-plot-driver` अब भी स्वीकार किया जाता है।

### डाउनलोड होने वाले फ़र्स्ट-पार्टी एजेंट

हल्का Engine खाली रनटाइम एजेंट रजिस्ट्री के साथ आता है। सार्वजनिक [Pasta-Devs/Marinara-Agents](https://github.com/Pasta-Devs/Marinara-Agents) कैटलॉग से इंस्टॉल किए पैकेज रनटाइम पर जाँचे हुए एजेंट मैनिफ़ेस्ट, क्लाइंट/सर्वर फ़ीचर एंट्रीपॉइंट और UI स्लॉट देते हैं। पुराने कोड से मेल बिठाने के लिए चालू परिभाषाएँ `BUILT_IN_AGENTS` से मिलती हैं, पर वे बंडल की गई इंप्लीमेंटेशन नहीं, बल्कि इंस्टॉल किए पैकेज से आती हैं। आधिकारिक कैटलॉग में ये पैकेज हैं:

| एजेंट                     | फ़ेज़             | क्या करता है                                                       |
| ------------------------ | --------------- | ----------------------------------------------------------------- |
| `prose-guardian`         | post_processing | लेखन की गुणवत्ता बनाए रखता है (दोहराव रोकना, दिखाओ-बताओ मत)         |
| `continuity`             | post_processing | कहानी की असंगतियाँ पकड़ता है और सुधार के निर्देश दे सकता है          |
| `director`               | pre_generation  | कहानी की दिशा और वैकल्पिक Secret Plot स्टेट प्रॉम्प्ट में जोड़ता है  |
| `echo-chamber`           | parallel        | दर्शकों के रिएक्शन की नकल करता है                                  |
| `world-state`            | post_processing | कहानी से तारीख, समय, जगह और मौसम निकालता है                         |
| `expression`             | post_processing | कैरेक्टर के स्प्राइट एक्सप्रेशन चुनता है                            |
| `quest`                  | post_processing | क्वेस्ट बनने, बदलने और पूरे होने पर नज़र रखता है                     |
| `background`             | post_processing | माहौल से मेल खाती बैकग्राउंड इमेज चुनता है                          |
| `character-tracker`      | post_processing | कैरेक्टर की स्टेट में बदलाव पर नज़र रखता है                          |
| `persona-stats`          | post_processing | प्लेयर पर्सोना के स्टैट बदलाव पर नज़र रखता है                        |
| `custom-tracker`         | post_processing | आपकी बनाई संरचित स्टेट पर नज़र रखता है                              |
| `inventory-tracker`      | post_processing | मुद्राओं, पहने हुए गियर और साथ रखे सामान पर नज़र रखता है              |
| `quartermaster`          | post_processing | Roleplay की कैरेक्टर शीट, पहना हुआ गियर और पोशाकें संभालता है      |
| `beholder`               | post_processing | हर कैरेक्टर क्या पहने और क्या पकड़े है, और उसकी चोटों पर नज़र रखता है |
| `relationship-tracker`   | post_processing | कैरेक्टर और पर्सोना एक-दूसरे के बारे में कैसा महसूस करते हैं, इस पर नज़र रखता है |
| `memory-nag`             | post_processing | वादों जैसी अधूरी बातें याद रखता है और मॉडल को याद दिलाता है       |
| `illustrator`            | post_processing | सीन के इमेज प्रॉम्प्ट और मीडिया रिक्वेस्ट बनाता है                  |
| `lorebook-keeper`        | post_processing | लोरबुक एंट्री अपने आप बनाता और अपडेट करता है                        |
| `card-evolution-auditor` | post_processing | कैरेक्टर कार्ड जाँचकर उनमें बदलाव सुझाता है                          |
| `combat`                 | parallel        | कॉम्बैट के राउंड, HP, इनिशिएटिव और नतीजों पर नज़र रखता है             |
| `html`                   | post_processing | पूरे हुए Roleplay जवाबों को दोबारा लिखकर कहानी के भीतर के HTML विज़ुअल जोड़ता है |
| `spotify`                | post_processing | Music DJ का प्लेबैक चलाता है (Spotify, YouTube, या लोकल संगीत)      |
| `knowledge-retrieval`    | pre_generation  | नॉलेज सोर्स से कॉन्टेक्स्ट लाता है                                  |
| `knowledge-router`       | pre_generation  | काम की लोरबुक और नॉलेज एंट्री आगे भेजता है                          |
| `long-term-memory` | feature | टिकाऊ यादें रखता है और संबंधित कॉन्टेक्स्ट याद करता है |
| `haptic`                 | post_processing | Haptic डिवाइस को कमांड भेजता है                                     |
| `cyoa`                   | post_processing | विकल्पों वाले प्रॉम्प्ट बनाता है                                    |
| `storyboard` | post_processing | Game और Roleplay के स्थिर या एनिमेटेड स्टोरीबोर्ड की योजना बनाता है |
| `2d-avatars` | feature | एनिमेटेड 2D स्प्राइट या मेश कैरेक्टर अवतार रेंडर करता है |
| `3d-avatars` | feature | एनिमेटेड VRM, MMD PMX, GLB और FBX 3D अवतार रेंडर करता है |
| `conversation-calls`     | feature         | Conversation में ऑडियो/वीडियो कॉल और उनकी सेटिंग्स जोड़ता है         |
| `hierarchical-maps`      | feature         | Roleplay/Game के मैप, जगह का कॉन्टेक्स्ट और आवाजाही जोड़ता है         |
| `noodle` | feature | Home में स्थानीय Noodle सोशल फ़ीड जोड़ता है |
| `otome-forge` | feature | Home में Otome Hearth जोड़ता है, जो कैरेक्टर से बना एक ओटोमे गेम है |
| `saucelings` | feature | Home में Saucelings जोड़ता है, जो कैरेक्टर का पाला हुआ एक वर्चुअल पालतू है |
| `slurp2` | feature | Home में Slurp जोड़ता है, जो कैरेक्टर के लिए एक निजी क्रिएटर ऐप है |
| `story-writer` | feature | Home में Story Writer जोड़ता है, जो साथ मिलकर किताब लिखने की एक जगह है |
| `gacha-forge` | feature | Home में एक गाचा गेम मोड जोड़ता है |
| `blackjack` | feature | Conversation में Blackjack की टेबल जोड़ता है |
| `uno`                    | feature         | Conversation में Last Card की टेबल जोड़ता है                        |
| `chess`                  | feature         | Conversation में शतरंज का बोर्ड जोड़ता है                            |
| `poker`                  | feature         | Conversation में Texas Hold'em की टेबल जोड़ता है                     |
| `eightball`              | feature         | Conversation में 8-Ball Pool की टेबल जोड़ता है                       |
| `tic-tac-toe`            | feature         | Conversation में Tic-Tac-Toe का बोर्ड जोड़ता है                      |
| `rock-paper-scissors`    | feature         | Conversation में Rock-Paper-Scissors के मैच जोड़ता है                |
| `wordle` | feature | Conversation में रोज़ की Five Letters रेस जोड़ता है |

कैटलॉग में `procedural-music` (post_processing) भी है, जो अपना साउंडट्रैक खुद बनाता है। उसका मूड Music DJ और Game Mode तय करते हैं।

### एजेंट रिज़ल्ट टाइप

एजेंट टाइप किए हुए रिज़ल्ट बनाते हैं, जिन्हें फ़्रंटएंड संभालता है। `packages/shared/src/types/agent.ts` के `AgentResultType` यूनियन में ये शामिल हैं:

`game_state_update`, `text_rewrite`, `sprite_change`, `echo_message`, `quest_update`, `image_prompt`, `context_injection`, `continuity_check`, `director_event`, `lorebook_update`, `character_card_update`, `character_card_create`, `background_change`, `character_tracker_update`, `persona_stats_update`, `custom_tracker_update`, `inventory_tracker_update`, `spotify_control`, `youtube_control`, `local_music_control`, `haptic_command`, `cyoa_choices`, `secret_plot`, `game_master_narration`, `party_action`, `game_map_update`, `game_state_transition`, `prompt_patch`, `character_activity_update`, `frontend_theme_update`, `about_me_update`, और `memory_nag`।

## चैट मोड

### Conversation मोड

एक या एक से ज़्यादा AI कैरेक्टर के साथ सीधी बातचीत। कैरेक्टर के अलग-अलग स्टेटस हो सकते हैं (ऑनलाइन, आइडल, डू नॉट डिस्टर्ब, ऑफ़लाइन), जिनसे जवाब का समय और अंदाज़ बदलता है। बिल्ट-इन एजेंट ग्लोबल स्तर पर चालू करने के बजाय हर चैट में जोड़े जाते हैं।

### Roleplay मोड

गेम स्टेट पर नज़र रखने वाला डुबो देने वाला कथा अनुभव: सीन का कॉन्टेक्स्ट (जगह, समय, मौसम), कैरेक्टर की मौजूदगी और मिज़ाज, प्लेयर स्टैट, इन्वेंटरी और क्वेस्ट, कॉम्बैट एनकाउंटर, लोरबुक से आया World Info, और स्प्राइट एक्सप्रेशन।

### Game Mode

AI Game Master वाले सेशन, जिनमें पार्टी के साथी, डाइस, गेम स्टेट, ऐसेट, स्टोरीबोर्ड, एक जर्नल और सुव्यवस्थित सेशन जीवनचक्र होते हैं। Game Mode गेम स्टेट, ऐसेट, सीन वीडियो और स्टोरीबोर्ड के लिए अपने अलग स्टोर और रूट इस्तेमाल करता है। पाठक के नज़रिए से पूरा तरीका [Game Mode: शुरुआत](../game/getting-started.md) में देखें।

## डेवलपमेंट

### कमांड

डिपेंडेंसी इंस्टॉल करें:

```bash
pnpm install
```

हॉट रीलोड के साथ सर्वर और क्लाइंट चलाएँ:

```bash
pnpm dev
```

सिर्फ़ क्लाइंट का dev सर्वर चलाएँ:

```bash
pnpm dev:client
```

सिर्फ़ API सर्वर चलाएँ:

```bash
pnpm dev:server
```

बेसलाइन वैलिडेशन चलाएँ (Prettier, ESLint, टाइप चेक और प्रोडक्शन बिल्ड; कम मेमोरी वाली मशीन पर `MARINARA_CHECK_JOBS=1` सेट करें):

```bash
pnpm check
```

प्रोडक्शन के लिए बिल्ड करें:

```bash
pnpm build
```

### बंडल बजट

- मुख्य एंट्री: ज़्यादा से ज़्यादा 1 MB।
- हर चंक: ज़्यादा से ज़्यादा 500 KiB। दोनों में से कोई भी सीमा पार होने पर बिल्ड फ़ेल हो जाता है (`vite.config.ts` में `bundleBudget`)।
- वेंडर स्प्लिट: react, tanstack, motion, zustand, icons, zod, 3D अवतार लाइब्रेरी, ui, और misc।

### पथ उपनाम

TypeScript और Vite, दोनों के कॉन्फ़िग में `@/*` का मतलब `./src/*` होता है।

## मिलती-जुलती गाइड

- [आर्किटेक्चर मैप (डेवलपर्स के लिए)](architecture-map.md)
- [फ़ाइल-नेटिव स्टोरेज](file-storage.md)
